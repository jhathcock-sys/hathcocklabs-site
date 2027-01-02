import { type Color, type DirectionalLight, type FogExp2, type HemisphereLight, type InstancedMesh, Matrix4, type MeshBasicMaterial, type MeshPhysicalMaterial, type MeshStandardMaterial, type QuadraticBezierCurve3, Quaternion, type Scene, type ShaderMaterial, Vector3, type WebGLRenderer } from 'three';
import type { TopologyNode, TopologyNodeId } from '../../lib/engineering';
import type { ThemePalette } from './materials';
import type { ConduitSpec } from './hero-topology-assemblies';

const _pv1 = new Vector3();
const _pv2 = new Vector3();
const _pv3 = new Vector3(1, 0, 0);
const _pMat4 = new Matrix4();
const _pQuat = new Quaternion();
const _pScale = new Vector3(1, 1, 1);

export function updatePacketTransform(
  mesh: InstancedMesh,
  index: number,
  curve: QuadraticBezierCurve3,
  t: number,
  scaleMult: number,
): void {
  const clamped = Math.max(0.001, Math.min(0.999, t));
  curve.getPoint(clamped, _pv1);
  curve.getTangent(clamped, _pv2).normalize();
  _pQuat.setFromUnitVectors(_pv3, _pv2);
  _pScale.set(scaleMult, scaleMult, scaleMult);
  _pMat4.compose(_pv1, _pQuat, _pScale);
  mesh.setMatrixAt(index, _pMat4);
}

export interface PulseFrameResult {
  siliconBoost: number;
  airgapBoost: number;
  edgeBoost: number;
  fieldBoost: number;
  gateVerifyMix: number;
  finished: boolean;
}

export function stepPulseWave(
  progress: number,
  conduits: ConduitSpec[],
  pulsePackets: InstancedMesh,
  maxPulsePackets: number,
  colorCopper: Color,
  colorEmerald: Color,
  statusEl: HTMLElement | null,
): PulseFrameResult {
  const siliconBoost = progress < 0.38 ? Math.sin((progress / 0.38) * Math.PI) : 0;
  const airgapBoost = progress > 0.24 && progress < 0.68 ? Math.sin(((progress - 0.24) / 0.44) * Math.PI) : 0;
  const gateVerifyMix = progress > 0.24 && progress < 0.68 ? Math.min(1, (progress - 0.28) / 0.18) : 0;
  const edgeBoost = progress > 0.56 && progress < 0.92 ? Math.sin(((progress - 0.56) / 0.36) * Math.PI) : 0;
  const fieldBoost = progress > 0.68 ? Math.sin(((progress - 0.68) / 0.32) * Math.PI) : 0;

  if (statusEl) {
    statusEl.textContent =
      progress < 0.34
        ? 'LOCAL INFERENCE · 61.6 TOK/S'
        : progress < 0.66
          ? 'AIR-GAP GATE · VERIFIED'
          : 'EDGE SYNC · 6 MS STARTUP';
  }

  for (let i = 0; i < maxPulsePackets; i++) {
    const c = conduits[i % conduits.length];
    const copyIdx = Math.floor(i / conduits.length);
    const startT = c.stage === 0 ? 0.0 : c.stage === 1 ? 0.36 : 0.62;
    const localT = (progress - startT - copyIdx * 0.045) / 0.36;
    if (localT > 0 && localT < 1) {
      updatePacketTransform(pulsePackets, i, c.curve, localT, 0.85 + Math.sin(localT * Math.PI) * 0.5);
      pulsePackets.setColorAt(i, c.stage === 0 ? colorCopper : colorEmerald);
    } else {
      _pMat4.makeScale(0, 0, 0);
      pulsePackets.setMatrixAt(i, _pMat4);
    }
  }
  pulsePackets.instanceMatrix.needsUpdate = true;
  if (pulsePackets.instanceColor) pulsePackets.instanceColor.needsUpdate = true;

  const finished = progress >= 1;
  if (finished) {
    for (let i = 0; i < maxPulsePackets; i++) {
      _pMat4.makeScale(0, 0, 0);
      pulsePackets.setMatrixAt(i, _pMat4);
    }
    pulsePackets.instanceMatrix.needsUpdate = true;
  }
  return { siliconBoost, airgapBoost, edgeBoost, fieldBoost, gateVerifyMix, finished };
}

export interface CameraPreset {
  pos: [number, number, number];
  look: [number, number, number];
}

export const CAMERA_PRESETS: Record<TopologyNodeId, CameraPreset> = {
  overview: { pos: [4.72, 3.72, 5.38], look: [0.04, 0.28, 0.14] },
  silicon: { pos: [-0.25, 2.85, 2.85], look: [-2.15, 0.34, -0.58] },
  airgap: { pos: [2.25, 2.65, 3.15], look: [0.0, 0.52, 0.04] },
  edge: { pos: [4.25, 2.95, 2.7], look: [2.0, 0.44, -0.5] },
  field: { pos: [3.4, 2.45, 4.25], look: [1.3, 0.32, 1.68] },
};

export interface HeroThemeTargets {
  scene: Scene;
  renderer: WebGLRenderer;
  bgColor: Color;
  bgTargetColor: Color;
  fog: FogExp2;
  anodizedBaseMat: MeshStandardMaterial;
  anodizedDarkMat: MeshStandardMaterial;
  anodizedFinMat: MeshStandardMaterial;
  copperMat: MeshStandardMaterial;
  emeraldLedMat: MeshStandardMaterial;
  glassMat: MeshPhysicalMaterial;
  gridMat: ShaderMaterial;
  hemiLight: HemisphereLight;
  keyLight: DirectionalLight;
  rimLight: DirectionalLight;
  fillLight: DirectionalLight;
  shadowMaterials: MeshBasicMaterial[];
}

export function snapHeroTheme(targets: HeroThemeTargets, palette: ThemePalette): void {
  targets.bgColor.copy(targets.bgTargetColor);
  targets.fog.color.copy(targets.bgTargetColor);
  targets.anodizedBaseMat.color.setHex(palette.anodizedBase);
  targets.anodizedDarkMat.color.setHex(palette.anodizedDark);
  targets.anodizedFinMat.color.setHex(palette.anodizedFin);
  targets.copperMat.color.setHex(palette.copper);
  targets.emeraldLedMat.color.setHex(palette.emerald);
  targets.emeraldLedMat.emissive.setHex(palette.emerald);
  targets.glassMat.color.setHex(palette.glassColor);
  targets.glassMat.opacity = palette.glassOpacity;
  targets.gridMat.uniforms.uMajorColor.value.setHex(palette.gridMajor);
  targets.gridMat.uniforms.uMinorColor.value.setHex(palette.gridMinor);
  targets.gridMat.uniforms.uAccentColor.value.setHex(palette.gridAccent);
  targets.gridMat.uniforms.uOpacity.value = palette.gridOpacity;
  targets.hemiLight.intensity = palette.ambientIntensity;
  targets.keyLight.intensity = palette.keyIntensity;
  targets.rimLight.intensity = palette.rimIntensity;
  targets.fillLight.intensity = palette.fillIntensity;
  targets.scene.environmentIntensity = palette.envIntensity;
  targets.renderer.toneMappingExposure = palette.exposure;
  for (const sm of targets.shadowMaterials) {
    sm.opacity = palette.shadowOpacity;
  }
}

export function lerpHeroTheme(
  targets: HeroThemeTargets,
  palette: ThemePalette,
  k: number,
  scratchColor: Color,
): void {
  targets.bgColor.lerp(targets.bgTargetColor, k);
  targets.fog.color.copy(targets.bgColor);
  scratchColor.setHex(palette.anodizedBase);
  targets.anodizedBaseMat.color.lerp(scratchColor, k);
  scratchColor.setHex(palette.anodizedDark);
  targets.anodizedDarkMat.color.lerp(scratchColor, k);
  scratchColor.setHex(palette.anodizedFin);
  targets.anodizedFinMat.color.lerp(scratchColor, k);
  scratchColor.setHex(palette.copper);
  targets.copperMat.color.lerp(scratchColor, k);
  scratchColor.setHex(palette.emerald);
  targets.emeraldLedMat.color.lerp(scratchColor, k);
  targets.emeraldLedMat.emissive.lerp(scratchColor, k);
  scratchColor.setHex(palette.glassColor);
  targets.glassMat.color.lerp(scratchColor, k);
  targets.glassMat.opacity += (palette.glassOpacity - targets.glassMat.opacity) * k;

  scratchColor.setHex(palette.gridMajor);
  (targets.gridMat.uniforms.uMajorColor.value as Color).lerp(scratchColor, k);
  scratchColor.setHex(palette.gridMinor);
  (targets.gridMat.uniforms.uMinorColor.value as Color).lerp(scratchColor, k);
  scratchColor.setHex(palette.gridAccent);
  (targets.gridMat.uniforms.uAccentColor.value as Color).lerp(scratchColor, k);
  targets.gridMat.uniforms.uOpacity.value += (palette.gridOpacity - targets.gridMat.uniforms.uOpacity.value) * k;

  targets.hemiLight.intensity += (palette.ambientIntensity - targets.hemiLight.intensity) * k;
  targets.keyLight.intensity += (palette.keyIntensity - targets.keyLight.intensity) * k;
  targets.rimLight.intensity += (palette.rimIntensity - targets.rimLight.intensity) * k;
  targets.fillLight.intensity += (palette.fillIntensity - targets.fillLight.intensity) * k;
  targets.scene.environmentIntensity += (palette.envIntensity - targets.scene.environmentIntensity) * k;
  targets.renderer.toneMappingExposure += (palette.exposure - targets.renderer.toneMappingExposure) * k;
  for (const sm of targets.shadowMaterials) {
    sm.opacity += (palette.shadowOpacity - sm.opacity) * k;
  }
}

export interface TopologyDomSync {
  statusEl: HTMLElement | null;
  presetButtons: HTMLButtonElement[];
  sync: (id: TopologyNodeId, pulsePhaseText?: string) => void;
}

export function createTopologyDomSync(root: HTMLElement): TopologyDomSync {
  const dataEl = root.querySelector<HTMLScriptElement>('[data-topo-nodes]');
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
  const statusEl = root.querySelector<HTMLElement>('[data-topo-status]');
  const nodeCodeEl = root.querySelector<HTMLElement>('[data-topo-node-code]');
  const nodeLabelEl = root.querySelector<HTMLElement>('[data-topo-node-label]');
  const nodeSubtitleEl = root.querySelector<HTMLElement>('[data-topo-node-subtitle]');
  const egressEl = root.querySelector<HTMLElement>('[data-topo-egress]');
  const latencyEl = root.querySelector<HTMLElement>('[data-topo-latency]');
  const verificationEl = root.querySelector<HTMLElement>('[data-topo-verification]');

  const sync = (id: TopologyNodeId, pulsePhaseText?: string): void => {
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
  };

  return { statusEl, presetButtons, sync };
}
