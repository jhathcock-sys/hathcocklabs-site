/**
 * Canvas environment layer: background gradient, floor grid, air-gapped perimeter rings,
 * curved packet links, inference energy bursts, and blocked external WAN probes.
 */

import { clamp, drawRing, getArcControl, lerp, projectPoint, quadBezier3D, rgba } from './geometry';
import type {
  AnimatedNodeState,
  MeshState,
  RenderCaches,
  RenderFrameParams,
  TopologySpec,
  Vec3,
} from './types';

function drawBackgroundAndGrid(
  ctx: CanvasRenderingContext2D,
  state: MeshState,
  caches: RenderCaches,
  frame: RenderFrameParams,
): void {
  const { width, height, cx, cy, fov, coreFlare } = frame;

  const flareBucket = Math.round(coreFlare * 8);
  const bgKey = `${width}x${height}:${cx.toFixed(1)}:${cy.toFixed(1)}:${flareBucket}`;
  if (!caches.cachedBgGrad || caches.cachedBgKey !== bgKey) {
    caches.cachedBgGrad = ctx.createRadialGradient(
      cx,
      cy - 20,
      24,
      cx,
      cy,
      Math.max(width, height) * 0.65,
    );
    caches.cachedBgGrad.addColorStop(0, rgba(217, 130, 59, 0.1 + (flareBucket / 8) * 0.12));
    caches.cachedBgGrad.addColorStop(0.45, 'rgba(19, 22, 28, 0.55)');
    caches.cachedBgGrad.addColorStop(1, 'rgba(7, 8, 11, 0.95)');
    caches.cachedBgKey = bgKey;
  }
  ctx.fillStyle = caches.cachedBgGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.lineWidth = 1;
  const gridExtent = 6;
  const strokeGrid = (axisOnly: boolean): void => {
    ctx.beginPath();
    for (let g = -gridExtent; g <= gridExtent; g++) {
      if (axisOnly ? g !== 0 : g === 0) continue;
      const a1 = projectPoint({ x: g, y: 0, z: -gridExtent }, state.yaw, state.pitch, state.dist, cx, cy, fov);
      const b1 = projectPoint({ x: g, y: 0, z: gridExtent }, state.yaw, state.pitch, state.dist, cx, cy, fov);
      ctx.moveTo(a1.x, a1.y);
      ctx.lineTo(b1.x, b1.y);
      const a2 = projectPoint({ x: -gridExtent, y: 0, z: g }, state.yaw, state.pitch, state.dist, cx, cy, fov);
      const b2 = projectPoint({ x: gridExtent, y: 0, z: g }, state.yaw, state.pitch, state.dist, cx, cy, fov);
      ctx.moveTo(a2.x, a2.y);
      ctx.lineTo(b2.x, b2.y);
    }
    ctx.stroke();
  };
  ctx.strokeStyle = rgba(148, 163, 184, 0.065);
  strokeGrid(false);
  ctx.strokeStyle = rgba(148, 163, 184, 0.16);
  strokeGrid(true);
}

function drawPerimeter(
  ctx: CanvasRenderingContext2D,
  state: MeshState,
  spec: TopologySpec,
  frame: RenderFrameParams,
): void {
  const { cx, cy, fov, coreFlare, perimeterVerifyPulse } = frame;
  const reduced = state.reducedMotion;
  const radius = state.perimeterRadius;

  drawRing(
    ctx,
    radius,
    0.02,
    rgba(52, 211, 153, 0.28 + perimeterVerifyPulse * 0.45),
    [10, 7],
    1.6 + perimeterVerifyPulse * 1.4,
    state.yaw,
    state.pitch,
    state.dist,
    cx,
    cy,
    fov,
  );
  drawRing(
    ctx,
    radius,
    0.22,
    rgba(217, 130, 59, 0.26 + coreFlare * 0.2),
    [4, 12],
    1.0,
    state.yaw,
    state.pitch,
    state.dist,
    cx,
    cy,
    fov,
  );
  if (spec.doubleRing) {
    drawRing(
      ctx,
      radius + 0.42,
      0.08,
      rgba(52, 211, 153, 0.2 + perimeterVerifyPulse * 0.35),
      [16, 6],
      1.3,
      state.yaw,
      state.pitch,
      state.dist,
      cx,
      cy,
      fov,
    );
  }

  for (let k = 0; k < 8; k++) {
    const ang = (k / 8) * Math.PI * 2 + (reduced ? 0 : state.time * 0.05);
    const pIn = projectPoint(
      { x: Math.cos(ang) * (radius - 0.14), y: 0.03, z: Math.sin(ang) * (radius - 0.14) },
      state.yaw,
      state.pitch,
      state.dist,
      cx,
      cy,
      fov,
    );
    const pOut = projectPoint(
      { x: Math.cos(ang) * (radius + 0.14), y: 0.03, z: Math.sin(ang) * (radius + 0.14) },
      state.yaw,
      state.pitch,
      state.dist,
      cx,
      cy,
      fov,
    );
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pIn.x, pIn.y);
    ctx.lineTo(pOut.x, pOut.y);
    ctx.stroke();
  }
}

function drawLinksAndInference(
  ctx: CanvasRenderingContext2D,
  state: MeshState,
  spec: TopologySpec,
  frame: RenderFrameParams,
): void {
  const { cx, cy, fov } = frame;
  const reduced = state.reducedMotion;
  const focusId = state.hoveredNodeId || state.selectedNodeId;

  for (let li = 0; li < spec.links.length; li++) {
    const link = spec.links[li];
    const aNode = state.animNodes.get(link.from);
    const bNode = state.animNodes.get(link.to);
    if (!aNode || !bNode) continue;

    const aVec: Vec3 = { x: aNode.x, y: aNode.y + aNode.sy * 0.55, z: aNode.z };
    const bVec: Vec3 = { x: bNode.x, y: bNode.y + bNode.sy * 0.55, z: bNode.z };
    const ctrl = getArcControl(aVec, bVec, link.kind === 'primary' ? 0.52 : 0.36);
    const isHighlighted = link.from === focusId || link.to === focusId;
    const baseColor =
      link.kind === 'vault'
        ? isHighlighted
          ? 'rgba(52, 211, 153, 0.82)'
          : 'rgba(52, 211, 153, 0.34)'
        : isHighlighted
          ? 'rgba(245, 166, 99, 0.88)'
          : 'rgba(217, 130, 59, 0.38)';

    ctx.beginPath();
    const steps = 24;
    for (let s = 0; s <= steps; s++) {
      const p3 = quadBezier3D(aVec, ctrl, bVec, s / steps);
      const p2 = projectPoint(p3, state.yaw, state.pitch, state.dist, cx, cy, fov);
      if (s === 0) ctx.moveTo(p2.x, p2.y);
      else ctx.lineTo(p2.x, p2.y);
    }
    ctx.strokeStyle = baseColor;
    ctx.lineWidth = isHighlighted ? 2.1 : 1.25;
    ctx.stroke();

    if (!reduced) {
      const speed = link.kind === 'primary' ? 0.42 : 0.32;
      const phase = (state.time * speed + li * 0.27) % 1;
      for (let trail = 0; trail < 3; trail++) {
        const tt = (phase - trail * 0.032 + 1) % 1;
        const p3 = quadBezier3D(aVec, ctrl, bVec, tt);
        const p2 = projectPoint(p3, state.yaw, state.pitch, state.dist, cx, cy, fov);
        const r = (3.4 - trail * 0.85) * (isHighlighted ? 1.2 : 1);
        ctx.beginPath();
        ctx.arc(p2.x, p2.y, r, 0, Math.PI * 2);
        ctx.fillStyle =
          link.kind === 'vault'
            ? rgba(52, 211, 153, 0.9 - trail * 0.28)
            : rgba(245, 166, 99, 0.95 - trail * 0.28);
        ctx.fill();
      }
    }
  }

  if (!state.inference.active) return;

  const src = state.animNodes.get(spec.inferenceSourceId);
  const hop = spec.inferenceHopId ? state.animNodes.get(spec.inferenceHopId) : undefined;
  const core = state.animNodes.get(spec.inferenceCoreId);

  const drawEnergyBurst = (
    fromN: AnimatedNodeState,
    toN: AnimatedNodeState,
    t: number,
    color: string,
  ): void => {
    const aVec: Vec3 = { x: fromN.x, y: fromN.y + fromN.sy * 0.6, z: fromN.z };
    const bVec: Vec3 = { x: toN.x, y: toN.y + toN.sy * 0.6, z: toN.z };
    const ctrl = getArcControl(aVec, bVec, 0.56);
    for (let k = 0; k < 5; k++) {
      const tk = clamp(t - k * 0.035, 0, 1);
      const p3 = quadBezier3D(aVec, ctrl, bVec, tk);
      const p2 = projectPoint(p3, state.yaw, state.pitch, state.dist, cx, cy, fov);
      const rad = 6.2 - k * 1.0;
      const glow = ctx.createRadialGradient(p2.x, p2.y, 0.5, p2.x, p2.y, rad * 2.4);
      glow.addColorStop(0, '#FFF7ED');
      glow.addColorStop(0.45, color);
      glow.addColorStop(1, 'rgba(217, 130, 59, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p2.x, p2.y, rad * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  if (src && core) {
    const elapsed = state.inference.elapsed;
    if (elapsed < 0.85) {
      const t = elapsed / 0.85;
      if (hop) {
        if (t < 0.5) drawEnergyBurst(src, hop, t * 2, '#F5A663');
        else drawEnergyBurst(hop, core, (t - 0.5) * 2, '#F5A663');
      } else {
        drawEnergyBurst(src, core, t, '#F5A663');
      }
    } else if (elapsed >= 2.1) {
      const t = (elapsed - 2.1) / (state.inference.duration - 2.1);
      for (let tokIdx = 0; tokIdx < 4; tokIdx++) {
        const tt = clamp(t * 1.45 - tokIdx * 0.14, 0, 1);
        if (tt > 0 && tt < 1) {
          if (hop) {
            if (tt < 0.5) drawEnergyBurst(core, hop, tt * 2, '#34D399');
            else drawEnergyBurst(hop, src, (tt - 0.5) * 2, '#F5A663');
          } else {
            drawEnergyBurst(core, src, tt, '#F5A663');
          }
        }
      }
    }
  }
}

function drawProbes(
  ctx: CanvasRenderingContext2D,
  state: MeshState,
  frame: RenderFrameParams,
): void {
  const { cx, cy, fov } = frame;
  const radius = state.perimeterRadius;

  for (const probe of state.probes) {
    const cloudNode = state.animNodes.get(probe.cloudId);
    if (!cloudNode) continue;
    const start: Vec3 = { x: cloudNode.x, y: cloudNode.y + 0.2, z: cloudNode.z };
    const impact: Vec3 = {
      x: Math.cos(probe.angle) * (radius + 0.08),
      y: 0.22,
      z: Math.sin(probe.angle) * (radius + 0.08),
    };
    if (!probe.impacted) {
      const cur: Vec3 = {
        x: lerp(start.x, impact.x, probe.progress),
        y: lerp(start.y, impact.y, probe.progress),
        z: lerp(start.z, impact.z, probe.progress),
      };
      const pCur = projectPoint(cur, state.yaw, state.pitch, state.dist, cx, cy, fov);
      const pTail = projectPoint(
        {
          x: lerp(start.x, impact.x, Math.max(0, probe.progress - 0.14)),
          y: lerp(start.y, impact.y, Math.max(0, probe.progress - 0.14)),
          z: lerp(start.z, impact.z, Math.max(0, probe.progress - 0.14)),
        },
        state.yaw,
        state.pitch,
        state.dist,
        cx,
        cy,
        fov,
      );
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pTail.x, pTail.y);
      ctx.lineTo(pCur.x, pCur.y);
      ctx.stroke();
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.arc(pCur.x, pCur.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const pImp = projectPoint(impact, state.yaw, state.pitch, state.dist, cx, cy, fov);
      const fade = Math.max(0, 1 - probe.impactAge / 1.05);
      const ringR = 6 + probe.impactAge * 26;
      ctx.strokeStyle = rgba(248, 113, 113, fade * 0.85);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pImp.x, pImp.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(248, 113, 113, fade * 0.95);
      ctx.textAlign = 'center';
      ctx.fillText('BLOCKED · 0 B', pImp.x, pImp.y - ringR - 5);
    }
  }
}

export function renderEnvironment(
  ctx: CanvasRenderingContext2D,
  state: MeshState,
  spec: TopologySpec,
  caches: RenderCaches,
  frame: RenderFrameParams,
): void {
  drawBackgroundAndGrid(ctx, state, caches, frame);
  drawPerimeter(ctx, state, spec, frame);
  drawLinksAndInference(ctx, state, spec, frame);
  drawProbes(ctx, state, frame);
}
