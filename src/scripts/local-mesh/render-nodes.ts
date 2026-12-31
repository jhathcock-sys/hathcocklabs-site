/**
 * Depth-sorted 3D hardware node rendering, hit-target capture, and label candidate generation.
 */

import { clamp, drawBox3D, drawRing, projectPoint, rgba } from './geometry';
import { NARROW_LABELS } from './topologies';
import type {
  AnimatedNodeState,
  BoxInfo,
  LabelCandidate,
  MeshState,
  RenderFrameParams,
  ScreenHit,
} from './types';

function drawCoreNode(
  ctx: CanvasRenderingContext2D,
  node: AnimatedNodeState,
  state: MeshState,
  frame: RenderFrameParams,
  isSelected: boolean,
  isHovered: boolean,
  fallbackBox: BoxInfo,
): BoxInfo {
  const { cx, cy, fov, coreFlare } = frame;
  const reduced = state.reducedMotion;
  const slabs = node.spec.stacks || 1;
  const slabGap = 0.08;
  const slabH = (node.sy - slabGap * (slabs - 1)) / slabs;
  const pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(state.time * 2.6);
  const loadRadius = Math.max(node.sx, node.sz) * 0.78 + coreFlare * 0.35;
  drawRing(
    ctx,
    loadRadius,
    0.03,
    rgba(245, 166, 99, 0.35 + pulse * 0.25 + coreFlare * 0.4),
    [],
    1.6 + coreFlare * 2.2,
    state.yaw,
    state.pitch,
    state.dist,
    cx,
    cy,
    fov,
  );

  let boxInfo = fallbackBox;
  for (let s = 0; s < slabs; s++) {
    const yBase = node.y + s * (slabH + slabGap);
    const info = drawBox3D(
      ctx,
      { x: node.x, y: yBase, z: node.z },
      { x: node.sx, y: slabH, z: node.sz },
      state.yaw,
      state.pitch,
      state.dist,
      cx,
      cy,
      fov,
      {
        top: isSelected || isHovered ? '#252A36' : '#1C212B',
        left: '#141820',
        right: '#0E1117',
        edge: 'rgba(217, 130, 59, 0.42)',
        accentEdge:
          coreFlare > 0.05
            ? '#FDBA74'
            : isSelected || isHovered
              ? '#F5A663'
              : 'rgba(217, 130, 59, 0.78)',
      },
    );

    const ledL = projectPoint(
      { x: node.x - node.sx * 0.34, y: yBase + slabH + 0.01, z: node.z + node.sz * 0.32 },
      state.yaw,
      state.pitch,
      state.dist,
      cx,
      cy,
      fov,
    );
    const ledR = projectPoint(
      { x: node.x + node.sx * 0.34, y: yBase + slabH + 0.01, z: node.z + node.sz * 0.32 },
      state.yaw,
      state.pitch,
      state.dist,
      cx,
      cy,
      fov,
    );
    ctx.strokeStyle = coreFlare > 0.1 ? '#FFF7ED' : '#F5A663';
    ctx.lineWidth = 2.4 + coreFlare * 1.8;
    ctx.beginPath();
    ctx.moveTo(ledL.x, ledL.y);
    ctx.lineTo(ledR.x, ledR.y);
    ctx.stroke();

    if (s === slabs - 1) boxInfo = info;
  }

  const coreGlowR = 14 + coreFlare * 24;
  const coreGrad = ctx.createRadialGradient(
    boxInfo.topCenter.x,
    boxInfo.topCenter.y,
    1,
    boxInfo.topCenter.x,
    boxInfo.topCenter.y,
    coreGlowR,
  );
  coreGrad.addColorStop(0, coreFlare > 0.15 ? '#FFF7ED' : '#F5A663');
  coreGrad.addColorStop(0.45, rgba(217, 130, 59, 0.55 + coreFlare * 0.4));
  coreGrad.addColorStop(1, 'rgba(217, 130, 59, 0)');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(boxInfo.topCenter.x, boxInfo.topCenter.y, coreGlowR, 0, Math.PI * 2);
  ctx.fill();

  return boxInfo;
}

function drawVaultNode(
  ctx: CanvasRenderingContext2D,
  node: AnimatedNodeState,
  state: MeshState,
  frame: RenderFrameParams,
  isSelected: boolean,
  isHovered: boolean,
): BoxInfo {
  const { cx, cy, fov } = frame;
  const boxInfo = drawBox3D(
    ctx,
    { x: node.x, y: node.y, z: node.z },
    { x: node.sx, y: node.sy, z: node.sz },
    state.yaw,
    state.pitch,
    state.dist,
    cx,
    cy,
    fov,
    {
      top: 'rgba(52, 211, 153, 0.22)',
      left: 'rgba(16, 185, 129, 0.14)',
      right: 'rgba(6, 95, 70, 0.18)',
      edge: isSelected || isHovered ? '#6EE7B7' : 'rgba(52, 211, 153, 0.65)',
      wireframe: true,
    },
  );
  drawBox3D(
    ctx,
    { x: node.x, y: node.y + node.sy * 0.22, z: node.z },
    { x: node.sx * 0.46, y: node.sy * 0.48, z: node.sz * 0.46 },
    state.yaw,
    state.pitch,
    state.dist,
    cx,
    cy,
    fov,
    {
      top: '#10B981',
      left: '#059669',
      right: '#047857',
      edge: '#6EE7B7',
    },
  );
  return boxInfo;
}

function buildLabelCandidate(
  ctx: CanvasRenderingContext2D,
  node: AnimatedNodeState,
  boxInfo: BoxInfo,
  narrowLabels: boolean,
  isSelected: boolean,
  isHovered: boolean,
): LabelCandidate {
  const sideNode = Math.abs(node.x) > 1.15 && node.spec.kind !== 'cloud';
  const labelY =
    node.spec.kind === 'router' && narrowLabels
      ? boxInfo.centerProj.y + Math.max(16, boxInfo.radius * 0.55)
      : sideNode
        ? boxInfo.centerProj.y + Math.max(14, boxInfo.radius * 0.7)
        : boxInfo.topCenter.y -
          (node.spec.kind === 'core' ? 20 : node.spec.kind === 'router' ? 16 : 13);
  const labelX =
    node.spec.kind === 'core' && Math.abs(node.x) > 0.2
      ? boxInfo.topCenter.x + (node.x < 0 ? (narrowLabels ? -16 : -22) : narrowLabels ? 16 : 22)
      : boxInfo.topCenter.x;
  const labelFont = narrowLabels
    ? isSelected || isHovered
      ? '700 12px ui-monospace, SFMono-Regular, Menlo, monospace'
      : '600 11px ui-monospace, SFMono-Regular, Menlo, monospace'
    : isSelected || isHovered
      ? '700 13.5px ui-monospace, SFMono-Regular, Menlo, monospace'
      : '600 12.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  const labelFill =
    node.spec.kind === 'cloud'
      ? isSelected || isHovered
        ? '#FECACA'
        : '#E2E8F0'
      : isSelected || isHovered
        ? '#FFF7ED'
        : '#F8FAFC';

  const text = narrowLabels
    ? (NARROW_LABELS[node.spec.shortLabel] ?? node.spec.shortLabel)
    : node.spec.shortLabel;
  ctx.font = labelFont;

  return {
    text,
    x: labelX,
    y: labelY,
    width: ctx.measureText(text).width,
    height: narrowLabels ? 13 : 15,
    priority:
      isSelected || isHovered
        ? 4
        : node.spec.kind === 'core'
          ? 3
          : node.spec.kind === 'router' || node.spec.kind === 'vault'
            ? 2
            : 1,
    fill: labelFill,
    font: labelFont,
  };
}

export function renderNodes(
  ctx: CanvasRenderingContext2D,
  state: MeshState,
  frame: RenderFrameParams,
): LabelCandidate[] {
  const { width, cx, cy, fov, coreFlare } = frame;
  const reduced = state.reducedMotion;

  const sortedNodes = Array.from(state.animNodes.values())
    .map((node) => {
      const projected = projectPoint(
        { x: node.x, y: node.y, z: node.z },
        state.yaw,
        state.pitch,
        state.dist,
        cx,
        cy,
        fov,
      );
      return { node, depth: projected.depth };
    })
    .sort((a, b) => b.depth - a.depth);

  const newHits: ScreenHit[] = [];
  const labelCandidates: LabelCandidate[] = [];
  const narrowLabels = width <= 420;

  for (const item of sortedNodes) {
    const node = item.node;
    const isSelected = node.id === state.selectedNodeId;
    const isHovered = node.id === state.hoveredNodeId;

    ctx.save();
    ctx.globalAlpha = clamp(node.alpha, 0, 1);

    const shadowCenter = projectPoint(
      { x: node.x, y: 0.01, z: node.z },
      state.yaw,
      state.pitch,
      state.dist,
      cx,
      cy,
      fov,
    );
    const shadowR = Math.max(12, node.sx * shadowCenter.scale * 0.65);
    const shadowGrad = ctx.createRadialGradient(
      shadowCenter.x,
      shadowCenter.y,
      2,
      shadowCenter.x,
      shadowCenter.y,
      shadowR,
    );
    shadowGrad.addColorStop(
      0,
      node.spec.kind === 'core'
        ? rgba(217, 130, 59, 0.32 + coreFlare * 0.35)
        : node.spec.kind === 'cloud'
          ? 'rgba(100, 116, 139, 0.12)'
          : 'rgba(0, 0, 0, 0.55)',
    );
    shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(shadowCenter.x, shadowCenter.y, shadowR, shadowR * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();

    let boxInfo: BoxInfo = { topCenter: shadowCenter, centerProj: shadowCenter, radius: 28 };

    if (node.spec.kind === 'core') {
      boxInfo = drawCoreNode(ctx, node, state, frame, isSelected, isHovered, boxInfo);
    } else if (node.spec.kind === 'vault') {
      boxInfo = drawVaultNode(ctx, node, state, frame, isSelected, isHovered);
    } else if (node.spec.kind === 'cloud') {
      const floatY = node.y + (reduced ? 0 : Math.sin(state.time * 1.4 + node.x) * 0.08);
      boxInfo = drawBox3D(
        ctx,
        { x: node.x, y: floatY, z: node.z },
        { x: node.sx, y: node.sy, z: node.sz },
        state.yaw,
        state.pitch,
        state.dist,
        cx,
        cy,
        fov,
        {
          top: 'rgba(100, 116, 139, 0.16)',
          left: 'rgba(71, 85, 105, 0.12)',
          right: 'rgba(51, 65, 85, 0.14)',
          edge: isSelected || isHovered ? '#F87171' : 'rgba(100, 116, 139, 0.52)',
          wireframe: true,
        },
      );
    } else if (node.spec.kind === 'router') {
      boxInfo = drawBox3D(
        ctx,
        { x: node.x, y: node.y, z: node.z },
        { x: node.sx, y: node.sy, z: node.sz },
        state.yaw,
        state.pitch,
        state.dist,
        cx,
        cy,
        fov,
        {
          top: isSelected || isHovered ? '#272D3A' : '#1D222D',
          left: '#141821',
          right: '#0E1118',
          edge: 'rgba(148, 163, 184, 0.35)',
          accentEdge: isSelected || isHovered ? '#F5A663' : 'rgba(52, 211, 153, 0.72)',
        },
      );
    } else {
      boxInfo = drawBox3D(
        ctx,
        { x: node.x, y: node.y, z: node.z },
        { x: node.sx, y: node.sy, z: node.sz },
        state.yaw,
        state.pitch,
        state.dist,
        cx,
        cy,
        fov,
        {
          top: isSelected || isHovered ? '#282F3D' : '#1D232E',
          left: '#131720',
          right: '#0D1017',
          edge: 'rgba(148, 163, 184, 0.36)',
          accentEdge: isSelected || isHovered ? '#F5A663' : 'rgba(217, 130, 59, 0.58)',
        },
      );
      ctx.fillStyle = node.spec.kind === 'workflow' ? '#F5A663' : '#34D399';
      ctx.beginPath();
      ctx.arc(boxInfo.topCenter.x, boxInfo.topCenter.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isSelected || isHovered) {
      const ringR = Math.max(22, boxInfo.radius + 6);
      ctx.strokeStyle =
        node.spec.kind === 'cloud'
          ? 'rgba(248, 113, 113, 0.85)'
          : isSelected
            ? '#F5A663'
            : 'rgba(245, 166, 99, 0.55)';
      ctx.lineWidth = isSelected ? 1.8 : 1.2;
      ctx.setLineDash(isSelected ? [] : [4, 4]);
      ctx.beginPath();
      ctx.arc(boxInfo.centerProj.x, boxInfo.centerProj.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (node.active) {
      labelCandidates.push(
        buildLabelCandidate(ctx, node, boxInfo, narrowLabels, isSelected, isHovered),
      );
    }
    ctx.restore();

    if (node.active) {
      newHits.push({
        id: node.id,
        x: boxInfo.centerProj.x,
        y: boxInfo.centerProj.y,
        radius: Math.max(26, boxInfo.radius + 4),
        depth: item.depth,
      });
    }
  }

  state.hits = newHits;
  return labelCandidates;
}
