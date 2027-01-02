import {
  BoxGeometry,
  type CanvasTexture,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  QuadraticBezierCurve3,
  Quaternion,
  type Scene,
  type ShaderMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import type { TopologyNodeId } from '../../lib/engineering';
import {
  createChamferedSlabGeometry,
  createContactShadowTexture,
  createEtchedPlateTexture,
  createFresnelRimMaterial,
  type ThemePalette,
} from './materials';

export interface AssemblyHandle {
  id: Exclude<TopologyNodeId, 'overview'>;
  group: Group;
  rimMat: ShaderMaterial;
  baseY: number;
  pulseGlow: number;
}

export interface ConduitSpec {
  curve: QuadraticBezierCurve3;
  lane: 'local' | 'verified' | 'sync';
  stage: 0 | 1 | 2;
}

export const MAX_PACKETS = 20;
export const MAX_PULSE_PACKETS = 15;

const _v1 = new Vector3();
const _v2 = new Vector3();
const _up = new Vector3(0, 1, 0);
const _mat4 = new Matrix4();
const _quat = new Quaternion();
const _scale = new Vector3(1, 1, 1);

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
): MeshBasicMaterial {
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
  return mat;
}

export interface BuiltHeroAssemblies {
  assemblies: AssemblyHandle[];
  clickableRoots: Object3D[];
  shadowMaterials: MeshBasicMaterial[];
  conduits: ConduitSpec[];
  ambientPackets: InstancedMesh;
  pulsePackets: InstancedMesh;
  anodizedBaseMat: MeshStandardMaterial;
  anodizedDarkMat: MeshStandardMaterial;
  anodizedFinMat: MeshStandardMaterial;
  copperMat: MeshStandardMaterial;
  emeraldLedMat: MeshStandardMaterial;
  airgapCoreMat: MeshStandardMaterial;
  glassMat: MeshPhysicalMaterial;
}

export function buildHeroAssemblies(
  scene: Scene,
  palette: ThemePalette,
  colorCopper: Color,
  colorEmerald: Color,
): BuiltHeroAssemblies {
  const anodizedBaseMat = new MeshStandardMaterial({ color: palette.anodizedBase, metalness: 0.78, roughness: 0.34 });
  const anodizedDarkMat = new MeshStandardMaterial({ color: palette.anodizedDark, metalness: 0.72, roughness: 0.42 });
  const anodizedFinMat = new MeshStandardMaterial({ color: palette.anodizedFin, metalness: 0.86, roughness: 0.24 });
  const copperMat = new MeshStandardMaterial({ color: palette.copper, metalness: 0.9, roughness: 0.22 });
  const emeraldLedMat = new MeshStandardMaterial({
    color: palette.emerald,
    emissive: new Color(palette.emerald),
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0.1,
  });
  const airgapCoreMat = new MeshStandardMaterial({
    color: palette.copper,
    emissive: new Color(palette.copper),
    emissiveIntensity: 1.15,
    roughness: 0.2,
    metalness: 0.3,
  });
  const glassMat = new MeshPhysicalMaterial({
    color: palette.glassColor,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: palette.glassOpacity,
    reflectivity: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const shadowTex = createContactShadowTexture();
  const shadowMaterials: MeshBasicMaterial[] = [];
  const assemblies: AssemblyHandle[] = [];
  const clickableRoots: Object3D[] = [];

  const registerAssembly = (
    id: Exclude<TopologyNodeId, 'overview'>,
    group: Group,
    rimMat: ShaderMaterial,
    shadowW: number,
    shadowD: number,
  ): void => {
    shadowMaterials.push(addContactShadow(group, shadowTex, shadowW, shadowD, palette.shadowOpacity));
    tagNodeId(group, id);
    scene.add(group);
    clickableRoots.push(group);
    assemblies.push({ id, group, rimMat, baseY: 0, pulseGlow: 0 });
  };

  // ASSEMBLY 1: SOVEREIGN SILICON CORE (`silicon`)
  const siliconGroup = new Group();
  siliconGroup.position.set(-2.15, 0, -0.58);
  const siliconTopPlateMat = new MeshStandardMaterial({
    map: createEtchedPlateTexture({
      code: '01',
      label: 'SOVEREIGN SILICON',
      sublabel: '61.6 TOK/S · 400 GB/S FABRIC',
      accent: 'copper',
      variant: 'silicon',
    }),
    metalness: 0.65,
    roughness: 0.36,
  });
  const siliconChassis = new Mesh(createChamferedSlabGeometry(2.15, 0.34, 1.55, 0.11, 0.032), anodizedBaseMat);
  siliconChassis.position.y = 0.22;
  const siliconPlinth = new Mesh(createChamferedSlabGeometry(1.94, 0.07, 1.36, 0.08, 0.014), anodizedDarkMat);
  siliconPlinth.position.y = 0.04;
  const siliconInlay = new Mesh(new PlaneGeometry(1.86, 1.26), siliconTopPlateMat);
  siliconInlay.rotation.x = -Math.PI / 2;
  siliconInlay.position.y = 0.392;
  siliconGroup.add(siliconChassis, siliconPlinth, siliconInlay);

  const finCount = 18;
  const finMesh = new InstancedMesh(new BoxGeometry(0.032, 0.22, 0.94), anodizedFinMat, finCount);
  for (let i = 0; i < finCount; i++) {
    _mat4.makeTranslation(-0.78 + (i / (finCount - 1)) * 1.56, 0.495, -0.04);
    finMesh.setMatrixAt(i, _mat4);
  }
  finMesh.instanceMatrix.needsUpdate = true;

  const pipeGeo = new CylinderGeometry(0.028, 0.028, 1.82, 12);
  pipeGeo.rotateZ(Math.PI / 2);
  const pipeFront = new Mesh(pipeGeo, copperMat);
  pipeFront.position.set(0, 0.415, 0.52);
  const pipeBack = new Mesh(pipeGeo, copperMat);
  pipeBack.position.set(0, 0.415, -0.58);

  const standoffs = new InstancedMesh(new CylinderGeometry(0.04, 0.04, 0.06, 6), copperMat, 4);
  [[-0.92, -0.62], [0.92, -0.62], [-0.92, 0.62], [0.92, 0.62]].forEach(([sx, sz], idx) => {
    _mat4.makeTranslation(sx, 0.41, sz);
    standoffs.setMatrixAt(idx, _mat4);
  });
  standoffs.instanceMatrix.needsUpdate = true;

  const statusStrip = new Mesh(new BoxGeometry(0.76, 0.036, 0.035), emeraldLedMat);
  statusStrip.position.set(-0.42, 0.22, 0.772);
  const siliconRimMat = createFresnelRimMaterial(palette.copperBright, 0.14);
  const siliconRim = new Mesh(createChamferedSlabGeometry(2.22, 0.4, 1.62, 0.12, 0.034), siliconRimMat);
  siliconRim.position.y = 0.22;
  siliconGroup.add(finMesh, pipeFront, pipeBack, standoffs, statusStrip, siliconRim);
  registerAssembly('silicon', siliconGroup, siliconRimMat, 3.1, 2.35);

  // ASSEMBLY 2: 3-ZONE AIR-GAP BUS (`airgap`)
  const airgapGroup = new Group();
  airgapGroup.position.set(0.0, 0, 0.04);
  const airgapTopMat = new MeshStandardMaterial({
    map: createEtchedPlateTexture({
      code: '02',
      label: '3-ZONE AIR-GAP',
      sublabel: 'PBKDF2 · STRICT SCHEMA GATE',
      accent: 'emerald',
      variant: 'airgap',
    }),
    metalness: 0.62,
    roughness: 0.36,
  });
  const airgapBase = new Mesh(createChamferedSlabGeometry(1.62, 0.18, 1.38, 0.09, 0.024), anodizedBaseMat);
  airgapBase.position.y = 0.22;
  const airgapInlay = new Mesh(new PlaneGeometry(1.42, 1.16), airgapTopMat);
  airgapInlay.rotation.x = -Math.PI / 2;
  airgapInlay.position.y = 0.312;

  const risers = new InstancedMesh(new CylinderGeometry(0.065, 0.075, 0.16, 12), copperMat, 4);
  [[-0.64, -0.52], [0.64, -0.52], [-0.64, 0.52], [0.64, 0.52]].forEach(([rx, rz], idx) => {
    _mat4.makeTranslation(rx, 0.08, rz);
    risers.setMatrixAt(idx, _mat4);
  });
  risers.instanceMatrix.needsUpdate = true;

  const isoFins = new InstancedMesh(new BoxGeometry(0.036, 0.52, 0.96), copperMat, 6);
  [-0.62, -0.52, -0.42, 0.42, 0.52, 0.62].forEach((fx, idx) => {
    _mat4.makeTranslation(fx, 0.58, 0);
    isoFins.setMatrixAt(idx, _mat4);
  });
  isoFins.instanceMatrix.needsUpdate = true;

  const chamberMesh = new Mesh(createChamferedSlabGeometry(0.68, 0.58, 0.92, 0.06, 0.02), glassMat);
  chamberMesh.position.y = 0.61;
  const gateCore = new Mesh(createChamferedSlabGeometry(0.26, 0.34, 0.46, 0.04, 0.015), airgapCoreMat);
  gateCore.position.y = 0.61;
  const topCap = new Mesh(createChamferedSlabGeometry(1.44, 0.07, 0.22, 0.04, 0.012), anodizedFinMat);
  topCap.position.set(0, 0.93, 0);
  const gateLed = new Mesh(new BoxGeometry(0.56, 0.025, 0.04), emeraldLedMat);
  gateLed.position.set(0, 0.97, 0);
  const airgapRimMat = createFresnelRimMaterial(palette.emerald, 0.16);
  const airgapRim = new Mesh(createChamferedSlabGeometry(1.68, 0.72, 1.44, 0.1, 0.028), airgapRimMat);
  airgapRim.position.y = 0.54;
  airgapGroup.add(airgapBase, airgapInlay, risers, isoFins, chamberMesh, gateCore, topCap, gateLed, airgapRim);
  registerAssembly('airgap', airgapGroup, airgapRimMat, 2.5, 2.2);

  // ASSEMBLY 3: CLOUDFLARE EDGE RING (`edge`)
  const edgeGroup = new Group();
  edgeGroup.position.set(2.02, 0, -0.52);
  const edgeRingBase = new Mesh(new TorusGeometry(0.92, 0.036, 12, 48, Math.PI * 1.35), copperMat);
  edgeRingBase.rotation.set(Math.PI / 2, 0, -Math.PI * 0.68);
  edgeRingBase.position.y = 0.16;
  const edgeDeck = new Mesh(new CylinderGeometry(1.12, 1.18, 0.12, 36), anodizedDarkMat);
  edgeDeck.position.y = 0.07;

  const bladeCount = 7;
  const bladeMesh = new InstancedMesh(createChamferedSlabGeometry(0.11, 0.76, 0.42, 0.025, 0.012), anodizedBaseMat, bladeCount);
  const bladeLeds = new InstancedMesh(new BoxGeometry(0.025, 0.14, 0.03), emeraldLedMat, bladeCount);
  for (let i = 0; i < bladeCount; i++) {
    const t = i / (bladeCount - 1);
    const angle = -Math.PI * 0.62 + t * Math.PI * 1.24;
    const radius = 0.84;
    const hOff = 0.48 + Math.sin(t * Math.PI) * 0.08;
    _quat.setFromAxisAngle(_up, -angle);
    _v1.set(Math.cos(angle) * radius, hOff, Math.sin(angle) * radius);
    _mat4.compose(_v1, _quat, _scale);
    bladeMesh.setMatrixAt(i, _mat4);
    _v2.set(Math.cos(angle) * (radius - 0.14), hOff + 0.2, Math.sin(angle) * (radius - 0.14));
    _mat4.compose(_v2, _quat, _scale);
    bladeLeds.setMatrixAt(i, _mat4);
  }
  bladeMesh.instanceMatrix.needsUpdate = true;
  bladeLeds.instanceMatrix.needsUpdate = true;

  const d1Core = new Mesh(new CylinderGeometry(0.28, 0.3, 0.34, 24), anodizedFinMat);
  d1Core.position.y = 0.28;
  const d1Collar = new Mesh(new TorusGeometry(0.29, 0.02, 10, 32), copperMat);
  d1Collar.rotation.x = Math.PI / 2;
  d1Collar.position.y = 0.43;
  const edgeRimMat = createFresnelRimMaterial(palette.copperBright, 0.12);
  const edgeRim = new Mesh(new CylinderGeometry(1.16, 1.16, 0.72, 28), edgeRimMat);
  edgeRim.position.y = 0.44;
  edgeGroup.add(edgeRingBase, edgeDeck, bladeMesh, bladeLeds, d1Core, d1Collar, edgeRim);
  registerAssembly('edge', edgeGroup, edgeRimMat, 2.85, 2.85);

  // ASSEMBLY 4: NATIVE FIELD & HARDWARE ENDPOINTS (`field`)
  const fieldGroup = new Group();
  fieldGroup.position.set(1.28, 0, 1.66);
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

  const sensorBody = new Mesh(createChamferedSlabGeometry(0.72, 0.24, 0.68, 0.07, 0.02), anodizedFinMat);
  sensorBody.position.set(0.46, 0.14, 0.12);
  sensorBody.rotation.y = 0.24;
  const nfcCoil = new Mesh(new TorusGeometry(0.18, 0.016, 10, 28), copperMat);
  nfcCoil.rotation.x = Math.PI / 2;
  nfcCoil.position.set(0.46, 0.268, 0.12);
  const sensorLed = new Mesh(new BoxGeometry(0.16, 0.024, 0.024), emeraldLedMat);
  sensorLed.position.set(0.46, 0.16, 0.465);
  sensorLed.rotation.y = 0.24;
  const fieldRimMat = createFresnelRimMaterial(palette.copperBright, 0.1);
  const fieldRim = new Mesh(createChamferedSlabGeometry(1.48, 0.72, 1.06, 0.12, 0.024), fieldRimMat);
  fieldRim.position.set(0.08, 0.38, 0.06);
  fieldGroup.add(phoneHolder, sensorBody, nfcCoil, sensorLed, fieldRim);
  registerAssembly('field', fieldGroup, fieldRimMat, 2.25, 1.85);

  // OPTICAL DATA CONDUITS (QuadraticBezierCurve3 + Instanced Packets)
  const conduits: ConduitSpec[] = [
    { curve: new QuadraticBezierCurve3(new Vector3(-1.12, 0.34, -0.45), new Vector3(-0.65, 0.96, -0.22), new Vector3(-0.42, 0.56, -0.04)), lane: 'local', stage: 0 },
    { curve: new QuadraticBezierCurve3(new Vector3(-1.18, 0.28, -0.05), new Vector3(-0.62, 0.74, 0.26), new Vector3(-0.42, 0.52, 0.16)), lane: 'local', stage: 0 },
    { curve: new QuadraticBezierCurve3(new Vector3(0.42, 0.58, -0.06), new Vector3(1.12, 1.15, -0.34), new Vector3(1.62, 0.44, -0.48)), lane: 'verified', stage: 1 },
    { curve: new QuadraticBezierCurve3(new Vector3(1.86, 0.42, 0.22), new Vector3(1.78, 1.05, 0.98), new Vector3(1.36, 0.44, 1.48)), lane: 'sync', stage: 2 },
    { curve: new QuadraticBezierCurve3(new Vector3(-1.38, 0.28, 0.16), new Vector3(-0.48, 0.66, 1.38), new Vector3(0.76, 0.34, 1.62)), lane: 'sync', stage: 2 },
  ];

  const conduitCopperMat = new MeshStandardMaterial({
    color: palette.copper,
    emissive: new Color(palette.copper),
    emissiveIntensity: 0.35,
    metalness: 0.6,
    roughness: 0.35,
    transparent: true,
    opacity: 0.62,
  });
  const conduitEmeraldMat = new MeshStandardMaterial({
    color: palette.emerald,
    emissive: new Color(palette.emerald),
    emissiveIntensity: 0.38,
    metalness: 0.4,
    roughness: 0.3,
    transparent: true,
    opacity: 0.62,
  });
  for (const c of conduits) {
    scene.add(new Mesh(new TubeGeometry(c.curve, 36, 0.014, 8, false), c.lane === 'local' ? conduitCopperMat : conduitEmeraldMat));
  }

  const packetGeo = new OctahedronGeometry(0.044, 1);
  packetGeo.scale(1.6, 0.72, 0.72);
  const ambientPackets = new InstancedMesh(packetGeo, new MeshBasicMaterial({ color: 0xffffff }), MAX_PACKETS);
  ambientPackets.instanceMatrix.setUsage(DynamicDrawUsage);
  for (let i = 0; i < MAX_PACKETS; i++) {
    ambientPackets.setColorAt(i, conduits[i % conduits.length].lane === 'local' ? colorCopper : colorEmerald);
  }
  if (ambientPackets.instanceColor) ambientPackets.instanceColor.needsUpdate = true;
  scene.add(ambientPackets);

  const pulsePacketGeo = new OctahedronGeometry(0.044, 1);
  pulsePacketGeo.scale(2.5, 0.54, 0.54);
  const pulsePackets = new InstancedMesh(pulsePacketGeo, new MeshBasicMaterial({ color: 0xffffff }), MAX_PULSE_PACKETS);
  pulsePackets.instanceMatrix.setUsage(DynamicDrawUsage);
  for (let i = 0; i < MAX_PULSE_PACKETS; i++) {
    _mat4.makeScale(0, 0, 0);
    pulsePackets.setMatrixAt(i, _mat4);
    pulsePackets.setColorAt(i, colorCopper);
  }
  pulsePackets.instanceMatrix.needsUpdate = true;
  if (pulsePackets.instanceColor) pulsePackets.instanceColor.needsUpdate = true;
  scene.add(pulsePackets);

  return {
    assemblies,
    clickableRoots,
    shadowMaterials,
    conduits,
    ambientPackets,
    pulsePackets,
    anodizedBaseMat,
    anodizedDarkMat,
    anodizedFinMat,
    copperMat,
    emeraldLedMat,
    airgapCoreMat,
    glassMat,
  };
}
