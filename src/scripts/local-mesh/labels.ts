/**
 * Label collision solver and pill rendering for 3D node callouts.
 */

import { clamp } from './geometry';
import type { LabelBox, LabelCandidate } from './types';

const LABEL_PAD_X = 6;
const LABEL_PAD_Y = 4;
export const LABEL_GAP = 8;
const SOLVER_PASSES = 18;

export function labelBox(label: LabelCandidate): LabelBox {
  return {
    left: label.x - label.width / 2 - LABEL_PAD_X,
    right: label.x + label.width / 2 + LABEL_PAD_X,
    top: label.y - label.height - LABEL_PAD_Y,
    bottom: label.y + LABEL_PAD_Y,
  };
}

function boxesOverlap(a: LabelBox, b: LabelBox, gap = LABEL_GAP): boolean {
  return !(
    a.right + gap <= b.left ||
    a.left - gap >= b.right ||
    a.bottom + gap <= b.top ||
    a.top - gap >= b.bottom
  );
}

function labelsOverlap(a: LabelCandidate, b: LabelCandidate, gap = LABEL_GAP): boolean {
  return boxesOverlap(labelBox(a), labelBox(b), gap);
}

function clampLabel(label: LabelCandidate, minX: number, maxX: number, minY: number, maxY: number): void {
  const half = label.width / 2 + LABEL_PAD_X;
  label.x = clamp(label.x, minX + half, maxX - half);
  label.y = clamp(label.y, minY + label.height + LABEL_PAD_Y, maxY - LABEL_PAD_Y);
}

function separatePair(
  moving: LabelCandidate,
  fixed: LabelCandidate,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): void {
  const a = labelBox(moving);
  const b = labelBox(fixed);
  if (!boxesOverlap(a, b, LABEL_GAP)) return;

  const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left) + LABEL_GAP;
  const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) + LABEL_GAP;
  const pushX = moving.x <= fixed.x ? -overlapX : overlapX;
  const pushY = moving.y <= fixed.y ? -overlapY : overlapY;

  if (overlapX < overlapY) {
    moving.x += pushX;
  } else {
    moving.y += pushY;
  }
  clampLabel(moving, minX, maxX, minY, maxY);

  if (!labelsOverlap(moving, fixed)) return;

  if (overlapX < overlapY) {
    moving.y += pushY;
  } else {
    moving.x += pushX;
  }
  clampLabel(moving, minX, maxX, minY, maxY);
}

export function resolveLabelCollisions(
  labels: LabelCandidate[],
  obstacles: LabelCandidate[],
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): LabelCandidate[] {
  const ordered = [...labels].sort((a, b) => b.priority - a.priority || a.y - b.y);
  const placed: LabelCandidate[] = obstacles.map((item) => ({ ...item }));
  const offsets: Array<[number, number]> = [
    [0, 0],
    [0, -18],
    [0, 18],
    [-26, 0],
    [26, 0],
    [0, -36],
    [0, 36],
    [-42, 0],
    [42, 0],
    [-26, -18],
    [26, -18],
    [-26, 18],
    [26, 18],
    [0, -54],
    [0, 54],
    [-56, 0],
    [56, 0],
    [-42, -28],
    [42, -28],
    [-42, 28],
    [42, 28],
    [0, -72],
    [0, 72],
    [-70, -14],
    [70, -14],
    [-70, 14],
    [70, 14],
    [-28, -54],
    [28, -54],
    [0, -90],
    [-84, 0],
    [84, 0],
  ];

  const resolved: LabelCandidate[] = [];
  for (const label of ordered) {
    const candidate = { ...label };
    let fitted = false;
    for (const [dx, dy] of offsets) {
      candidate.x = label.x + dx;
      candidate.y = label.y + dy;
      clampLabel(candidate, minX, maxX, minY, maxY);
      if (!placed.some((other) => labelsOverlap(candidate, other))) {
        fitted = true;
        break;
      }
    }
    if (!fitted) {
      clampLabel(candidate, minX, maxX, minY, maxY);
    }
    const next = { ...candidate };
    placed.push(next);
    resolved.push(next);
  }

  for (let pass = 0; pass < SOLVER_PASSES; pass++) {
    let moved = false;
    for (let i = 0; i < resolved.length; i++) {
      const label = resolved[i];
      const beforeX = label.x;
      const beforeY = label.y;
      for (const obstacle of obstacles) {
        separatePair(label, obstacle, minX, maxX, minY, maxY);
      }
      for (let j = 0; j < resolved.length; j++) {
        if (i === j) continue;
        const other = resolved[j];
        if (!labelsOverlap(label, other)) continue;
        if (label.priority < other.priority || (label.priority === other.priority && i > j)) {
          separatePair(label, other, minX, maxX, minY, maxY);
        }
      }
      if (label.x !== beforeX || label.y !== beforeY) moved = true;
    }
    if (!moved) break;
  }

  const othersFor = (label: LabelCandidate): LabelCandidate[] => [
    ...obstacles,
    ...resolved.filter((item) => item !== label),
  ];
  const conflicts = (label: LabelCandidate, gap: number): boolean =>
    othersFor(label).some((other) => labelsOverlap(label, other, gap));

  const repairOrder = [...resolved].sort((a, b) => b.priority - a.priority || a.y - b.y);
  for (const gap of [LABEL_GAP, 4, 0]) {
    for (let round = 0; round < 3; round++) {
      let remaining = false;
      for (const label of repairOrder) {
        if (!conflicts(label, gap)) continue;
        remaining = true;
        const originX = label.x;
        const originY = label.y;
        let found = false;
        for (let radius = 8; radius <= 128 && !found; radius += 8) {
          for (let step = 0; step < 20; step++) {
            const angle = (step / 20) * Math.PI * 2;
            label.x = originX + Math.cos(angle) * radius;
            label.y = originY + Math.sin(angle) * radius;
            clampLabel(label, minX, maxX, minY, maxY);
            if (!conflicts(label, gap)) {
              found = true;
              break;
            }
          }
        }
        if (!found) {
          label.x = originX;
          label.y = originY;
          clampLabel(label, minX, maxX, minY, maxY);
        }
      }
      if (!remaining) break;
    }
    if (repairOrder.every((label) => !conflicts(label, gap))) break;
  }

  return resolved;
}

export function drawLabelPill(
  ctx: CanvasRenderingContext2D,
  label: LabelCandidate,
): void {
  const box = labelBox(label);
  const height = box.bottom - box.top;
  const radius = Math.min(7, height / 2);
  ctx.beginPath();
  ctx.moveTo(box.left + radius, box.top);
  ctx.arcTo(box.right, box.top, box.right, box.bottom, radius);
  ctx.arcTo(box.right, box.bottom, box.left, box.bottom, radius);
  ctx.arcTo(box.left, box.bottom, box.left, box.top, radius);
  ctx.arcTo(box.left, box.top, box.right, box.top, radius);
  ctx.closePath();
  ctx.fillStyle = 'rgba(7, 9, 13, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.font = label.font;
  ctx.fillStyle = label.fill;
  ctx.textAlign = 'center';
  ctx.fillText(label.text, label.x, label.y);
}
