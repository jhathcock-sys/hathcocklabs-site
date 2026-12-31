/**
 * Shared types and camera defaults for the zero-dependency 3D Local Mesh hero engine.
 */

export type TopologyId = 'single' | 'team' | 'rack';
export type NodeKind = 'core' | 'router' | 'vault' | 'workflow' | 'workstation' | 'cloud';
export type InferencePhase = 'idle' | 'dispatch' | 'compute' | 'stream';

export interface MeshNodeSpec {
  id: string;
  label: string;
  shortLabel: string;
  role: string;
  note: string;
  kind: NodeKind;
  hardware: string;
  latency: string;
  egress: string;
  encryption: string;
  statusLabel: string;
  pos: [number, number, number];
  size: [number, number, number];
  stacks?: number;
}

export interface MeshLinkSpec {
  from: string;
  to: string;
  kind: 'primary' | 'vault' | 'edge';
}

export interface TopologySpec {
  id: TopologyId;
  name: string;
  vramLabel: string;
  contextLabel: string;
  baseTokPerSec: number;
  peakTokPerSec: number;
  perimeterRadius: number;
  doubleRing: boolean;
  defaultSelectedId: string;
  inferenceSourceId: string;
  inferenceHopId?: string;
  inferenceCoreId: string;
  referenceLatency?: string;
  destinationHref: string;
  destinationLabel: string;
  nodes: MeshNodeSpec[];
  links: MeshLinkSpec[];
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Projected {
  x: number;
  y: number;
  depth: number;
  scale: number;
}

export interface AnimatedNodeState {
  id: string;
  spec: MeshNodeSpec;
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  alpha: number;
  active: boolean;
}

export interface ProbeAnim {
  cloudId: string;
  progress: number;
  impactAge: number;
  impacted: boolean;
  angle: number;
}

export interface ScreenHit {
  id: string;
  x: number;
  y: number;
  radius: number;
  depth: number;
}

export interface InferenceRun {
  active: boolean;
  elapsed: number;
  duration: number;
  runCount: number;
}

export interface BoxColors {
  top: string;
  left: string;
  right: string;
  edge: string;
  accentEdge?: string;
  wireframe?: boolean;
}

export interface BoxInfo {
  topCenter: Projected;
  centerProj: Projected;
  radius: number;
}

export interface LabelCandidate {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  priority: number;
  fill: string;
  font: string;
}

export interface LabelBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface MeshState {
  topologyId: TopologyId;
  selectedNodeId: string;
  hoveredNodeId: string | null;
  reducedMotion: boolean;
  yaw: number;
  pitch: number;
  dist: number;
  targetYaw: number;
  targetPitch: number;
  targetDist: number;
  hoverParallaxX: number;
  hoverParallaxY: number;
  dragging: boolean;
  dragStartX: number;
  dragStartY: number;
  dragMoved: boolean;
  pendingTouch: boolean;
  touchOriginX: number;
  touchOriginY: number;
  animNodes: Map<string, AnimatedNodeState>;
  perimeterRadius: number;
  time: number;
  nextProbeAt: number;
  probes: ProbeAnim[];
  inference: InferenceRun;
  hits: ScreenHit[];
  lastPhase: InferencePhase;
  lastTok: number;
}

export interface RenderCaches {
  cachedBgGrad: CanvasGradient | null;
  cachedBgKey: string;
  cachedScrim: CanvasGradient | null;
  cachedScrimKey: string;
}

export interface RenderFrameParams {
  width: number;
  height: number;
  hudTop: number;
  compactHud: boolean;
  cx: number;
  cy: number;
  fov: number;
  coreFlare: number;
  perimeterVerifyPulse: number;
}

export interface MeshDomRefs {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  viewport: HTMLElement;
  fallback: HTMLElement | null;
  telemetryEl: HTMLElement | null;
  inspectorEl: HTMLElement | null;
  inspectorNameEl: HTMLElement | null;
  inspectorRoleEl: HTMLElement | null;
  inspectorStatusEl: HTMLElement | null;
  inspectorNoteEl: HTMLElement | null;
  inspectorLinkEl: HTMLAnchorElement | null;
  inferenceBtn: HTMLButtonElement | null;
  resetBtn: HTMLButtonElement | null;
  topologyButtons: HTMLButtonElement[];
}

export const DEFAULT_YAW = 0.62;
export const DEFAULT_PITCH = 0.56;
