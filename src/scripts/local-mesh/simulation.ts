/**
 * State initialization, topology morph transitions, hit-testing, and frame simulation stepping.
 */

import { clamp, lerp } from './geometry';
import { distForTopology, seedNodes, TOPOLOGIES } from './topologies';
import {
  DEFAULT_PITCH,
  DEFAULT_YAW,
  type MeshState,
  type TopologyId,
  type TopologySpec,
} from './types';

export interface SimulationStep {
  coreFlare: number;
  perimeterVerifyPulse: number;
  telemetryDirty: boolean;
}

export function createInitialState(reducedMotion: boolean): MeshState {
  const initialTopology: TopologyId = 'team';
  const initialDist = distForTopology(initialTopology);
  return {
    topologyId: initialTopology,
    selectedNodeId: 'core-a',
    hoveredNodeId: null,
    reducedMotion,
    yaw: DEFAULT_YAW,
    pitch: DEFAULT_PITCH,
    dist: initialDist,
    targetYaw: DEFAULT_YAW,
    targetPitch: DEFAULT_PITCH,
    targetDist: initialDist,
    hoverParallaxX: 0,
    hoverParallaxY: 0,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragMoved: false,
    pendingTouch: false,
    touchOriginX: 0,
    touchOriginY: 0,
    animNodes: seedNodes(initialTopology),
    perimeterRadius: TOPOLOGIES[initialTopology].perimeterRadius,
    time: 0,
    nextProbeAt: 1.4,
    probes: [],
    inference: {
      active: false,
      elapsed: 0,
      duration: 3.4,
      runCount: 0,
    },
    hits: [],
    lastPhase: 'idle',
    lastTok: TOPOLOGIES[initialTopology].baseTokPerSec,
  };
}

export function applyTopologyToState(state: MeshState, next: TopologyId): void {
  state.topologyId = next;
  const spec = TOPOLOGIES[next];
  state.selectedNodeId = spec.defaultSelectedId;
  state.lastTok = spec.baseTokPerSec;
  state.lastPhase = 'idle';
  state.inference.active = false;
  state.inference.elapsed = 0;
  state.targetDist = distForTopology(next);

  const activeIds = new Set(spec.nodes.map((node) => node.id));
  for (const node of spec.nodes) {
    const existing = state.animNodes.get(node.id);
    if (existing) {
      existing.spec = node;
      existing.active = true;
    } else {
      state.animNodes.set(node.id, {
        id: node.id,
        spec: node,
        x: node.pos[0] * 0.7,
        y: -0.65,
        z: node.pos[2] * 0.7,
        sx: node.size[0] * 0.4,
        sy: node.size[1] * 0.4,
        sz: node.size[2] * 0.4,
        alpha: 0.01,
        active: true,
      });
    }
  }
  state.animNodes.forEach((entry) => {
    if (!activeIds.has(entry.id)) entry.active = false;
  });
}

export function advanceSimulation(
  state: MeshState,
  spec: TopologySpec,
  dt: number,
): SimulationStep {
  const reduced = state.reducedMotion;

  if (!reduced) {
    state.time += dt;
    if (!state.dragging) state.targetYaw += dt * 0.085;
  }

  const camEase = reduced ? 0.35 : 1 - Math.exp(-dt * 8.5);
  const effectiveYaw = state.targetYaw + (reduced ? 0 : state.hoverParallaxX * 0.14);
  const effectivePitch = clamp(
    state.targetPitch + (reduced ? 0 : state.hoverParallaxY * 0.09),
    0.24,
    1.18,
  );
  state.yaw = lerp(state.yaw, effectiveYaw, camEase);
  state.pitch = lerp(state.pitch, effectivePitch, camEase);
  state.dist = lerp(state.dist, state.targetDist, camEase);
  state.perimeterRadius = lerp(
    state.perimeterRadius,
    spec.perimeterRadius,
    reduced ? 1 : 1 - Math.exp(-dt * 6.5),
  );

  const morphEase = reduced ? 1 : 1 - Math.exp(-dt * 7.2);
  const expired: string[] = [];
  state.animNodes.forEach((node, id) => {
    if (node.active) {
      node.x = lerp(node.x, node.spec.pos[0], morphEase);
      node.y = lerp(node.y, node.spec.pos[1], morphEase);
      node.z = lerp(node.z, node.spec.pos[2], morphEase);
      node.sx = lerp(node.sx, node.spec.size[0], morphEase);
      node.sy = lerp(node.sy, node.spec.size[1], morphEase);
      node.sz = lerp(node.sz, node.spec.size[2], morphEase);
      node.alpha = lerp(node.alpha, 1, morphEase);
    } else {
      node.y = lerp(node.y, -0.8, morphEase);
      node.alpha = lerp(node.alpha, 0, morphEase);
      if (node.alpha < 0.02) expired.push(id);
    }
  });
  for (const id of expired) state.animNodes.delete(id);

  let coreFlare = 0;
  let perimeterVerifyPulse = 0;
  let telemetryDirty = false;
  if (state.inference.active) {
    state.inference.elapsed += reduced ? dt * 1.4 : dt;
    const elapsed = state.inference.elapsed;
    if (elapsed < 0.85) {
      state.lastPhase = 'dispatch';
    } else if (elapsed < 2.1) {
      const t = (elapsed - 0.85) / 1.25;
      coreFlare = Math.sin(t * Math.PI);
      state.lastTok = Math.round(lerp(spec.baseTokPerSec, spec.peakTokPerSec, coreFlare));
      state.lastPhase = 'compute';
    } else if (elapsed < state.inference.duration) {
      const t = (elapsed - 2.1) / (state.inference.duration - 2.1);
      coreFlare = (1 - t) * 0.45;
      perimeterVerifyPulse = Math.sin(t * Math.PI);
      state.lastTok = Math.round(lerp(spec.peakTokPerSec, spec.baseTokPerSec, t));
      state.lastPhase = 'stream';
    } else {
      state.inference.active = false;
      state.inference.elapsed = 0;
      state.lastPhase = 'idle';
      state.lastTok = spec.baseTokPerSec;
    }
    telemetryDirty = true;
  }

  if (!reduced) {
    if (state.time >= state.nextProbeAt) {
      const clouds = spec.nodes.filter((node) => node.kind === 'cloud');
      if (clouds.length > 0) {
        const pick = clouds[Math.floor(state.time * 1.7) % clouds.length];
        state.probes.push({
          cloudId: pick.id,
          progress: 0,
          impactAge: 0,
          impacted: false,
          angle: Math.atan2(pick.pos[2], pick.pos[0]),
        });
      }
      state.nextProbeAt = state.time + 2.35;
    }
    for (let i = state.probes.length - 1; i >= 0; i--) {
      const probe = state.probes[i];
      if (!probe.impacted) {
        probe.progress += dt * 1.05;
        if (probe.progress >= 1) {
          probe.progress = 1;
          probe.impacted = true;
        }
      } else {
        probe.impactAge += dt;
        if (probe.impactAge > 1.05) state.probes.splice(i, 1);
      }
    }
  } else {
    state.probes.length = 0;
  }

  return { coreFlare, perimeterVerifyPulse, telemetryDirty };
}

export function hitTestNodes(
  canvas: HTMLCanvasElement,
  state: MeshState,
  clientX: number,
  clientY: number,
): string | null {
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const candidates = [...state.hits].sort((a, b) => a.depth - b.depth);
  for (const hit of candidates) {
    if (Math.hypot(x - hit.x, y - hit.y) <= hit.radius) return hit.id;
  }
  return null;
}
