/**
 * Pure 3D projection math, curve interpolation, and canvas prism/ring primitives.
 */

import type { BoxColors, BoxInfo, Projected, Vec3 } from './types';

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function rgba(r: number, g: number, b: number, a: number): string {
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

export function projectPoint(
  p: Vec3,
  yaw: number,
  pitch: number,
  camDist: number,
  cx: number,
  cy: number,
  fov: number,
): Projected {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);

  const x1 = p.x * cosY - p.z * sinY;
  const z1 = p.x * sinY + p.z * cosY;
  const y2 = p.y * cosP - z1 * sinP;
  const z2 = p.y * sinP + z1 * cosP;

  const depth = camDist + z2;
  const safeDepth = Math.max(1.6, depth);
  const scale = fov / safeDepth;
  return {
    x: cx + x1 * scale,
    y: cy - y2 * scale,
    depth,
    scale,
  };
}

export function quadBezier3D(a: Vec3, c: Vec3, b: Vec3, t: number): Vec3 {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
    z: u * u * a.z + 2 * u * t * c.z + t * t * b.z,
  };
}

export function getArcControl(a: Vec3, b: Vec3, lift: number): Vec3 {
  return {
    x: (a.x + b.x) * 0.5,
    y: Math.max(a.y, b.y) + lift,
    z: (a.z + b.z) * 0.5,
  };
}

export function drawPolygon(
  ctx: CanvasRenderingContext2D,
  pts: Projected[],
  fill: string,
  stroke?: string,
  lineWidth = 1,
): void {
  if (pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

export function drawBox3D(
  ctx: CanvasRenderingContext2D,
  center: Vec3,
  size: Vec3,
  yaw: number,
  pitch: number,
  camDist: number,
  cx: number,
  cy: number,
  fov: number,
  colors: BoxColors,
): BoxInfo {
  const hx = size.x * 0.5;
  const hz = size.z * 0.5;
  const y0 = center.y;
  const y1 = center.y + size.y;

  const corners: Vec3[] = [
    { x: center.x - hx, y: y0, z: center.z - hz },
    { x: center.x + hx, y: y0, z: center.z - hz },
    { x: center.x + hx, y: y0, z: center.z + hz },
    { x: center.x - hx, y: y0, z: center.z + hz },
    { x: center.x - hx, y: y1, z: center.z - hz },
    { x: center.x + hx, y: y1, z: center.z - hz },
    { x: center.x + hx, y: y1, z: center.z + hz },
    { x: center.x - hx, y: y1, z: center.z + hz },
  ];

  const projected = corners.map((pt) => projectPoint(pt, yaw, pitch, camDist, cx, cy, fov));

  const faces: { idx: [number, number, number, number]; fill: string; isTop?: boolean }[] = [
    { idx: [0, 1, 5, 4], fill: colors.left },
    { idx: [1, 2, 6, 5], fill: colors.right },
    { idx: [2, 3, 7, 6], fill: colors.left },
    { idx: [3, 0, 4, 7], fill: colors.right },
    { idx: [4, 5, 6, 7], fill: colors.top, isTop: true },
  ];

  const sortable = faces
    .map((face) => {
      const pts = face.idx.map((i) => projected[i]);
      const avgDepth = (pts[0].depth + pts[1].depth + pts[2].depth + pts[3].depth) * 0.25;
      const ax = pts[1].x - pts[0].x;
      const ay = pts[1].y - pts[0].y;
      const bx = pts[2].x - pts[0].x;
      const by = pts[2].y - pts[0].y;
      const cross = ax * by - ay * bx;
      return { face, pts, avgDepth, cross };
    })
    .sort((a, b) => b.avgDepth - a.avgDepth);

  for (const item of sortable) {
    if (colors.wireframe) {
      drawPolygon(ctx, item.pts, item.face.fill, colors.edge, 1);
    } else if (item.face.isTop || item.cross < 0) {
      drawPolygon(
        ctx,
        item.pts,
        item.face.fill,
        item.face.isTop && colors.accentEdge ? colors.accentEdge : colors.edge,
        item.face.isTop && colors.accentEdge ? 1.35 : 0.9,
      );
    }
  }

  const topCenter = projectPoint(
    { x: center.x, y: y1, z: center.z },
    yaw,
    pitch,
    camDist,
    cx,
    cy,
    fov,
  );
  const centerProj = projectPoint(
    { x: center.x, y: center.y + size.y * 0.5, z: center.z },
    yaw,
    pitch,
    camDist,
    cx,
    cy,
    fov,
  );

  let maxR = 20;
  for (const pt of projected) {
    const d = Math.hypot(pt.x - centerProj.x, pt.y - centerProj.y);
    if (d > maxR) maxR = d;
  }

  return { topCenter, centerProj, radius: maxR };
}

export function drawRing(
  ctx: CanvasRenderingContext2D,
  radius: number,
  yElev: number,
  stroke: string,
  dash: number[],
  lw: number,
  yaw: number,
  pitch: number,
  camDist: number,
  cx: number,
  cy: number,
  fov: number,
): void {
  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.setLineDash(dash);
  ctx.beginPath();
  const segments = 72;
  for (let i = 0; i <= segments; i++) {
    const ang = (i / segments) * Math.PI * 2;
    const pt = projectPoint(
      { x: Math.cos(ang) * radius, y: yElev, z: Math.sin(ang) * radius },
      yaw,
      pitch,
      camDist,
      cx,
      cy,
      fov,
    );
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();
  ctx.restore();
}
