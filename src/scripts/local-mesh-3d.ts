/**
 * Zero-dependency 3D Local Mesh hero engine.
 * Ported from the approved Hathcock Labs canvas prototype: perspective
 * projection, extruded hardware prisms, spring topology morphs, curved
 * packet arcs, copper inference cascade, and air-gapped perimeter probes.
 */

import {
  queryMeshDomRefs,
  syncCanvasLabel,
  syncInspector,
  syncTelemetry,
  syncTopologyButtons,
} from './local-mesh/dom-sync';
import { bindMeshInteractions } from './local-mesh/interactions';
import { renderEnvironment } from './local-mesh/render-environment';
import { renderHudAndLabels } from './local-mesh/render-hud';
import { renderNodes } from './local-mesh/render-nodes';
import {
  advanceSimulation,
  applyTopologyToState,
  createInitialState,
} from './local-mesh/simulation';
import { distForTopology, TOPOLOGIES } from './local-mesh/topologies';
import {
  DEFAULT_PITCH,
  DEFAULT_YAW,
  type RenderCaches,
  type RenderFrameParams,
  type TopologyId,
} from './local-mesh/types';

let activeCleanup: (() => void) | null = null;

export function initLocalMeshHero3D(): void {
  activeCleanup?.();
  activeCleanup = mountLocalMeshHero3D();
}

function mountLocalMeshHero3D(): (() => void) | null {
  const root = document.querySelector<HTMLElement>('[data-local-mesh]');
  if (!root) return null;

  const dom = queryMeshDomRefs(root);
  if (!dom) return null;

  const ctx = dom.canvas.getContext('2d');
  if (!ctx) return null;

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarsePointerQuery = window.matchMedia('(pointer: coarse)');
  const narrowViewportQuery = window.matchMedia('(max-width: 767px)');

  const state = createInitialState(motionQuery.matches);
  const caches: RenderCaches = {
    cachedBgGrad: null,
    cachedBgKey: '',
    cachedScrim: null,
    cachedScrimKey: '',
  };

  let width = 320;
  let height = 320;
  let dpr = 1;
  let rafId = 0;
  let lastTs = performance.now();
  let running = false;
  let inView = true;
  let pageVisible = document.visibilityState !== 'hidden';
  let disposed = false;

  const shouldAnimate = (): boolean => inView && pageVisible && !disposed;

  const renderFrame = (now: number): void => {
    const rawDt = (now - lastTs) / 1000;
    lastTs = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    const spec = TOPOLOGIES[state.topologyId];

    const step = advanceSimulation(state, spec, dt);
    if (step.telemetryDirty) syncTelemetry(dom, state);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#0B0C0F';
    ctx.fillRect(0, 0, width, height);

    const compactHud = width < 460;
    const hudTop = compactHud ? 50 : 54;
    const hudBottom = compactHud ? 66 : 70;
    const sceneHeight = Math.max(180, height - hudTop - hudBottom);
    const frame: RenderFrameParams = {
      width,
      height,
      hudTop,
      compactHud,
      cx: width * 0.5,
      cy: hudTop + sceneHeight * 0.56,
      fov: Math.min(width, sceneHeight) * 1.08,
      coreFlare: step.coreFlare,
      perimeterVerifyPulse: step.perimeterVerifyPulse,
    };

    renderEnvironment(ctx, state, spec, caches, frame);
    const labelCandidates = renderNodes(ctx, state, frame);
    renderHudAndLabels(ctx, dom.canvas, state, spec, caches, frame, labelCandidates);

    ctx.restore();
  };

  const loop = (now: number): void => {
    if (!shouldAnimate()) {
      running = false;
      rafId = 0;
      return;
    }
    renderFrame(now);
    if (state.reducedMotion && !state.inference.active && !state.dragging) {
      running = false;
      rafId = 0;
      return;
    }
    rafId = window.requestAnimationFrame(loop);
  };

  const requestFrame = (): void => {
    if (disposed || !shouldAnimate() || running) return;
    running = true;
    lastTs = performance.now();
    rafId = window.requestAnimationFrame(loop);
  };

  const selectNode = (id: string): void => {
    state.selectedNodeId = id;
    syncInspector(dom, state);
    requestFrame();
  };

  const cycleSelectedNode = (direction: number): void => {
    const nodes = TOPOLOGIES[state.topologyId].nodes;
    const index = Math.max(
      0,
      nodes.findIndex((node) => node.id === state.selectedNodeId),
    );
    const next = nodes[(index + direction + nodes.length) % nodes.length];
    if (next) selectNode(next.id);
  };

  const applyTopology = (next: TopologyId): void => {
    applyTopologyToState(state, next);
    syncTopologyButtons(dom, state);
    syncCanvasLabel(dom, state);
    syncTelemetry(dom, state);
    syncInspector(dom, state);
    requestFrame();
  };

  const triggerInference = (): void => {
    state.inference.active = true;
    state.inference.elapsed = 0;
    state.inference.runCount += 1;
    state.lastPhase = 'dispatch';
    syncTelemetry(dom, state);
    requestFrame();
  };

  const resetView = (): void => {
    state.targetYaw = DEFAULT_YAW;
    state.targetPitch = DEFAULT_PITCH;
    state.targetDist = distForTopology(state.topologyId);
    requestFrame();
  };

  const mobileLike = (): boolean =>
    coarsePointerQuery.matches || narrowViewportQuery.matches || window.innerWidth < 768;

  const targetDpr = (): number => {
    const native = Math.min(window.devicePixelRatio || 1, 2);
    if (state.reducedMotion) return native;
    if (mobileLike()) return 1;
    return native;
  };

  const resize = (): void => {
    const rect = dom.viewport.getBoundingClientRect();
    width = Math.max(280, Math.round(rect.width));
    height = Math.max(280, Math.round(rect.height));
    dpr = targetDpr();
    dom.canvas.width = Math.round(width * dpr);
    dom.canvas.height = Math.round(height * dpr);
    dom.canvas.style.width = `${width}px`;
    dom.canvas.style.height = `${height}px`;
    dom.canvas.dataset.meshDpr = String(dpr);
    caches.cachedBgGrad = null;
    caches.cachedScrim = null;
    requestFrame();
  };

  dom.canvas.hidden = false;
  dom.fallback?.setAttribute('hidden', '');
  dom.root.classList.add('is-live');
  dom.canvas.tabIndex = 0;

  resize();
  syncTopologyButtons(dom, state);
  syncCanvasLabel(dom, state);
  syncTelemetry(dom, state);
  syncInspector(dom, state);

  const unbind = bindMeshInteractions({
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
    onVisibilityChange: (visible) => {
      pageVisible = visible;
      if (pageVisible) requestFrame();
    },
    onInViewChange: (visible) => {
      inView = visible;
      if (inView) requestFrame();
    },
  });

  requestFrame();

  return () => {
    disposed = true;
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    unbind();
  };
}

const boot = (): void => {
  initLocalMeshHero3D();
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}

document.addEventListener('astro:page-load', boot);
document.addEventListener('astro:before-swap', () => {
  activeCleanup?.();
  activeCleanup = null;
});
