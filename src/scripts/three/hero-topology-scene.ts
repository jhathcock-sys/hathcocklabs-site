import {
  ACESFilmicToneMapping,
  BoxGeometry,
  type CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DynamicDrawUsage,
  FogExp2,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Object3D,
  OctahedronGeometry,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  QuadraticBezierCurve3,
  Quaternion,
  Raycaster,
  Scene,
  type ShaderMaterial,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { TopologyNode, TopologyNodeId } from '../../lib/engineering';
import {
  createArchitecturalGridMaterial,
  createChamferedSlabGeometry,
  createContactShadowTexture,
  createEtchedPlateTexture,
  createFresnelRimMaterial,
  createStudioEnvironment,
  disposeObject3D,
  getCappedDpr,
  getDocumentTheme,
  getReducedMotionQuery,
  getThemePalette,
  observeDocumentTheme,
  type SceneTheme,
} from './materials';

interface CameraPreset {
  pos: [number, number, number];
  look: [number, number, number];
}

const CAMERA_PRESETS: Record<TopologyNodeId, CameraPreset> = {
  overview: { pos: [4.72, 3.72, 5.38], look: [0.04, 0.28, 0.14] },
  silicon: { pos: [-0.25, 2.85, 2.85], look: [-2.15, 0.34, -0.58] },
  airgap: { pos: [2.25, 2.65, 3.15], look: [0.0, 0.52, 0.04] },
  edge: { pos: [4.25, 2.95, 2.7], look: [2.0, 0.44, -0.5] },
  field: { pos: [3.4, 2.45, 4.25], look: [1.3, 0.32, 1.68] },
};

interface AssemblyHandle {
  id: Exclude<TopologyNodeId, 'overview'>;
  group: Group;
  rimMat: ShaderMaterial;
  baseY: number;
  pulseGlow: number;
}

interface ConduitSpec {
  curve: QuadraticBezierCurve3;
  lane: 'local' | 'verified' | 'sync';
  stage: 0 | 1 | 2;
}

const MAX_PACKETS = 20;
const MAX_PULSE_PACKETS = 15;

// Pre-allocated scratch math objects (zero allocations inside rAF!)
const _v1 = new Vector3();
const _v2 = new Vector3();
const _v3 = new Vector3();
const _up = new Vector3(0, 1, 0);
const _mat4 = new Matrix4();
const _quat = new Quaternion();
const _scale = new Vector3(1, 1, 1);
const _color = new Color();
const _colorCopper = new Color(0xf4a86c);
const _colorEmerald = new Color(0x34d399);
const _ndc = new Vector2();
const _raycaster = new Raycaster();

function tagNodeId(root: Object3D, nodeId: Exclude<TopologyNodeId, 'overview'>): void {
  root.traverse((child) => {
    child.userData.nodeId = nodeId;
  });
}

function addContactShadow(
  parent: Object3D,
  texture: CanvasTexture,
  width: number,
  depth: number,
  opacity: number,
): Mesh {
  const geo = new PlaneGeometry(width, depth);
  const mat = new MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.004;
  parent.add(mesh);
  return mesh;
}

function initHeroTopology(root: HTMLElement): () => void {
  const viewportEl = root.querySelector<HTMLElement>('[data-topo-viewport]');
  const canvasEl = root.querySelector<HTMLCanvasElement>('[data-topo-canvas]');
  const dataEl = root.querySelector<HTMLScriptElement>('[data-topo-nodes]');
  if (!viewportEl || !canvasEl) return () => {};
  const viewport: HTMLElement = viewportEl;
  const canvas: HTMLCanvasElement = canvasEl;

  let nodes: TopologyNode[] = [];
  if (dataEl?.textContent) {
    try {
      nodes = JSON.parse(dataEl.textContent) as TopologyNode[];
    } catch {
      nodes = [];
    }
  }
  const nodeMap = new Map<TopologyNodeId, TopologyNode>();
  for (const n of nodes) nodeMap.set(n.id, n);

  const presetButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-topo-preset]'));
  const pulseButton = root.querySelector<HTMLButtonElement>('[data-topo-pulse]');
  const statusEl = root.querySelector<HTMLElement>('[data-topo-status]');
  const nodeCodeEl = root.querySelector<HTMLElement>('[data-topo-node-code]');
  const nodeLabelEl = root.querySelector<HTMLElement>('[data-topo-node-label]');
  const nodeSubtitleEl = root.querySelector<HTMLElement>('[data-topo-node-subtitle]');
  const egressEl = root.querySelector<HTMLElement>('[data-topo-egress]');
  const latencyEl = root.querySelector<HTMLElement>('[data-topo-latency]');
  const verificationEl = root.querySelector<HTMLElement>('[data-topo-verification]');

  let activePreset: TopologyNodeId = 'overview';
  let hoveredNode: Exclude<TopologyNodeId, 'overview'> | null = null;
  let pulseActive = false;
  let pulseElapsed = 0;
  const pulseDuration = 2.6;

  function syncTelemetryDom(id: TopologyNodeId, pulsePhaseText?: string): void {
    const info = nodeMap.get(id) ?? nodes[0];
    if (info) {
      if (nodeCodeEl) nodeCodeEl.textContent = info.code;
      if (nodeLabelEl) nodeLabelEl.textContent = info.label;
      if (nodeSubtitleEl) nodeSubtitleEl.textContent = info.subtitle;
      if (egressEl) egressEl.textContent = info.egressPolicy;
      if (latencyEl) latencyEl.textContent = info.latencySpec;
      if (verificationEl) verificationEl.textContent = info.verificationSpec;
    }

    if (statusEl) {
      statusEl.textContent = pulsePhaseText ?? '0 B DEFAULT EGRESS';
    }

    for (const btn of presetButtons) {
      const btnId = btn.dataset.topoPreset as TopologyNodeId | undefined;
      const isSelected = btnId === id;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    }
  }

  // Attempt WebGL initialization with clean fallback on failure
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch {
    root.dataset.webglState = 'fallback';
    return () => {};
  }

  let currentTheme: SceneTheme = getDocumentTheme();
  let targetPalette = getThemePalette(currentTheme);

  renderer.setPixelRatio(getCappedDpr());
  renderer.setSize(Math.max(viewport.clientWidth, 300), Math.max(viewport.clientHeight, 260), false);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = targetPalette.exposure;

  const scene = new Scene();
  const bgColor = new Color(targetPalette.bg);
  const bgTargetColor = new Color(targetPalette.bg);
  scene.background = bgColor;
  const fog = new FogExp2(targetPalette.fog, 0.042);
  scene.fog = fog;

  const envTarget = createStudioEnvironment(renderer);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = targetPalette.envIntensity;

  const camera = new PerspectiveCamera(
    34,
    Math.max(viewport.clientWidth, 300) / Math.max(viewport.clientHeight, 260),
    0.1,
    60,
  );
  const camPos = new Vector3(...CAMERA_PRESETS.overview.pos);
  const camTargetPos = new Vector3(...CAMERA_PRESETS.overview.pos);
  const camLook = new Vector3(...CAMERA_PRESETS.overview.look);
  const camTargetLook = new Vector3(...CAMERA_PRESETS.overview.look);
  camera.position.copy(camPos);
  camera.lookAt(camLook);

  // Studio 3-point lighting rig (key, architectural rim, soft fill)
  const hemiLight = new HemisphereLight(0xf8f4ec, 0x1a1e26, targetPalette.ambientIntensity);
  scene.add(hemiLight);

  const keyLight = new DirectionalLight(0xfff5e8, targetPalette.keyIntensity);
  keyLight.position.set(6.5, 9.5, 5.5);
  scene.add(keyLight);

  const rimLight = new DirectionalLight(0xf5a663, targetPalette.rimIntensity);
  rimLight.position.set(-7.0, 5.5, -5.5);
  scene.add(rimLight);

  const fillLight = new DirectionalLight(0x88b4d8, targetPalette.fillIntensity);
  fillLight.position.set(-3.5, 4.0, 6.5);
  scene.add(fillLight);

  // Subtle emerald point light inside the Air-Gap inspection chamber
  const airgapPointLight = new PointLight(0x34d399, 0.85, 4.2, 2);
  airgapPointLight.position.set(0.0, 0.65, 0.05);
  scene.add(airgapPointLight);

  // Architectural infinite-fade coordinate floor grid
  const gridMat = createArchitecturalGridMaterial(targetPalette);
  const floorGrid = new Mesh(new PlaneGeometry(24, 24), gridMat);
  floorGrid.rotation.x = -Math.PI / 2;
  floorGrid.position.y = 0;
  scene.add(floorGrid);

  // Shared PBR Materials (theme-lerped smoothly on dark/light switch)
  const anodizedBaseMat = new MeshStandardMaterial({
    color: targetPalette.anodizedBase,
    metalness: 0.78,
    roughness: 0.34,
  });
  const anodizedDarkMat = new MeshStandardMaterial({
    color: targetPalette.anodizedDark,
    metalness: 0.72,
    roughness: 0.42,
  });
  const anodizedFinMat = new MeshStandardMaterial({
    color: targetPalette.anodizedFin,
    metalness: 0.86,
    roughness: 0.24,
  });
  const copperMat = new MeshStandardMaterial({
    color: targetPalette.copper,
    metalness: 0.9,
    roughness: 0.22,
  });
  const emeraldLedMat = new MeshStandardMaterial({
    color: targetPalette.emerald,
    emissive: new Color(targetPalette.emerald),
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0.1,
  });
  const airgapCoreMat = new MeshStandardMaterial({
    color: targetPalette.copper,
    emissive: new Color(targetPalette.copper),
    emissiveIntensity: 1.15,
    roughness: 0.2,
    metalness: 0.3,
  });
  const glassMat = new MeshPhysicalMaterial({
    color: targetPalette.glassColor,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: targetPalette.glassOpacity,
    reflectivity: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const shadowTex = createContactShadowTexture();
  const contactShadows: Mesh[] = [];
  const assemblies: AssemblyHandle[] = [];
  const clickableRoots: Object3D[] = [];

  // =========================================================================
  // ASSEMBLY 1: SOVEREIGN SILICON CORE (`silicon`)
  // =========================================================================
  const siliconGroup = new Group();
  siliconGroup.position.set(-2.15, 0, -0.58);

  const siliconPlateTex = createEtchedPlateTexture({
    code: '01',
    label: 'SOVEREIGN SILICON',
    sublabel: '61.6 TOK/S · 400 GB/S FABRIC',
    accent: 'copper',
    variant: 'silicon',
  });
  const siliconTopPlateMat = new MeshStandardMaterial({
    map: siliconPlateTex,
    metalness: 0.65,
    roughness: 0.36,
  });

  const siliconChassisGeo = createChamferedSlabGeometry(2.15, 0.34, 1.55, 0.11, 0.032);
  const siliconChassis = new Mesh(siliconChassisGeo, anodizedBaseMat);
  siliconChassis.position.y = 0.22;
  siliconGroup.add(siliconChassis);

  // Recessed machined base plinth
  const siliconPlinth = new Mesh(createChamferedSlabGeometry(1.94, 0.07, 1.36, 0.08, 0.014), anodizedDarkMat);
  siliconPlinth.position.y = 0.04;
  siliconGroup.add(siliconPlinth);

  // Laser-etched top inlay plate
  const siliconInlay = new Mesh(new PlaneGeometry(1.86, 1.26), siliconTopPlateMat);
  siliconInlay.rotation.x = -Math.PI / 2;
  siliconInlay.position.y = 0.392;
  siliconGroup.add(siliconInlay);

  // Instanced machined heatsink fin array (18 precision aluminum fins)
  const finCount = 18;
  const finGeo = new BoxGeometry(0.032, 0.22, 0.94);
  const finMesh = new InstancedMesh(finGeo, anodizedFinMat, finCount);
  for (let i = 0; i < finCount; i++) {
    const x = -0.78 + (i / (finCount - 1)) * 1.56;
    _mat4.makeTranslation(x, 0.495, -0.04);
    finMesh.setMatrixAt(i, _mat4);
  }
  finMesh.instanceMatrix.needsUpdate = true;
  siliconGroup.add(finMesh);

  // Dual machined copper heatpipe inlays flanking heatsink array
  const pipeGeo = new CylinderGeometry(0.028, 0.028, 1.82, 12);
  pipeGeo.rotateZ(Math.PI / 2);
  const pipeFront = new Mesh(pipeGeo, copperMat);
  pipeFront.position.set(0, 0.415, 0.52);
  const pipeBack = new Mesh(pipeGeo, copperMat);
  pipeBack.position.set(0, 0.415, -0.58);
  siliconGroup.add(pipeFront, pipeBack);

  // 4 machined corner hex standoffs (InstancedMesh)
  const standoffGeo = new CylinderGeometry(0.04, 0.04, 0.06, 6);
  const standoffs = new InstancedMesh(standoffGeo, copperMat, 4);
  const standoffCoords: [number, number][] = [
    [-0.92, -0.62],
    [0.92, -0.62],
    [-0.92, 0.62],
    [0.92, 0.62],
  ];
  standoffCoords.forEach(([sx, sz], idx) => {
    _mat4.makeTranslation(sx, 0.41, sz);
    standoffs.setMatrixAt(idx, _mat4);
  });
  standoffs.instanceMatrix.needsUpdate = true;
  siliconGroup.add(standoffs);

  // Recessed glowing emerald status strip on front bezel
  const statusStrip = new Mesh(new BoxGeometry(0.76, 0.036, 0.035), emeraldLedMat);
  statusStrip.position.set(-0.42, 0.22, 0.772);
  siliconGroup.add(statusStrip);

  // Fresnel rim highlight shell
  const siliconRimMat = createFresnelRimMaterial(targetPalette.copperBright, 0.14);
  const siliconRim = new Mesh(createChamferedSlabGeometry(2.22, 0.4, 1.62, 0.12, 0.034), siliconRimMat);
  siliconRim.position.y = 0.22;
  siliconGroup.add(siliconRim);

  contactShadows.push(addContactShadow(siliconGroup, shadowTex, 3.1, 2.35, targetPalette.shadowOpacity));
  tagNodeId(siliconGroup, 'silicon');
  scene.add(siliconGroup);
  clickableRoots.push(siliconGroup);
  assemblies.push({ id: 'silicon', group: siliconGroup, rimMat: siliconRimMat, baseY: 0, pulseGlow: 0 });

  // =========================================================================
  // ASSEMBLY 2: 3-ZONE AIR-GAP BUS (`airgap`)
  // =========================================================================
  const airgapGroup = new Group();
  airgapGroup.position.set(0.0, 0, 0.04);

  const airgapPlateTex = createEtchedPlateTexture({
    code: '02',
    label: '3-ZONE AIR-GAP',
    sublabel: 'PBKDF2 · STRICT SCHEMA GATE',
    accent: 'emerald',
    variant: 'airgap',
  });
  const airgapTopMat = new MeshStandardMaterial({
    map: airgapPlateTex,
    metalness: 0.62,
    roughness: 0.36,
  });

  // Elevated armored base platform on 4 isolation feet
  const airgapBase = new Mesh(createChamferedSlabGeometry(1.62, 0.18, 1.38, 0.09, 0.024), anodizedBaseMat);
  airgapBase.position.y = 0.22;
  airgapGroup.add(airgapBase);

  const airgapInlay = new Mesh(new PlaneGeometry(1.42, 1.16), airgapTopMat);
  airgapInlay.rotation.x = -Math.PI / 2;
  airgapInlay.position.y = 0.312;
  airgapGroup.add(airgapInlay);

  const riserGeo = new CylinderGeometry(0.065, 0.075, 0.16, 12);
  const risers = new InstancedMesh(riserGeo, copperMat, 4);
  [
    [-0.64, -0.52],
    [0.64, -0.52],
    [-0.64, 0.52],
    [0.64, 0.52],
  ].forEach(([rx, rz], idx) => {
    _mat4.makeTranslation(rx, 0.08, rz);
    risers.setMatrixAt(idx, _mat4);
  });
  risers.instanceMatrix.needsUpdate = true;
  airgapGroup.add(risers);

  // Flanking precision vertical copper cryptographic isolator fins
  const isoFinGeo = new BoxGeometry(0.036, 0.52, 0.96);
  const isoFins = new InstancedMesh(isoFinGeo, copperMat, 6);
  [-0.62, -0.52, -0.42, 0.42, 0.52, 0.62].forEach((fx, idx) => {
    _mat4.makeTranslation(fx, 0.58, 0);
    isoFins.setMatrixAt(idx, _mat4);
  });
  isoFins.instanceMatrix.needsUpdate = true;
  airgapGroup.add(isoFins);

  // Translucent physical glass inspection chamber
  const chamberGeo = createChamferedSlabGeometry(0.68, 0.58, 0.92, 0.06, 0.02);
  const chamberMesh = new Mesh(chamberGeo, glassMat);
  chamberMesh.position.y = 0.61;
  airgapGroup.add(chamberMesh);

  // Internal copper→emerald verified signal gate core
  const gateCore = new Mesh(createChamferedSlabGeometry(0.26, 0.34, 0.46, 0.04, 0.015), airgapCoreMat);
  gateCore.position.y = 0.61;
  airgapGroup.add(gateCore);

  // Top precision cap rail framing the glass chamber
  const topCap = new Mesh(createChamferedSlabGeometry(1.44, 0.07, 0.22, 0.04, 0.012), anodizedFinMat);
  topCap.position.set(0, 0.93, 0);
  airgapGroup.add(topCap);

  // Thin emerald verification status bar on top cap
  const gateLed = new Mesh(new BoxGeometry(0.56, 0.025, 0.04), emeraldLedMat);
  gateLed.position.set(0, 0.97, 0);
  airgapGroup.add(gateLed);

  const airgapRimMat = createFresnelRimMaterial(targetPalette.emerald, 0.16);
  const airgapRim = new Mesh(createChamferedSlabGeometry(1.68, 0.72, 1.44, 0.1, 0.028), airgapRimMat);
  airgapRim.position.y = 0.54;
  airgapGroup.add(airgapRim);

  contactShadows.push(addContactShadow(airgapGroup, shadowTex, 2.5, 2.2, targetPalette.shadowOpacity));
  tagNodeId(airgapGroup, 'airgap');
  scene.add(airgapGroup);
  clickableRoots.push(airgapGroup);
  assemblies.push({ id: 'airgap', group: airgapGroup, rimMat: airgapRimMat, baseY: 0, pulseGlow: 0 });

  // =========================================================================
  // ASSEMBLY 3: CLOUDFLARE EDGE RING (`edge`)
  // =========================================================================
  const edgeGroup = new Group();
  edgeGroup.position.set(2.02, 0, -0.52);

  // Subtle etched copper ring manifold base
  const edgeRingBase = new Mesh(new TorusGeometry(0.92, 0.036, 12, 48, Math.PI * 1.35), copperMat);
  edgeRingBase.rotation.x = Math.PI / 2;
  edgeRingBase.rotation.z = -Math.PI * 0.68;
  edgeRingBase.position.y = 0.16;
  edgeGroup.add(edgeRingBase);

  // Low-profile anodized circular pedestal deck
  const edgeDeck = new Mesh(new CylinderGeometry(1.12, 1.18, 0.12, 36), anodizedDarkMat);
  edgeDeck.position.y = 0.07;
  edgeGroup.add(edgeDeck);

  // Semi-circular InstancedMesh array of 7 sleek vertical V8 isolate blades
  const bladeCount = 7;
  const bladeGeo = createChamferedSlabGeometry(0.11, 0.76, 0.42, 0.025, 0.012);
  const bladeMesh = new InstancedMesh(bladeGeo, anodizedBaseMat, bladeCount);
  const bladeLedGeo = new BoxGeometry(0.025, 0.14, 0.03);
  const bladeLeds = new InstancedMesh(bladeLedGeo, emeraldLedMat, bladeCount);

  for (let i = 0; i < bladeCount; i++) {
    const t = i / (bladeCount - 1);
    const angle = -Math.PI * 0.62 + t * Math.PI * 1.24;
    const radius = 0.84;
    const bx = Math.cos(angle) * radius;
    const bz = Math.sin(angle) * radius;
    const bladeHeightOffset = 0.48 + Math.sin(t * Math.PI) * 0.08;

    _quat.setFromAxisAngle(_up, -angle);
    _v1.set(bx, bladeHeightOffset, bz);
    _scale.set(1, 1, 1);
    _mat4.compose(_v1, _quat, _scale);
    bladeMesh.setMatrixAt(i, _mat4);

    _v2.set(Math.cos(angle) * (radius - 0.14), bladeHeightOffset + 0.2, Math.sin(angle) * (radius - 0.14));
    _mat4.compose(_v2, _quat, _scale);
    bladeLeds.setMatrixAt(i, _mat4);
  }
  bladeMesh.instanceMatrix.needsUpdate = true;
  bladeLeds.instanceMatrix.needsUpdate = true;
  edgeGroup.add(bladeMesh, bladeLeds);

  // Central D1 edge SQLite cylinder core
  const d1Core = new Mesh(new CylinderGeometry(0.28, 0.3, 0.34, 24), anodizedFinMat);
  d1Core.position.y = 0.28;
  const d1Collar = new Mesh(new TorusGeometry(0.29, 0.02, 10, 32), copperMat);
  d1Collar.rotation.x = Math.PI / 2;
  d1Collar.position.y = 0.43;
  edgeGroup.add(d1Core, d1Collar);

  const edgeRimMat = createFresnelRimMaterial(targetPalette.copperBright, 0.12);
  const edgeRim = new Mesh(new CylinderGeometry(1.16, 1.16, 0.72, 28), edgeRimMat);
  edgeRim.position.y = 0.44;
  edgeGroup.add(edgeRim);

  contactShadows.push(addContactShadow(edgeGroup, shadowTex, 2.85, 2.85, targetPalette.shadowOpacity));
  tagNodeId(edgeGroup, 'edge');
  scene.add(edgeGroup);
  clickableRoots.push(edgeGroup);
  assemblies.push({ id: 'edge', group: edgeGroup, rimMat: edgeRimMat, baseY: 0, pulseGlow: 0 });

  // =========================================================================
  // ASSEMBLY 4: NATIVE FIELD & HARDWARE ENDPOINTS (`field`)
  // =========================================================================
  const fieldGroup = new Group();
  fieldGroup.position.set(1.28, 0, 1.66);

  // Sleek angled iOS/Capacitor mobile hardware monolith
  const phoneHolder = new Group();
  phoneHolder.position.set(-0.32, 0.44, 0.0);
  phoneHolder.rotation.set(-0.28, -0.35, 0.04);

  const phoneBody = new Mesh(createChamferedSlabGeometry(0.54, 0.075, 1.04, 0.09, 0.014), anodizedBaseMat);
  phoneBody.rotation.x = Math.PI / 2;
  const phoneScreen = new Mesh(new PlaneGeometry(0.46, 0.94), glassMat);
  phoneScreen.position.z = 0.041;
  const phoneStatusLine = new Mesh(new BoxGeometry(0.26, 0.018, 0.012), emeraldLedMat);
  phoneStatusLine.position.set(0, 0.34, 0.042);
  const phoneRail = new Mesh(new BoxGeometry(0.32, 0.014, 0.012), copperMat);
  phoneRail.position.set(0, -0.26, 0.042);
  phoneHolder.add(phoneBody, phoneScreen, phoneStatusLine, phoneRail);
  fieldGroup.add(phoneHolder);

  // Companion chamfered CAD / BLE-NFC sensor hardware enclosure
  const sensorBody = new Mesh(createChamferedSlabGeometry(0.72, 0.24, 0.68, 0.07, 0.02), anodizedFinMat);
  sensorBody.position.set(0.46, 0.14, 0.12);
  sensorBody.rotation.y = 0.24;
  const nfcCoil = new Mesh(new TorusGeometry(0.18, 0.016, 10, 28), copperMat);
  nfcCoil.rotation.x = Math.PI / 2;
  nfcCoil.position.set(0.46, 0.268, 0.12);
  const sensorLed = new Mesh(new BoxGeometry(0.16, 0.024, 0.024), emeraldLedMat);
  sensorLed.position.set(0.46, 0.16, 0.465);
  sensorLed.rotation.y = 0.24;
  fieldGroup.add(sensorBody, nfcCoil, sensorLed);

  const fieldRimMat = createFresnelRimMaterial(targetPalette.copperBright, 0.1);
  const fieldRim = new Mesh(createChamferedSlabGeometry(1.48, 0.72, 1.06, 0.12, 0.024), fieldRimMat);
  fieldRim.position.set(0.08, 0.38, 0.06);
  fieldGroup.add(fieldRim);

  contactShadows.push(addContactShadow(fieldGroup, shadowTex, 2.25, 1.85, targetPalette.shadowOpacity));
  tagNodeId(fieldGroup, 'field');
  scene.add(fieldGroup);
  clickableRoots.push(fieldGroup);
  assemblies.push({ id: 'field', group: fieldGroup, rimMat: fieldRimMat, baseY: 0, pulseGlow: 0 });

  // =========================================================================
  // OPTICAL DATA CONDUITS (QuadraticBezierCurve3 + Instanced Packets)
  // =========================================================================
  const conduits: ConduitSpec[] = [
    {
      curve: new QuadraticBezierCurve3(
        new Vector3(-1.12, 0.34, -0.45),
        new Vector3(-0.65, 0.96, -0.22),
        new Vector3(-0.42, 0.56, -0.04),
      ),
      lane: 'local',
      stage: 0,
    },
    {
      curve: new QuadraticBezierCurve3(
        new Vector3(-1.18, 0.28, -0.05),
        new Vector3(-0.62, 0.74, 0.26),
        new Vector3(-0.42, 0.52, 0.16),
      ),
      lane: 'local',
      stage: 0,
    },
    {
      curve: new QuadraticBezierCurve3(
        new Vector3(0.42, 0.58, -0.06),
        new Vector3(1.12, 1.15, -0.34),
        new Vector3(1.62, 0.44, -0.48),
      ),
      lane: 'verified',
      stage: 1,
    },
    {
      curve: new QuadraticBezierCurve3(
        new Vector3(1.86, 0.42, 0.22),
        new Vector3(1.78, 1.05, 0.98),
        new Vector3(1.36, 0.44, 1.48),
      ),
      lane: 'sync',
      stage: 2,
    },
    {
      curve: new QuadraticBezierCurve3(
        new Vector3(-1.38, 0.28, 0.16),
        new Vector3(-0.48, 0.66, 1.38),
        new Vector3(0.76, 0.34, 1.62),
      ),
      lane: 'sync',
      stage: 2,
    },
  ];

  const conduitCopperMat = new MeshStandardMaterial({
    color: targetPalette.copper,
    emissive: new Color(targetPalette.copper),
    emissiveIntensity: 0.35,
    metalness: 0.6,
    roughness: 0.35,
    transparent: true,
    opacity: 0.62,
  });
  const conduitEmeraldMat = new MeshStandardMaterial({
    color: targetPalette.emerald,
    emissive: new Color(targetPalette.emerald),
    emissiveIntensity: 0.38,
    metalness: 0.4,
    roughness: 0.3,
    transparent: true,
    opacity: 0.62,
  });

  for (const c of conduits) {
    const tubeGeo = new TubeGeometry(c.curve, 36, 0.014, 8, false);
    const tubeMesh = new Mesh(tubeGeo, c.lane === 'local' ? conduitCopperMat : conduitEmeraldMat);
    scene.add(tubeMesh);
  }

  // Ambient optical light packets (InstancedMesh, single draw call)
  const packetGeo = new OctahedronGeometry(0.044, 1);
  packetGeo.scale(1.6, 0.72, 0.72);
  const packetMat = new MeshBasicMaterial({ color: 0xffffff });
  const ambientPackets = new InstancedMesh(packetGeo, packetMat, MAX_PACKETS);
  ambientPackets.instanceMatrix.setUsage(DynamicDrawUsage);
  for (let i = 0; i < MAX_PACKETS; i++) {
    const c = conduits[i % conduits.length];
    ambientPackets.setColorAt(i, c.lane === 'local' ? _colorCopper : _colorEmerald);
  }
  if (ambientPackets.instanceColor) ambientPackets.instanceColor.needsUpdate = true;
  scene.add(ambientPackets);

  // High-energy pulse wave packets (activated by "Pulse Trace")
  const pulsePacketGeo = new OctahedronGeometry(0.044, 1);
  pulsePacketGeo.scale(2.5, 0.54, 0.54);
  const pulsePacketMat = new MeshBasicMaterial({ color: 0xffffff });
  const pulsePackets = new InstancedMesh(pulsePacketGeo, pulsePacketMat, MAX_PULSE_PACKETS);
  pulsePackets.instanceMatrix.setUsage(DynamicDrawUsage);
  for (let i = 0; i < MAX_PULSE_PACKETS; i++) {
    _mat4.makeScale(0, 0, 0);
    pulsePackets.setMatrixAt(i, _mat4);
    pulsePackets.setColorAt(i, _colorCopper);
  }
  pulsePackets.instanceMatrix.needsUpdate = true;
  if (pulsePackets.instanceColor) pulsePackets.instanceColor.needsUpdate = true;
  scene.add(pulsePackets);

  // =========================================================================
  // INTERACTION STATE (Orbit, Raycast, Presets, Pulse Wave)
  // =========================================================================
  let orbitYawOffset = 0;
  let orbitPitchOffset = 0;
  let targetYawOffset = 0;
  let targetPitchOffset = 0;
  let pointerParallaxX = 0;
  let pointerParallaxY = 0;

  let isDragging = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;

  const reducedMotionQuery = getReducedMotionQuery();
  let isReducedMotion = reducedMotionQuery.matches;
  let isInViewport = true;
  let isDisposed = false;
  let rafId = 0;
  let lastTime = performance.now();
  let elapsed = 0;
  let themeBlend = 1;

  function selectPreset(id: TopologyNodeId, immediate = false): void {
    activePreset = id;
    const preset = CAMERA_PRESETS[id] ?? CAMERA_PRESETS.overview;
    camTargetPos.set(...preset.pos);
    camTargetLook.set(...preset.look);
    targetYawOffset = 0;
    targetPitchOffset = 0;

    if (immediate || isReducedMotion) {
      camPos.copy(camTargetPos);
      camLook.copy(camTargetLook);
      orbitYawOffset = 0;
      orbitPitchOffset = 0;
      renderSingleFrame(0);
    }

    syncTelemetryDom(id);
  }

  function triggerPulse(): void {
    pulseActive = true;
    pulseElapsed = 0;
    if (isReducedMotion) {
      // Static peak verification snapshot under reduced motion
      pulseElapsed = pulseDuration * 0.52;
      syncTelemetryDom(activePreset, 'VERIFIED GATE · 0 B EGRESS');
      renderSingleFrame(0);
      pulseActive = false;
      return;
    }
    syncTelemetryDom(activePreset, 'TRACING SILICON → AIR-GAP → EDGE');
  }

  function snapThemeImmediate(): void {
    themeBlend = 1;
    bgColor.copy(bgTargetColor);
    fog.color.copy(bgTargetColor);
    anodizedBaseMat.color.setHex(targetPalette.anodizedBase);
    anodizedDarkMat.color.setHex(targetPalette.anodizedDark);
    anodizedFinMat.color.setHex(targetPalette.anodizedFin);
    copperMat.color.setHex(targetPalette.copper);
    emeraldLedMat.color.setHex(targetPalette.emerald);
    emeraldLedMat.emissive.setHex(targetPalette.emerald);
    glassMat.color.setHex(targetPalette.glassColor);
    glassMat.opacity = targetPalette.glassOpacity;
    gridMat.uniforms.uMajorColor.value.setHex(targetPalette.gridMajor);
    gridMat.uniforms.uMinorColor.value.setHex(targetPalette.gridMinor);
    gridMat.uniforms.uAccentColor.value.setHex(targetPalette.gridAccent);
    gridMat.uniforms.uOpacity.value = targetPalette.gridOpacity;
    hemiLight.intensity = targetPalette.ambientIntensity;
    keyLight.intensity = targetPalette.keyIntensity;
    rimLight.intensity = targetPalette.rimIntensity;
    fillLight.intensity = targetPalette.fillIntensity;
    scene.environmentIntensity = targetPalette.envIntensity;
    renderer.toneMappingExposure = targetPalette.exposure;
    for (const s of contactShadows) {
      (s.material as MeshBasicMaterial).opacity = targetPalette.shadowOpacity;
    }
  }

  function applyTheme(nextTheme: SceneTheme, immediate = false): void {
    currentTheme = nextTheme;
    targetPalette = getThemePalette(nextTheme);
    bgTargetColor.setHex(targetPalette.bg);
    if (immediate || isReducedMotion || !isInViewport || document.hidden) {
      snapThemeImmediate();
      if (isReducedMotion || !isInViewport) renderSingleFrame(0);
    } else {
      themeBlend = 0;
    }
  }

  function updatePacketTransform(
    mesh: InstancedMesh,
    index: number,
    curve: QuadraticBezierCurve3,
    t: number,
    scaleMult: number,
  ): void {
    const clamped = Math.max(0.001, Math.min(0.999, t));
    curve.getPoint(clamped, _v1);
    curve.getTangent(clamped, _v2).normalize();
    _v3.set(1, 0, 0);
    _quat.setFromUnitVectors(_v3, _v2);
    _scale.set(scaleMult, scaleMult, scaleMult);
    _mat4.compose(_v1, _quat, _scale);
    mesh.setMatrixAt(index, _mat4);
  }

  function renderSingleFrame(dt: number): void {
    if (isDisposed) return;

    // 1. Smooth theme transition with exact final snap (zero residual grey tint)
    if (themeBlend < 1) {
      themeBlend = Math.min(1, themeBlend + dt * 2.6);
      if (themeBlend >= 1) {
        snapThemeImmediate();
      } else {
        const k = Math.min(1, dt * 8.5);
        bgColor.lerp(bgTargetColor, k);
        fog.color.copy(bgColor);
        _color.setHex(targetPalette.anodizedBase);
        anodizedBaseMat.color.lerp(_color, k);
        _color.setHex(targetPalette.anodizedDark);
        anodizedDarkMat.color.lerp(_color, k);
        _color.setHex(targetPalette.anodizedFin);
        anodizedFinMat.color.lerp(_color, k);
        _color.setHex(targetPalette.copper);
        copperMat.color.lerp(_color, k);
        _color.setHex(targetPalette.emerald);
        emeraldLedMat.color.lerp(_color, k);
        emeraldLedMat.emissive.lerp(_color, k);
        _color.setHex(targetPalette.glassColor);
        glassMat.color.lerp(_color, k);
        glassMat.opacity += (targetPalette.glassOpacity - glassMat.opacity) * k;

        _color.setHex(targetPalette.gridMajor);
        (gridMat.uniforms.uMajorColor.value as Color).lerp(_color, k);
        _color.setHex(targetPalette.gridMinor);
        (gridMat.uniforms.uMinorColor.value as Color).lerp(_color, k);
        _color.setHex(targetPalette.gridAccent);
        (gridMat.uniforms.uAccentColor.value as Color).lerp(_color, k);
        gridMat.uniforms.uOpacity.value += (targetPalette.gridOpacity - gridMat.uniforms.uOpacity.value) * k;

        hemiLight.intensity += (targetPalette.ambientIntensity - hemiLight.intensity) * k;
        keyLight.intensity += (targetPalette.keyIntensity - keyLight.intensity) * k;
        rimLight.intensity += (targetPalette.rimIntensity - rimLight.intensity) * k;
        fillLight.intensity += (targetPalette.fillIntensity - fillLight.intensity) * k;
        scene.environmentIntensity += (targetPalette.envIntensity - scene.environmentIntensity) * k;
        renderer.toneMappingExposure += (targetPalette.exposure - renderer.toneMappingExposure) * k;
        for (const s of contactShadows) {
          const sm = s.material as MeshBasicMaterial;
          sm.opacity += (targetPalette.shadowOpacity - sm.opacity) * k;
        }
      }
    }

    // 2. Smooth damped camera interpolation + user orbit offset
    const camLerp = isReducedMotion ? 1 : Math.min(1, dt * 5.2);
    camPos.lerp(camTargetPos, camLerp);
    camLook.lerp(camTargetLook, camLerp);
    orbitYawOffset += (targetYawOffset - orbitYawOffset) * Math.min(1, dt * 6.5);
    orbitPitchOffset += (targetPitchOffset - orbitPitchOffset) * Math.min(1, dt * 6.5);

    const idleYaw = isReducedMotion ? 0 : Math.sin(elapsed * 0.24) * 0.055 + pointerParallaxX * 0.09;
    const idlePitch = isReducedMotion ? 0 : pointerParallaxY * 0.045;
    const totalYaw = orbitYawOffset + idleYaw;
    const totalPitch = Math.max(-0.24, Math.min(0.28, orbitPitchOffset + idlePitch));

    // Rotate camera offset vector around camLook without allocating
    const aspectPull = camera.aspect < 1.25 ? 1.2 : 1.0;
    _v1.subVectors(camPos, camLook).multiplyScalar(aspectPull);
    const cosY = Math.cos(totalYaw);
    const sinY = Math.sin(totalYaw);
    const rx = _v1.x * cosY - _v1.z * sinY;
    const rz = _v1.x * sinY + _v1.z * cosY;
    _v1.set(rx, Math.max(1.25, _v1.y + totalPitch * 2.2), rz);
    camera.position.addVectors(camLook, _v1);
    camera.lookAt(camLook);

    // 3. Ambient optical light packets
    for (let i = 0; i < MAX_PACKETS; i++) {
      const c = conduits[i % conduits.length];
      const phaseOffset = Math.floor(i / conduits.length) / (MAX_PACKETS / conduits.length);
      const speed = c.lane === 'local' ? 0.26 : 0.21;
      const t = isReducedMotion ? (0.22 + phaseOffset * 0.7) % 1 : (elapsed * speed + phaseOffset) % 1;
      const fade = Math.sin(t * Math.PI);
      updatePacketTransform(ambientPackets, i, c.curve, t, 0.55 + fade * 0.55);
    }
    ambientPackets.instanceMatrix.needsUpdate = true;

    // 4. Interactive "Pulse Trace" Copper -> Emerald Verification Wave
    let siliconBoost = 0;
    let airgapBoost = 0;
    let edgeBoost = 0;
    let fieldBoost = 0;
    let gateVerifyMix = 0;

    if (pulseActive) {
      pulseElapsed += dt;
      const progress = Math.min(1, pulseElapsed / pulseDuration);

      // Stage 0 (0.00 - 0.36): Silicon -> Air-Gap (copper energy)
      // Stage 1 (0.30 - 0.68): Air-Gap Gate verification flash + Air-Gap -> Edge (emerald)
      // Stage 2 (0.60 - 1.00): Edge -> Field & Local Peer (emerald)
      if (progress < 0.38) {
        siliconBoost = Math.sin((progress / 0.38) * Math.PI);
      }
      if (progress > 0.24 && progress < 0.68) {
        airgapBoost = Math.sin(((progress - 0.24) / 0.44) * Math.PI);
        gateVerifyMix = Math.min(1, (progress - 0.28) / 0.18);
      }
      if (progress > 0.56 && progress < 0.92) {
        edgeBoost = Math.sin(((progress - 0.56) / 0.36) * Math.PI);
      }
      if (progress > 0.68) {
        fieldBoost = Math.sin(((progress - 0.68) / 0.32) * Math.PI);
      }

      if (statusEl) {
        if (progress < 0.34) {
          statusEl.textContent = 'LOCAL INFERENCE · 61.6 TOK/S';
        } else if (progress < 0.66) {
          statusEl.textContent = 'AIR-GAP GATE · VERIFIED';
        } else {
          statusEl.textContent = 'EDGE SYNC · 6 MS STARTUP';
        }
      }

      for (let i = 0; i < MAX_PULSE_PACKETS; i++) {
        const conduitIdx = i % conduits.length;
        const c = conduits[conduitIdx];
        const copyIdx = Math.floor(i / conduits.length);
        const startT = c.stage === 0 ? 0.0 : c.stage === 1 ? 0.36 : 0.62;
        const span = 0.36;
        const localT = (progress - startT - copyIdx * 0.045) / span;

        if (localT > 0 && localT < 1) {
          const s = 0.85 + Math.sin(localT * Math.PI) * 0.5;
          updatePacketTransform(pulsePackets, i, c.curve, localT, s);
          pulsePackets.setColorAt(i, c.stage === 0 ? _colorCopper : _colorEmerald);
        } else {
          _mat4.makeScale(0, 0, 0);
          pulsePackets.setMatrixAt(i, _mat4);
        }
      }
      pulsePackets.instanceMatrix.needsUpdate = true;
      if (pulsePackets.instanceColor) pulsePackets.instanceColor.needsUpdate = true;

      if (pulseElapsed >= pulseDuration) {
        pulseActive = false;
        for (let i = 0; i < MAX_PULSE_PACKETS; i++) {
          _mat4.makeScale(0, 0, 0);
          pulsePackets.setMatrixAt(i, _mat4);
        }
        pulsePackets.instanceMatrix.needsUpdate = true;
        syncTelemetryDom(activePreset, '0 B DEFAULT EGRESS');
      }
    }

    // Air-gap verification core color & point light modulation
    _color.setHex(targetPalette.copper).lerp(_colorEmerald, Math.max(gateVerifyMix, activePreset === 'airgap' ? 0.7 : 0.25));
    airgapCoreMat.color.copy(_color);
    airgapCoreMat.emissive.copy(_color);
    airgapCoreMat.emissiveIntensity = 1.0 + airgapBoost * 1.6;
    airgapPointLight.intensity = 0.75 + airgapBoost * 1.8;

    // Gentle hover / selection / pulse Fresnel rim feedback on assemblies
    const boosts: Record<Exclude<TopologyNodeId, 'overview'>, number> = {
      silicon: siliconBoost,
      airgap: airgapBoost,
      edge: edgeBoost,
      field: fieldBoost,
    };

    for (const a of assemblies) {
      const isSelected = activePreset === a.id;
      const isHovered = hoveredNode === a.id;
      const boost = boosts[a.id];
      const targetRim = (isSelected ? 0.52 : isHovered ? 0.34 : 0.1) + boost * 0.65;
      a.rimMat.uniforms.uOpacity.value += (targetRim - a.rimMat.uniforms.uOpacity.value) * Math.min(1, dt * 8 + (isReducedMotion ? 1 : 0));

      if (boost > 0.15 && a.id !== 'silicon') {
        (a.rimMat.uniforms.uColor.value as Color).copy(_colorEmerald);
      } else {
        (a.rimMat.uniforms.uColor.value as Color).setHex(
          a.id === 'airgap' ? targetPalette.emerald : targetPalette.copperBright,
        );
      }

      const targetLift = isSelected ? 0.045 : isHovered ? 0.02 : 0;
      a.group.position.y += (a.baseY + targetLift - a.group.position.y) * Math.min(1, dt * 7 + (isReducedMotion ? 1 : 0));
    }

    renderer.render(scene, camera);
  }

  function loop(now: number): void {
    if (isDisposed) return;
    rafId = 0;
    if (!isInViewport || document.hidden || isReducedMotion) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;
    renderSingleFrame(dt);
    rafId = requestAnimationFrame(loop);
  }

  function startLoop(): void {
    if (isDisposed || isReducedMotion || !isInViewport || document.hidden || rafId !== 0) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop(): void {
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  // Pointer & Raycast Handlers
  function raycastAt(clientX: number, clientY: number): Exclude<TopologyNodeId, 'overview'> | null {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    _raycaster.setFromCamera(_ndc, camera);
    const hits = _raycaster.intersectObjects(clickableRoots, true);
    for (const hit of hits) {
      const nodeId = hit.object.userData.nodeId as Exclude<TopologyNodeId, 'overview'> | undefined;
      if (nodeId) return nodeId;
    }
    return null;
  }

  function onPointerDown(ev: PointerEvent): void {
    if (ev.button !== 0) return;
    isDragging = true;
    dragMoved = false;
    dragStartX = ev.clientX;
    dragStartY = ev.clientY;
    lastPointerX = ev.clientX;
    lastPointerY = ev.clientY;
    canvas.setPointerCapture(ev.pointerId);
    canvas.style.cursor = 'grabbing';
  }

  function onPointerMove(ev: PointerEvent): void {
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      pointerParallaxX = ((ev.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerParallaxY = ((ev.clientY - rect.top) / rect.height - 0.5) * 2;
    }

    if (isDragging) {
      const dx = ev.clientX - lastPointerX;
      const dy = ev.clientY - lastPointerY;
      lastPointerX = ev.clientX;
      lastPointerY = ev.clientY;
      if (Math.hypot(ev.clientX - dragStartX, ev.clientY - dragStartY) > 6) {
        dragMoved = true;
      }
      targetYawOffset = Math.max(-0.68, Math.min(0.68, targetYawOffset - dx * 0.0055));
      targetPitchOffset = Math.max(-0.22, Math.min(0.24, targetPitchOffset + dy * 0.0032));
      if (isReducedMotion) renderSingleFrame(0.016);
      return;
    }

    const hit = raycastAt(ev.clientX, ev.clientY);
    if (hit !== hoveredNode) {
      hoveredNode = hit;
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      if (isReducedMotion) renderSingleFrame(0);
    }
  }

  function onPointerUp(ev: PointerEvent): void {
    if (!isDragging) return;
    isDragging = false;
    if (canvas.hasPointerCapture(ev.pointerId)) {
      canvas.releasePointerCapture(ev.pointerId);
    }
    canvas.style.cursor = hoveredNode ? 'pointer' : 'grab';

    if (!dragMoved) {
      const hit = raycastAt(ev.clientX, ev.clientY);
      if (hit) {
        selectPreset(hit);
      }
    }
  }

  function onPointerLeave(): void {
    pointerParallaxX = 0;
    pointerParallaxY = 0;
    if (!isDragging) {
      hoveredNode = null;
      canvas.style.cursor = 'grab';
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);

  // Preset & Pulse UI listeners
  const presetListeners: Array<() => void> = [];
  for (const btn of presetButtons) {
    const handler = () => {
      const presetId = btn.dataset.topoPreset as TopologyNodeId | undefined;
      if (presetId) selectPreset(presetId);
    };
    btn.addEventListener('click', handler);
    presetListeners.push(() => btn.removeEventListener('click', handler));
  }

  const onPulseClick = () => triggerPulse();
  pulseButton?.addEventListener('click', onPulseClick);

  // ResizeObserver
  const resizeObserver = new ResizeObserver(() => {
    if (isDisposed) return;
    const width = Math.max(viewport.clientWidth, 280);
    const height = Math.max(viewport.clientHeight, 240);
    renderer.setPixelRatio(getCappedDpr());
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (isReducedMotion) renderSingleFrame(0);
  });
  resizeObserver.observe(viewport);

  // IntersectionObserver (pause offscreen)
  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries.some((e) => e.isIntersecting);
      isInViewport = visible;
      if (visible) {
        startLoop();
      } else {
        stopLoop();
      }
    },
    { threshold: 0.05 },
  );
  intersectionObserver.observe(viewport);

  // Tab visibility pause
  const onVisibilityChange = () => {
    if (document.hidden) {
      stopLoop();
    } else if (isInViewport) {
      startLoop();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  // Reduced motion live listener
  const onReducedMotionChange = (ev: MediaQueryListEvent) => {
    isReducedMotion = ev.matches;
    if (isReducedMotion) {
      stopLoop();
      renderSingleFrame(0);
    } else {
      startLoop();
    }
  };
  reducedMotionQuery.addEventListener('change', onReducedMotionChange);

  // WebGL context-loss fallback
  const onContextLost = (ev: Event) => {
    ev.preventDefault();
    stopLoop();
    root.dataset.webglState = 'fallback';
  };
  canvas.addEventListener('webglcontextlost', onContextLost);

  // Theme observer
  const unobserveTheme = observeDocumentTheme((nextTheme) => applyTheme(nextTheme));

  // Initial state & first frame
  root.dataset.webglState = 'live';
  syncTelemetryDom('overview');
  renderSingleFrame(0);

  let introPulseTimer = 0;
  if (!isReducedMotion) {
    startLoop();
    introPulseTimer = window.setTimeout(() => {
      if (!isDisposed && isInViewport && !document.hidden) {
        triggerPulse();
      }
    }, 850);
  }

  return () => {
    isDisposed = true;
    stopLoop();
    if (introPulseTimer) window.clearTimeout(introPulseTimer);
    unobserveTheme();
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    pulseButton?.removeEventListener('click', onPulseClick);
    for (const off of presetListeners) off();

    scene.environment = null;
    envTarget.dispose();
    disposeObject3D(scene);
    renderer.dispose();
    renderer.forceContextLoss();
  };
}

const mountedRoots = new Map<HTMLElement, () => void>();

function mountAll(): void {
  for (const [root, cleanup] of mountedRoots) {
    if (!root.isConnected) {
      cleanup();
      mountedRoots.delete(root);
    }
  }
  const roots = document.querySelectorAll<HTMLElement>('[data-hero-topology]');
  roots.forEach((root) => {
    if (mountedRoots.has(root)) return;
    mountedRoots.set(root, initHeroTopology(root));
  });
}

function unmountAll(): void {
  for (const cleanup of mountedRoots.values()) cleanup();
  mountedRoots.clear();
}

document.addEventListener('astro:page-load', mountAll);
document.addEventListener('astro:before-swap', unmountAll);
if (document.readyState !== 'loading') {
  mountAll();
}
