/**
 * Collision-resolved node callout pills, perimeter caption, top scrim, and HUD telemetry overlay.
 */

import { drawLabelPill, LABEL_GAP, labelBox, resolveLabelCollisions } from './labels';
import type {
  LabelCandidate,
  MeshState,
  RenderCaches,
  RenderFrameParams,
  TopologySpec,
} from './types';

export function renderHudAndLabels(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  state: MeshState,
  spec: TopologySpec,
  caches: RenderCaches,
  frame: RenderFrameParams,
  labelCandidates: LabelCandidate[],
): void {
  const { width, height, hudTop, compactHud } = frame;
  const perimeterCaption = spec.doubleRing
    ? 'HARDENED AIR-GAP · 0 B EGRESS'
    : 'AIR-GAPPED PERIMETER · 0 B EGRESS';

  ctx.font = compactHud
    ? '700 11px ui-monospace, SFMono-Regular, Menlo, monospace'
    : '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  const perimeterLabel: LabelCandidate = {
    text: perimeterCaption,
    x: width * 0.5,
    y: height - (compactHud ? 42 : 46),
    width: ctx.measureText(perimeterCaption).width,
    height: compactHud ? 13 : 14,
    priority: 5,
    fill: '#6EE7B7',
    font: compactHud
      ? '700 11px ui-monospace, SFMono-Regular, Menlo, monospace'
      : '700 12px ui-monospace, SFMono-Regular, Menlo, monospace',
  };
  const perimeterBox = labelBox(perimeterLabel);
  const labelCeiling = perimeterBox.top - LABEL_GAP;
  const hudObstacles: LabelCandidate[] = [
    perimeterLabel,
    {
      text: 'HUD TOP',
      x: width * 0.5,
      y: hudTop - 6,
      width: width,
      height: hudTop,
      priority: 6,
      fill: '#000',
      font: '600 10px monospace',
    },
    {
      text: 'HUD BOTTOM',
      x: width * 0.5,
      y: height - 8,
      width: width,
      height: 16,
      priority: 6,
      fill: '#000',
      font: '600 10px monospace',
    },
  ];

  const resolvedLabels = resolveLabelCollisions(
    labelCandidates,
    hudObstacles,
    8,
    width - 8,
    hudTop + 6,
    labelCeiling,
  );
  for (const label of resolvedLabels) {
    drawLabelPill(ctx, label);
  }
  canvas.dataset.meshLabelBoxes = JSON.stringify(
    [...resolvedLabels, perimeterLabel].map((label) => ({
      text: label.text,
      ...labelBox(label),
    })),
  );

  const scrimKey = `${width}x${hudTop}`;
  if (!caches.cachedScrim || caches.cachedScrimKey !== scrimKey) {
    caches.cachedScrim = ctx.createLinearGradient(0, 0, 0, hudTop);
    caches.cachedScrim.addColorStop(0, 'rgba(11, 12, 15, 0.88)');
    caches.cachedScrim.addColorStop(1, 'rgba(11, 12, 15, 0)');
    caches.cachedScrimKey = scrimKey;
  }
  ctx.fillStyle = caches.cachedScrim;
  ctx.fillRect(0, 0, width, hudTop);

  ctx.textAlign = 'left';
  ctx.font = compactHud
    ? '600 10px ui-monospace, SFMono-Regular, Menlo, monospace'
    : '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#F5A663';
  ctx.fillText(`HATHCOCK LABS // ${spec.name.toUpperCase()}`, 14, 22);

  const statusText = state.inference.active
    ? state.lastPhase === 'dispatch'
      ? 'INFERENCE // DISPATCHING OVER LOCAL LAN'
      : state.lastPhase === 'compute'
        ? 'INFERENCE // COMPUTING ON LOCAL GPU CORE'
        : 'INFERENCE // STREAMING ENCRYPTED TOKENS'
    : 'STATUS // AIR-GAPPED LAN VERIFIED';

  ctx.fillStyle = state.inference.active ? '#FDBA74' : '#34D399';
  ctx.beginPath();
  ctx.arc(18, 38, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.fillText(compactHud ? statusText.replace('INFERENCE // ', '') : statusText, 28, 42);

  if (!compactHud) {
    ctx.textAlign = 'right';
    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
    ctx.fillText(`${spec.vramLabel} VRAM · ${spec.contextLabel}`, width - 14, 22);
    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#34D399';
    ctx.fillText('OUTBOUND EGRESS: 0 B', width - 14, 40);
  }

  ctx.textAlign = 'left';
  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
  ctx.fillText(
    compactHud ? 'DRAG TO ORBIT · TAP NODE' : 'DRAG TO ORBIT · CLICK NODE TO INSPECT',
    14,
    height - 14,
  );

  ctx.textAlign = 'right';
  ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = state.inference.active ? '#FDBA74' : '#F5A663';
  ctx.fillText(`${state.lastTok} tok/s`, width - 14, height - 14);

  drawLabelPill(ctx, perimeterLabel);
}
