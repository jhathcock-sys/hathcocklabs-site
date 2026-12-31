/**
 * Pointer, keyboard, topology switcher, media-query, visibility, and observer bindings.
 */

import { clamp } from './geometry';
import { hitTestNodes } from './simulation';
import { isTopologyId } from './topologies';
import type { MeshDomRefs, MeshState, TopologyId } from './types';

export interface InteractionDeps {
  dom: MeshDomRefs;
  state: MeshState;
  motionQuery: MediaQueryList;
  selectNode: (id: string) => void;
  cycleSelectedNode: (direction: number) => void;
  applyTopology: (next: TopologyId) => void;
  triggerInference: () => void;
  resetView: () => void;
  resize: () => void;
  requestFrame: () => void;
  onVisibilityChange: (visible: boolean) => void;
  onInViewChange: (inView: boolean) => void;
}

export function bindMeshInteractions(deps: InteractionDeps): () => void {
  const {
    dom,
    state,
    motionQuery,
    selectNode,
    cycleSelectedNode,
    applyTopology,
    triggerInference,
    resetView,
    resize,
    requestFrame,
    onVisibilityChange,
    onInViewChange,
  } = deps;
  const { canvas, viewport, root, inferenceBtn, resetBtn, topologyButtons } = dom;

  const onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') {
      state.pendingTouch = true;
      state.touchOriginX = event.clientX;
      state.touchOriginY = event.clientY;
      state.dragStartX = event.clientX;
      state.dragStartY = event.clientY;
      state.dragMoved = false;
      return;
    }
    state.dragging = true;
    state.dragMoved = false;
    state.dragStartX = event.clientX;
    state.dragStartY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = 'grabbing';
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (state.pendingTouch) {
      const dx = event.clientX - state.touchOriginX;
      const dy = event.clientY - state.touchOriginY;
      if (Math.hypot(dx, dy) < 10) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        state.pendingTouch = false;
        return;
      }
      state.pendingTouch = false;
      state.dragging = true;
      state.dragMoved = true;
      canvas.setPointerCapture(event.pointerId);
    }

    if (state.dragging) {
      const dx = event.clientX - state.dragStartX;
      const dy = event.clientY - state.dragStartY;
      if (Math.hypot(dx, dy) > 4) state.dragMoved = true;
      state.dragStartX = event.clientX;
      state.dragStartY = event.clientY;
      state.targetYaw += dx * 0.0095;
      state.targetPitch = clamp(state.targetPitch + dy * 0.0075, 0.24, 1.18);
      requestFrame();
      return;
    }

    if (!state.reducedMotion) {
      const rect = canvas.getBoundingClientRect();
      const nx = ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((event.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      state.hoverParallaxX = clamp(nx, -1, 1);
      state.hoverParallaxY = clamp(ny, -1, 1);
    }

    const hit = hitTestNodes(canvas, state, event.clientX, event.clientY);
    if (hit !== state.hoveredNodeId) {
      state.hoveredNodeId = hit;
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      requestFrame();
    }
  };

  const onPointerUp = (event: PointerEvent): void => {
    const wasTouchTap = state.pendingTouch && !state.dragMoved;
    const wasClick = (state.dragging && !state.dragMoved) || wasTouchTap;
    state.pendingTouch = false;
    state.dragging = false;
    canvas.style.cursor = state.hoveredNodeId ? 'pointer' : 'grab';
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    if (wasClick) {
      const hit = hitTestNodes(canvas, state, event.clientX, event.clientY);
      if (hit) selectNode(hit);
    }
  };

  const onPointerLeave = (): void => {
    state.hoverParallaxX = 0;
    state.hoverParallaxY = 0;
    if (state.hoveredNodeId !== null) {
      state.hoveredNodeId = null;
      requestFrame();
    }
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      state.targetYaw -= 0.22;
      requestFrame();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      state.targetYaw += 0.22;
      requestFrame();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      state.targetPitch = clamp(state.targetPitch + 0.14, 0.24, 1.18);
      requestFrame();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      state.targetPitch = clamp(state.targetPitch - 0.14, 0.24, 1.18);
      requestFrame();
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      triggerInference();
    } else if (event.key === 'r' || event.key === 'R') {
      event.preventDefault();
      resetView();
    } else if (event.key === '[' || event.key === ',') {
      event.preventDefault();
      cycleSelectedNode(-1);
    } else if (event.key === ']' || event.key === '.') {
      event.preventDefault();
      cycleSelectedNode(1);
    }
  };

  const onTopologyClick = (event: Event): void => {
    const btn = event.currentTarget as HTMLButtonElement;
    const id = btn.dataset.meshTopology ?? '';
    if (isTopologyId(id)) applyTopology(id);
  };

  const onMotionChange = (): void => {
    state.reducedMotion = motionQuery.matches;
    if (state.reducedMotion) {
      state.hoverParallaxX = 0;
      state.hoverParallaxY = 0;
    }
    resize();
  };

  const onVisibility = (): void => {
    onVisibilityChange(document.visibilityState !== 'hidden');
  };

  const observer = new IntersectionObserver(
    (entries) => {
      onInViewChange(entries.some((entry) => entry.isIntersecting));
    },
    { threshold: 0.08 },
  );

  const resizeObserver = new ResizeObserver(() => resize());
  resizeObserver.observe(viewport);
  observer.observe(root);

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('keydown', onKeyDown);
  inferenceBtn?.addEventListener('click', triggerInference);
  resetBtn?.addEventListener('click', resetView);
  for (const btn of topologyButtons) btn.addEventListener('click', onTopologyClick);
  motionQuery.addEventListener('change', onMotionChange);
  document.addEventListener('visibilitychange', onVisibility);

  return () => {
    resizeObserver.disconnect();
    observer.disconnect();
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('keydown', onKeyDown);
    inferenceBtn?.removeEventListener('click', triggerInference);
    resetBtn?.removeEventListener('click', resetView);
    for (const btn of topologyButtons) btn.removeEventListener('click', onTopologyClick);
    motionQuery.removeEventListener('change', onMotionChange);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
