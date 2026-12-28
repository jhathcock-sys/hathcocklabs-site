/**
 * Zero-dependency 3D Local Mesh hero engine.
 * Ported from the approved Hathcock Labs canvas prototype: perspective
 * projection, extruded hardware prisms, spring topology morphs, curved
 * packet arcs, copper inference cascade, and air-gapped perimeter probes.
 */

type TopologyId = 'single' | 'team' | 'rack';
type NodeKind = 'core' | 'router' | 'vault' | 'workflow' | 'workstation' | 'cloud';
type InferencePhase = 'idle' | 'dispatch' | 'compute' | 'stream';

interface MeshNodeSpec {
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

interface MeshLinkSpec {
  from: string;
  to: string;
  kind: 'primary' | 'vault' | 'edge';
}

interface TopologySpec {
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

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Projected {
  x: number;
  y: number;
  depth: number;
  scale: number;
}

interface AnimatedNodeState {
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

interface ProbeAnim {
  cloudId: string;
  progress: number;
  impactAge: number;
  impacted: boolean;
  angle: number;
}

interface ScreenHit {
  id: string;
  x: number;
  y: number;
  radius: number;
  depth: number;
}

interface InferenceRun {
  active: boolean;
  elapsed: number;
  duration: number;
  runCount: number;
}

interface BoxColors {
  top: string;
  left: string;
  right: string;
  edge: string;
  accentEdge?: string;
  wireframe?: boolean;
}

interface BoxInfo {
  topCenter: Projected;
  centerProj: Projected;
  radius: number;
}

const TOPOLOGIES: Record<TopologyId, TopologySpec> = {
  single: {
    id: 'single',
    name: 'Single Node',
    vramLabel: '24 GB',
    contextLabel: '32K ctx',
    baseTokPerSec: 68,
    peakTokPerSec: 86,
    perimeterRadius: 3.35,
    doubleRing: false,
    defaultSelectedId: 'core-a',
    inferenceSourceId: 'n8n-local',
    inferenceCoreId: 'core-a',
    destinationHref: '/apps/local-ai-kits/',
    destinationLabel: 'Explore Local AI Kits →',
    nodes: [
      {
        id: 'core-a',
        label: 'Ollama / Local LLM Core',
        shortLabel: 'OLLAMA CORE',
        role: 'On-premise GPU inference host',
        note: 'Ollama serves the local model on this workstation GPU so prompts never leave the machine.',
        kind: 'core',
        hardware: 'Apple Silicon / Linux GPU · 24 GB VRAM',
        latency: '0.4 ms local bus',
        egress: '0 B outbound',
        encryption: 'Air-Gapped · Local TLS 1.3',
        statusLabel: 'Inside 0 B Egress',
        pos: [0, 0, 0],
        size: [1.15, 0.72, 1.15],
        stacks: 1,
      },
      {
        id: 'n8n-local',
        label: 'n8n Local Workflows',
        shortLabel: 'N8N FLOWS',
        role: 'On-prem automation runner',
        note: 'n8n orchestrates local document and prompt jobs against the Ollama core without a public webhook.',
        kind: 'workflow',
        hardware: 'Self-hosted n8n · LAN only',
        latency: '0.9 ms LAN',
        egress: '0 B outbound',
        encryption: 'mTLS · Local WireGuard',
        statusLabel: 'Inside 0 B Egress',
        pos: [-2.4, 0.1, 1.35],
        size: [0.78, 0.28, 0.7],
      },
      {
        id: 'ws-studio',
        label: 'Mac / Linux Workstation',
        shortLabel: 'WORKSTATION',
        role: 'Operator console and local prompt client',
        note: 'The operator workstation talks only to the local Ollama core and encrypted vault on the private LAN.',
        kind: 'workstation',
        hardware: 'macOS / Linux · Local mesh daemon',
        latency: '0.8 ms LAN',
        egress: '0 B outbound',
        encryption: 'mTLS · Local WireGuard',
        statusLabel: 'Inside 0 B Egress',
        pos: [2.45, 0.08, 1.4],
        size: [0.88, 0.24, 0.66],
      },
      {
        id: 'vault-main',
        label: 'Encrypted Local Vault',
        shortLabel: 'LOCAL VAULT',
        role: 'At-rest RAG index and document store',
        note: 'Embeddings and source documents stay sealed on local NVMe with hardware-backed keys.',
        kind: 'vault',
        hardware: 'NVMe RAID-1 · AES-256-GCM',
        latency: '0.6 ms LAN',
        egress: '0 B outbound',
        encryption: 'Hardware-key sealed',
        statusLabel: 'Inside 0 B Egress',
        pos: [0.05, 0.16, -2.05],
        size: [0.82, 0.62, 0.82],
      },
      {
        id: 'cloud-ext-1',
        label: 'Public Cloud API',
        shortLabel: 'PUBLIC CLOUD',
        role: 'External internet endpoint',
        note: 'Public model APIs are dropped at the 0 B egress perimeter and never receive prompts or documents.',
        kind: 'cloud',
        hardware: 'Untrusted WAN',
        latency: 'Blocked at perimeter',
        egress: '0 B permitted',
        encryption: 'Drop-all egress policy',
        statusLabel: 'Blocked at Perimeter',
        pos: [-3.95, 0.75, -2.8],
        size: [0.76, 0.42, 0.76],
      },
      {
        id: 'cloud-ext-2',
        label: 'External Telemetry',
        shortLabel: 'WAN TELEMETRY',
        role: 'Third-party analytics collector',
        note: 'Outbound analytics collectors are blocked so usage traces cannot leave the local kit.',
        kind: 'cloud',
        hardware: 'Untrusted WAN',
        latency: 'Blocked at perimeter',
        egress: '0 B permitted',
        encryption: 'Drop-all egress policy',
        statusLabel: 'Blocked at Perimeter',
        pos: [4.15, 0.62, -2.4],
        size: [0.72, 0.38, 0.72],
      },
    ],
    links: [
      { from: 'n8n-local', to: 'core-a', kind: 'primary' },
      { from: 'ws-studio', to: 'core-a', kind: 'primary' },
      { from: 'vault-main', to: 'core-a', kind: 'vault' },
    ],
  },
  team: {
    id: 'team',
    name: 'Team Mesh',
    vramLabel: '48 GB',
    contextLabel: '64K ctx',
    baseTokPerSec: 92,
    peakTokPerSec: 128,
    perimeterRadius: 3.95,
    doubleRing: false,
    defaultSelectedId: 'core-a',
    inferenceSourceId: 'n8n-host',
    inferenceHopId: 'router-mesh',
    inferenceCoreId: 'core-a',
    referenceLatency: '0.3 ms LAN',
    destinationHref: '/apps/local-ai-kits/',
    destinationLabel: 'Explore Local AI Kits →',
    nodes: [
      {
        id: 'core-a',
        label: 'Inference Node Alpha',
        shortLabel: 'CORE ALPHA',
        role: 'Primary tensor-parallel inference node',
        note: 'Alpha holds the primary local model shard and answers team prompts over the private mesh.',
        kind: 'core',
        hardware: 'Dual-node cluster · 24 GB share',
        latency: '0.3 ms fabric',
        egress: '0 B outbound',
        encryption: 'Air-Gapped · Local TLS 1.3',
        statusLabel: 'Inside 0 B Egress',
        pos: [-0.82, 0, -0.35],
        size: [1.02, 0.78, 1.02],
        stacks: 1,
      },
      {
        id: 'core-b',
        label: 'Inference Node Beta',
        shortLabel: 'CORE BETA',
        role: 'Secondary inference and embedding node',
        note: 'Beta runs embeddings and overflow generation so the team mesh stays on local GPUs.',
        kind: 'core',
        hardware: 'Dual-node cluster · 24 GB share',
        latency: '0.3 ms fabric',
        egress: '0 B outbound',
        encryption: 'Air-Gapped · Local TLS 1.3',
        statusLabel: 'Inside 0 B Egress',
        pos: [0.85, 0, -0.35],
        size: [1.02, 0.78, 1.02],
        stacks: 1,
      },
      {
        id: 'router-mesh',
        label: 'Local Mesh Router',
        shortLabel: 'MESH ROUTER',
        role: 'Zero-trust LAN scheduler and load balancer',
        note: 'The mesh router schedules team jobs across Alpha and Beta without a WAN default route.',
        kind: 'router',
        hardware: '10 GbE · Hardware mTLS termination',
        latency: '0.5 ms LAN',
        egress: '0 B outbound',
        encryption: 'Strict RFC1918 ACL',
        statusLabel: 'Inside 0 B Egress',
        pos: [0.05, 0.04, 1.62],
        size: [0.84, 0.34, 0.7],
      },
      {
        id: 'n8n-host',
        label: 'n8n Automation Host',
        shortLabel: 'N8N HOST',
        role: 'Team workflow automation runner',
        note: 'n8n fans document and retrieval jobs through the local mesh router to the inference pair.',
        kind: 'workflow',
        hardware: 'Self-hosted n8n · RFC1918 only',
        latency: '1.1 ms LAN',
        egress: '0 B outbound',
        encryption: 'mTLS · Local WireGuard',
        statusLabel: 'Inside 0 B Egress',
        pos: [-2.45, 0.1, 1.85],
        size: [0.8, 0.28, 0.7],
      },
      {
        id: 'ws-studio',
        label: 'Engineering Mac',
        shortLabel: 'ENG STUDIO',
        role: 'Primary development workstation',
        note: 'Engineering uses this Mac as a local CLI and IDE client against the private inference mesh.',
        kind: 'workstation',
        hardware: 'macOS · Local CLI & IDE bridge',
        latency: '0.9 ms LAN',
        egress: '0 B outbound',
        encryption: 'mTLS · Local WireGuard',
        statusLabel: 'Inside 0 B Egress',
        pos: [2.55, 0.08, 1.45],
        size: [0.84, 0.24, 0.64],
      },
      {
        id: 'ws-ops',
        label: 'Ops Workstation',
        shortLabel: 'OPS DESK',
        role: 'Team document and analytics workstation',
        note: 'Ops reviews local documents and runbooks on a workstation that never leaves the RFC1918 mesh.',
        kind: 'workstation',
        hardware: 'macOS / Linux · Local agent client',
        latency: '1.0 ms LAN',
        egress: '0 B outbound',
        encryption: 'mTLS · Local WireGuard',
        statusLabel: 'Inside 0 B Egress',
        pos: [1.55, 0.08, 2.15],
        size: [0.82, 0.24, 0.62],
      },
      {
        id: 'vault-main',
        label: 'Shared Encrypted Vault',
        shortLabel: 'SHARED VAULT',
        role: 'Team vector store and encrypted backups',
        note: 'The shared vault keeps team embeddings and backups encrypted with a local zero-knowledge key.',
        kind: 'vault',
        hardware: '24 TB NVMe NAS · AES-256-GCM',
        latency: '0.7 ms LAN',
        egress: '0 B outbound',
        encryption: 'Zero-knowledge local key',
        statusLabel: 'Inside 0 B Egress',
        pos: [0, 0.18, -2.45],
        size: [0.92, 0.68, 0.92],
      },
      {
        id: 'cloud-ext-1',
        label: 'Public Cloud API',
        shortLabel: 'PUBLIC CLOUD',
        role: 'External internet endpoint',
        note: 'Public cloud APIs are blocked at the perimeter so team prompts cannot leave the building.',
        kind: 'cloud',
        hardware: 'Untrusted WAN',
        latency: 'Blocked at perimeter',
        egress: '0 B permitted',
        encryption: 'Drop-all egress policy',
        statusLabel: 'Blocked at Perimeter',
        pos: [-4.55, 0.8, -2.95],
        size: [0.76, 0.42, 0.76],
      },
      {
        id: 'cloud-ext-2',
        label: 'External Telemetry',
        shortLabel: 'WAN TELEMETRY',
        role: 'Third-party analytics collector',
        note: 'Third-party telemetry collectors are denied so mesh usage never phones home.',
        kind: 'cloud',
        hardware: 'Untrusted WAN',
        latency: 'Blocked at perimeter',
        egress: '0 B permitted',
        encryption: 'Drop-all egress policy',
        statusLabel: 'Blocked at Perimeter',
        pos: [4.6, 0.68, -2.55],
        size: [0.72, 0.38, 0.72],
      },
      {
        id: 'cloud-ext-3',
        label: 'SaaS Model Host',
        shortLabel: 'SAAS MODEL',
        role: 'Remote cloud LLM endpoint',
        note: 'Hosted SaaS model endpoints stay unreachable; inference remains on the local Alpha and Beta nodes.',
        kind: 'cloud',
        hardware: 'Untrusted WAN',
        latency: 'Blocked at perimeter',
        egress: '0 B permitted',
        encryption: 'Drop-all egress policy',
        statusLabel: 'Blocked at Perimeter',
        pos: [0.25, 0.9, -4.85],
        size: [0.74, 0.4, 0.74],
      },
    ],
    links: [
      { from: 'core-a', to: 'core-b', kind: 'primary' },
      { from: 'router-mesh', to: 'core-a', kind: 'primary' },
      { from: 'router-mesh', to: 'core-b', kind: 'primary' },
      { from: 'vault-main', to: 'core-a', kind: 'vault' },
      { from: 'vault-main', to: 'core-b', kind: 'vault' },
      { from: 'n8n-host', to: 'router-mesh', kind: 'edge' },
      { from: 'ws-studio', to: 'router-mesh', kind: 'edge' },
      { from: 'ws-ops', to: 'router-mesh', kind: 'edge' },
    ],
  },
  rack: {
    id: 'rack',
    name: 'Air-Gapped Rack',
    vramLabel: '192 GB',
    contextLabel: '128K ctx',
    baseTokPerSec: 140,
    peakTokPerSec: 188,
    perimeterRadius: 4.35,
    doubleRing: true,
    defaultSelectedId: 'core-a',
    inferenceSourceId: 'ws-clinical',
    inferenceHopId: 'router-mesh',
    inferenceCoreId: 'core-a',
    referenceLatency: '0.2 ms fabric',
    destinationHref: '/consulting/',
    destinationLabel: 'Selective Consulting →',
    nodes: [
      {
        id: 'core-a',
        label: '4U Stacked Inference Rack',
        shortLabel: '4U GPU RACK',
        role: '3-slab air-gapped enterprise GPU cluster',
        note: 'The 4U rack keeps consulting-grade models on stacked local GPUs with no WAN uplink.',
        kind: 'core',
        hardware: '3x Compute Blades · 192 GB VRAM',
        latency: '0.2 ms backplane',
        egress: '0 B outbound',
        encryption: 'Physical Air-Gap · FIPS local TLS',
        statusLabel: 'Inside 0 B Egress',
        pos: [0, 0, -1.2],
        size: [1.38, 1.38, 1.24],
        stacks: 3,
      },
      {
        id: 'router-mesh',
        label: 'Encrypted Mesh Switch',
        shortLabel: 'MESH SWITCH',
        role: '25 GbE isolated VLAN and policy switch',
        note: 'The mesh switch isolates department VLANs and has no physical WAN port.',
        kind: 'router',
        hardware: '25 GbE · Hardware MACsec + mTLS',
        latency: '0.3 ms fabric',
        egress: '0 B outbound',
        encryption: 'Physical WAN port absent',
        statusLabel: 'Inside 0 B Egress',
        pos: [0.12, 0.04, 1.55],
        size: [1.05, 0.36, 0.72],
      },
      {
        id: 'vault-main',
        label: 'Immutable Local Vault',
        shortLabel: 'LOCAL VAULT',
        role: 'Encrypted corpus, audit log, and snapshots',
        note: 'Immutable snapshots and the audit corpus stay on the local array behind HSM-backed keys.',
        kind: 'vault',
        hardware: '64 TB NVMe Array · WORM snapshots',
        latency: '0.5 ms fabric',
        egress: '0 B outbound',
        encryption: 'HSM-backed AES-256-GCM',
        statusLabel: 'Inside 0 B Egress',
        pos: [0, 0.22, -3.15],
        size: [1.04, 0.76, 0.96],
      },
      {
        id: 'ws-clinical',
        label: 'Clinical / Lab Terminal',
        shortLabel: 'CLINICAL LAB',
        role: 'Zero-egress research and diagnostic node',
        note: 'Clinical and lab staff query local models from a hardened terminal on the air-gapped VLAN.',
        kind: 'workstation',
        hardware: 'Hardened Workstation · Local SSO',
        latency: '0.7 ms LAN',
        egress: '0 B outbound',
        encryption: 'MACsec + mTLS',
        statusLabel: 'Inside 0 B Egress',
        pos: [-2.95, 0.08, 0.55],
        size: [0.82, 0.24, 0.62],
      },
      {
        id: 'ws-studio',
        label: 'Engineering Pod',
        shortLabel: 'ENG POD',
        role: 'Code and internal tooling inference client',
        note: 'The engineering pod reaches the rack only through the encrypted mesh switch on 10 GbE.',
        kind: 'workstation',
        hardware: 'macOS / Linux · 10 GbE LAN',
        latency: '0.6 ms LAN',
        egress: '0 B outbound',
        encryption: 'MACsec + mTLS',
        statusLabel: 'Inside 0 B Egress',
        pos: [-1.55, 0.08, 2.85],
        size: [0.84, 0.24, 0.62],
      },
      {
        id: 'ws-ops',
        label: 'Operations Desk',
        shortLabel: 'OPS DESK',
        role: 'Internal document and workflow node',
        note: 'Operations runs internal document workflows against the rack without a public model host.',
        kind: 'workstation',
        hardware: 'Hardened Workstation · Local SSO',
        latency: '0.7 ms LAN',
        egress: '0 B outbound',
        encryption: 'MACsec + mTLS',
        statusLabel: 'Inside 0 B Egress',
        pos: [2.35, 0.08, 2.95],
        size: [0.82, 0.24, 0.62],
      },
      {
        id: 'ws-finance',
        label: 'Finance & Legal Node',
        shortLabel: 'LEGAL / FIN',
        role: 'Confidential contract and ledger analysis',
        note: 'Finance and legal analysis stays on a dedicated air-gap VLAN attached to the local rack.',
        kind: 'workstation',
        hardware: 'Hardened Workstation · Air-Gap VLAN',
        latency: '0.7 ms LAN',
        egress: '0 B outbound',
        encryption: 'MACsec + mTLS',
        statusLabel: 'Inside 0 B Egress',
        pos: [2.95, 0.08, 0.55],
        size: [0.82, 0.24, 0.62],
      },
      {
        id: 'cloud-ext-1',
        label: 'Public Cloud API',
        shortLabel: 'PUBLIC CLOUD',
        role: 'External internet endpoint',
        note: 'Public cloud APIs have no route into the rack; the consulting fabric is physically air-gapped.',
        kind: 'cloud',
        hardware: 'Untrusted WAN',
        latency: 'Physically air-gapped',
        egress: '0 B permitted',
        encryption: 'Zero WAN route',
        statusLabel: 'Blocked at Perimeter',
        pos: [-5.1, 0.86, -3.05],
        size: [0.76, 0.42, 0.76],
      },
      {
        id: 'cloud-ext-2',
        label: 'External Telemetry',
        shortLabel: 'WAN TELEMETRY',
        role: 'Third-party analytics collector',
        note: 'External telemetry collectors cannot reach the rack because the WAN path is physically absent.',
        kind: 'cloud',
        hardware: 'Untrusted WAN',
        latency: 'Physically air-gapped',
        egress: '0 B permitted',
        encryption: 'Zero WAN route',
        statusLabel: 'Blocked at Perimeter',
        pos: [5.15, 0.72, -2.75],
        size: [0.72, 0.38, 0.72],
      },
      {
        id: 'cloud-ext-3',
        label: 'SaaS Model Host',
        shortLabel: 'SAAS MODEL',
        role: 'Remote cloud LLM endpoint',
        note: 'SaaS model hosts remain outside the double-ring perimeter with zero permitted egress.',
        kind: 'cloud',
        hardware: 'Untrusted WAN',
        latency: 'Physically air-gapped',
        egress: '0 B permitted',
        encryption: 'Zero WAN route',
        statusLabel: 'Blocked at Perimeter',
        pos: [0.15, 0.96, -5.35],
        size: [0.76, 0.42, 0.76],
      },
    ],
    links: [
      { from: 'router-mesh', to: 'core-a', kind: 'primary' },
      { from: 'vault-main', to: 'core-a', kind: 'vault' },
      { from: 'ws-clinical', to: 'router-mesh', kind: 'edge' },
      { from: 'ws-studio', to: 'router-mesh', kind: 'edge' },
      { from: 'ws-ops', to: 'router-mesh', kind: 'edge' },
      { from: 'ws-finance', to: 'router-mesh', kind: 'edge' },
    ],
  },
};

const DEFAULT_YAW = 0.62;
const DEFAULT_PITCH = 0.56;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function rgba(r: number, g: number, b: number, a: number): string {
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

function distForTopology(id: TopologyId): number {
  if (id === 'rack') return 14.1;
  if (id === 'single') return 11.1;
  return 12.0;
}

function isTopologyId(value: string): value is TopologyId {
  return value === 'single' || value === 'team' || value === 'rack';
}

function projectPoint(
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

function quadBezier3D(a: Vec3, c: Vec3, b: Vec3, t: number): Vec3 {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
    z: u * u * a.z + 2 * u * t * c.z + t * t * b.z,
  };
}

function getArcControl(a: Vec3, b: Vec3, lift: number): Vec3 {
  return {
    x: (a.x + b.x) * 0.5,
    y: Math.max(a.y, b.y) + lift,
    z: (a.z + b.z) * 0.5,
  };
}

function drawPolygon(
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

function drawBox3D(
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

function seedNodes(topologyId: TopologyId): Map<string, AnimatedNodeState> {
  const nodes = new Map<string, AnimatedNodeState>();
  for (const node of TOPOLOGIES[topologyId].nodes) {
    nodes.set(node.id, {
      id: node.id,
      spec: node,
      x: node.pos[0],
      y: node.pos[1],
      z: node.pos[2],
      sx: node.size[0],
      sy: node.size[1],
      sz: node.size[2],
      alpha: 1,
      active: true,
    });
  }
  return nodes;
}

function formatTelemetry(spec: TopologySpec, tokPerSec: number): string {
  const latencyBit = spec.referenceLatency ? ` · ${spec.referenceLatency}` : '';
  return `Reference profile · ${spec.name} · 0 B outbound · ${spec.vramLabel} VRAM · ${spec.contextLabel} · ${tokPerSec} tok/s${latencyBit}`;
}

function perimeterStatus(node: MeshNodeSpec): string {
  return node.kind === 'cloud' ? 'Blocked outside 0 B Egress perimeter' : 'Inside 0 B Egress perimeter';
}

const NARROW_LABELS: Record<string, string> = {
  'OLLAMA CORE': 'OLLAMA',
  'N8N FLOWS': 'N8N',
  WORKSTATION: 'MAC',
  'LOCAL VAULT': 'VAULT',
  'PUBLIC CLOUD': 'CLOUD',
  'WAN TELEMETRY': 'WAN',
  'CORE ALPHA': 'ALPHA',
  'CORE BETA': 'BETA',
  'MESH ROUTER': 'ROUTER',
  'N8N HOST': 'N8N',
  'ENG STUDIO': 'ENG',
  'OPS DESK': 'OPS',
  'SHARED VAULT': 'VAULT',
  'SAAS MODEL': 'SAAS',
  '4U GPU RACK': 'RACK',
  'MESH SWITCH': 'SWITCH',
  'CLINICAL LAB': 'LAB',
  'ENG POD': 'ENG',
  'LEGAL / FIN': 'LEGAL',
};

interface LabelCandidate {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  priority: number;
  fill: string;
  font: string;
}

interface LabelBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const LABEL_PAD_X = 6;
const LABEL_PAD_Y = 4;
const LABEL_GAP = 8;
const SOLVER_PASSES = 18;

function labelBox(label: LabelCandidate): LabelBox {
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

function resolveLabelCollisions(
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

function drawLabelPill(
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

let activeCleanup: (() => void) | null = null;

export function initLocalMeshHero3D(): void {
  activeCleanup?.();
  activeCleanup = mountLocalMeshHero3D();
}

function mountLocalMeshHero3D(): (() => void) | null {
  const root = document.querySelector<HTMLElement>('[data-local-mesh]');
  if (!root) return null;

  const canvas = root.querySelector<HTMLCanvasElement>('[data-mesh-canvas]');
  const viewport = root.querySelector<HTMLElement>('[data-mesh-viewport]');
  const fallback = root.querySelector<HTMLElement>('[data-mesh-fallback]');
  const telemetryEl = root.querySelector<HTMLElement>('[data-mesh-telemetry]');
  const inspectorEl = root.querySelector<HTMLElement>('[data-mesh-inspector]');
  const inspectorNameEl = root.querySelector<HTMLElement>('[data-mesh-inspector-name]');
  const inspectorRoleEl = root.querySelector<HTMLElement>('[data-mesh-inspector-role]');
  const inspectorStatusEl = root.querySelector<HTMLElement>('[data-mesh-inspector-status]');
  const inspectorNoteEl = root.querySelector<HTMLElement>('[data-mesh-inspector-note]');
  const inspectorLinkEl = root.querySelector<HTMLAnchorElement>('[data-mesh-inspector-link]');
  const inferenceBtn = root.querySelector<HTMLButtonElement>('[data-mesh-inference]');
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-mesh-reset]');
  const topologyButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-mesh-topology]'));

  if (!canvas || !viewport) return null;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarsePointerQuery = window.matchMedia('(pointer: coarse)');
  const narrowViewportQuery = window.matchMedia('(max-width: 767px)');

  const state = {
    topologyId: 'team' as TopologyId,
    selectedNodeId: 'core-a',
    hoveredNodeId: null as string | null,
    reducedMotion: motionQuery.matches,
    yaw: DEFAULT_YAW,
    pitch: DEFAULT_PITCH,
    dist: distForTopology('team'),
    targetYaw: DEFAULT_YAW,
    targetPitch: DEFAULT_PITCH,
    targetDist: distForTopology('team'),
    hoverParallaxX: 0,
    hoverParallaxY: 0,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragMoved: false,
    pendingTouch: false,
    touchOriginX: 0,
    touchOriginY: 0,
    animNodes: seedNodes('team'),
    perimeterRadius: TOPOLOGIES.team.perimeterRadius,
    time: 0,
    nextProbeAt: 1.4,
    probes: [] as ProbeAnim[],
    inference: {
      active: false,
      elapsed: 0,
      duration: 3.4,
      runCount: 0,
    } as InferenceRun,
    hits: [] as ScreenHit[],
    lastPhase: 'idle' as InferencePhase,
    lastTok: TOPOLOGIES.team.baseTokPerSec,
  };

  let width = 320;
  let height = 320;
  let dpr = 1;
  let cachedBgGrad: CanvasGradient | null = null;
  let cachedBgKey = '';
  let cachedScrim: CanvasGradient | null = null;
  let cachedScrimKey = '';
  let rafId = 0;
  let lastTs = performance.now();
  let running = false;
  let inView = true;
  let pageVisible = document.visibilityState !== 'hidden';
  let disposed = false;

  const currentSpec = (): TopologySpec => TOPOLOGIES[state.topologyId];

  const selectedOrDefault = (): MeshNodeSpec => {
    const spec = currentSpec();
    return spec.nodes.find((node) => node.id === state.selectedNodeId) ?? spec.nodes[0];
  };

  const syncTelemetry = (): void => {
    if (!telemetryEl) return;
    telemetryEl.textContent = formatTelemetry(currentSpec(), state.lastTok);
  };

  const syncInspector = (): void => {
    const spec = currentSpec();
    const node = selectedOrDefault();
    if (inspectorNameEl) inspectorNameEl.textContent = node.label;
    if (inspectorRoleEl) inspectorRoleEl.textContent = node.role;
    if (inspectorStatusEl) inspectorStatusEl.textContent = perimeterStatus(node);
    if (inspectorNoteEl) inspectorNoteEl.textContent = node.note;
    if (inspectorEl) {
      inspectorEl.dataset.blocked = node.kind === 'cloud' ? 'true' : 'false';
    }
    if (!inspectorLinkEl) return;
    if (node.kind === 'cloud') {
      inspectorLinkEl.hidden = true;
      inspectorLinkEl.removeAttribute('href');
      inspectorLinkEl.textContent = '';
      return;
    }
    inspectorLinkEl.hidden = false;
    inspectorLinkEl.href = spec.destinationHref;
    inspectorLinkEl.textContent = spec.destinationLabel;
  };

  const selectNode = (id: string): void => {
    state.selectedNodeId = id;
    syncInspector();
    requestFrame();
  };

  const cycleSelectedNode = (direction: number): void => {
    const nodes = currentSpec().nodes;
    const index = Math.max(
      0,
      nodes.findIndex((node) => node.id === state.selectedNodeId),
    );
    const next = nodes[(index + direction + nodes.length) % nodes.length];
    if (next) selectNode(next.id);
  };

  const syncTopologyButtons = (): void => {
    for (const btn of topologyButtons) {
      const id = btn.dataset.meshTopology ?? '';
      const selected = id === state.topologyId;
      btn.setAttribute('aria-checked', selected ? 'true' : 'false');
      btn.classList.toggle('is-active', selected);
    }
  };

  const syncCanvasLabel = (): void => {
    const spec = currentSpec();
    const localCount = spec.nodes.filter((node) => node.kind !== 'cloud').length;
    const blockedCount = spec.nodes.filter((node) => node.kind === 'cloud').length;
    canvas.setAttribute(
      'aria-label',
      `Interactive 3D Local Mesh topology showing ${spec.name} private on-premise AI with ${localCount} local nodes, zero iOS app nodes, inside an air-gapped perimeter and ${blockedCount} blocked external cloud endpoints. Drag to orbit, click a node to inspect, use [ and ] to cycle nodes, or use arrow keys.`,
    );
  };

  const applyTopology = (next: TopologyId): void => {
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

    syncTopologyButtons();
    syncCanvasLabel();
    syncTelemetry();
    syncInspector();
    requestFrame();
  };

  const triggerInference = (): void => {
    state.inference.active = true;
    state.inference.elapsed = 0;
    state.inference.runCount += 1;
    state.lastPhase = 'dispatch';
    syncTelemetry();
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
    const rect = viewport.getBoundingClientRect();
    width = Math.max(280, Math.round(rect.width));
    height = Math.max(280, Math.round(rect.height));
    dpr = targetDpr();
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.dataset.meshDpr = String(dpr);
    cachedBgGrad = null;
    cachedScrim = null;
    requestFrame();
  };

  const hitTest = (clientX: number, clientY: number): string | null => {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const candidates = [...state.hits].sort((a, b) => a.depth - b.depth);
    for (const hit of candidates) {
      if (Math.hypot(x - hit.x, y - hit.y) <= hit.radius) return hit.id;
    }
    return null;
  };

  const drawRing = (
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
  ): void => {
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
  };

  const renderFrame = (now: number): void => {
    const rawDt = (now - lastTs) / 1000;
    lastTs = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    const spec = currentSpec();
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
      syncTelemetry();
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

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#0B0C0F';
    ctx.fillRect(0, 0, width, height);

    const compactHud = width < 460;
    const hudTop = compactHud ? 50 : 54;
    const hudBottom = compactHud ? 66 : 70;
    const sceneHeight = Math.max(180, height - hudTop - hudBottom);
    const cx = width * 0.5;
    const cy = hudTop + sceneHeight * 0.56;
    const fov = Math.min(width, sceneHeight) * 1.08;

    const flareBucket = Math.round(coreFlare * 8);
    const bgKey = `${width}x${height}:${cx.toFixed(1)}:${cy.toFixed(1)}:${flareBucket}`;
    if (!cachedBgGrad || cachedBgKey !== bgKey) {
      cachedBgGrad = ctx.createRadialGradient(cx, cy - 20, 24, cx, cy, Math.max(width, height) * 0.65);
      cachedBgGrad.addColorStop(0, rgba(217, 130, 59, 0.1 + (flareBucket / 8) * 0.12));
      cachedBgGrad.addColorStop(0.45, 'rgba(19, 22, 28, 0.55)');
      cachedBgGrad.addColorStop(1, 'rgba(7, 8, 11, 0.95)');
      cachedBgKey = bgKey;
    }
    ctx.fillStyle = cachedBgGrad;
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

    const radius = state.perimeterRadius;
    drawRing(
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

    const perimeterCaption = spec.doubleRing
      ? 'HARDENED AIR-GAP · 0 B EGRESS'
      : 'AIR-GAPPED PERIMETER · 0 B EGRESS';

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

    if (state.inference.active) {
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
        const slabs = node.spec.stacks || 1;
        const slabGap = 0.08;
        const slabH = (node.sy - slabGap * (slabs - 1)) / slabs;
        const pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(state.time * 2.6);
        const loadRadius = Math.max(node.sx, node.sz) * 0.78 + coreFlare * 0.35;
        drawRing(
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
      } else if (node.spec.kind === 'vault') {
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
      if (node.active) {
        const text = narrowLabels
          ? (NARROW_LABELS[node.spec.shortLabel] ?? node.spec.shortLabel)
          : node.spec.shortLabel;
        ctx.font = labelFont;
        labelCandidates.push({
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
        });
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
    if (!cachedScrim || cachedScrimKey !== scrimKey) {
      cachedScrim = ctx.createLinearGradient(0, 0, 0, hudTop);
      cachedScrim.addColorStop(0, 'rgba(11, 12, 15, 0.88)');
      cachedScrim.addColorStop(1, 'rgba(11, 12, 15, 0)');
      cachedScrimKey = scrimKey;
    }
    ctx.fillStyle = cachedScrim;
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

    ctx.restore();
  };

  const shouldAnimate = (): boolean => inView && pageVisible && !disposed;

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
    if (disposed || !shouldAnimate()) return;
    if (running) return;
    running = true;
    lastTs = performance.now();
    rafId = window.requestAnimationFrame(loop);
  };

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

    const hit = hitTest(event.clientX, event.clientY);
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
      const hit = hitTest(event.clientX, event.clientY);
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
    pageVisible = document.visibilityState !== 'hidden';
    if (pageVisible) requestFrame();
  };

  const observer = new IntersectionObserver(
    (entries) => {
      inView = entries.some((entry) => entry.isIntersecting);
      if (inView) requestFrame();
    },
    { threshold: 0.08 },
  );

  const resizeObserver = new ResizeObserver(() => resize());

  canvas.hidden = false;
  fallback?.setAttribute('hidden', '');
  root.classList.add('is-live');
  canvas.tabIndex = 0;

  resize();
  resizeObserver.observe(viewport);
  observer.observe(root);
  syncTopologyButtons();
  syncCanvasLabel();
  syncTelemetry();
  syncInspector();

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

  requestFrame();

  return () => {
    disposed = true;
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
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
