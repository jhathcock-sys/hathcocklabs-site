import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { TopologyNodeId } from '../../lib/engineering';
import {
  createArchitecturalGridMaterial,
  createStudioEnvironment,
  disposeObject3D,
  getCappedDpr,
  getDocumentTheme,
  getReducedMotionQuery,
  getThemePalette,
  observeDocumentTheme,
  type SceneTheme,
} from './materials';
import { buildHeroAssemblies, MAX_PACKETS, MAX_PULSE_PACKETS } from './hero-topology-assemblies';
import {
  CAMERA_PRESETS,
  createTopologyDomSync,
  type HeroThemeTargets,
  lerpHeroTheme,
  snapHeroTheme,
  stepPulseWave,
  updatePacketTransform,
} from './hero-topology-theme';

// Pre-allocated scratch math objects (zero allocations inside rAF!)
const _v1 = new Vector3();
const _color = new Color();
const _colorCopper = new Color(0xf4a86c);
const _colorEmerald = new Color(0x34d399);
const _ndc = new Vector2();
const _raycaster = new Raycaster();

function initHeroTopology(root: HTMLElement): () => void {
  const viewportEl = root.querySelector<HTMLElement>('[data-topo-viewport]');
  const canvasEl = root.querySelector<HTMLCanvasElement>('[data-topo-canvas]');
  if (!viewportEl || !canvasEl) return () => {};
  const viewport: HTMLElement = viewportEl;
  const canvas: HTMLCanvasElement = canvasEl;

  const dom = createTopologyDomSync(root);
  const pulseButton = root.querySelector<HTMLButtonElement>('[data-topo-pulse]');

  let activePreset: TopologyNodeId = 'overview';
  let hoveredNode: Exclude<TopologyNodeId, 'overview'> | null = null;
  let pulseActive = false;
  let pulseElapsed = 0;
  const pulseDuration = 2.6;

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch {
    root.dataset.webglState = 'fallback';
    return () => {};
  }

  let targetPalette = getThemePalette(getDocumentTheme());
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

  const camera = new PerspectiveCamera(34, Math.max(viewport.clientWidth, 300) / Math.max(viewport.clientHeight, 260), 0.1, 60);
  const camPos = new Vector3(...CAMERA_PRESETS.overview.pos);
  const camTargetPos = new Vector3(...CAMERA_PRESETS.overview.pos);
  const camLook = new Vector3(...CAMERA_PRESETS.overview.look);
  const camTargetLook = new Vector3(...CAMERA_PRESETS.overview.look);
  camera.position.copy(camPos);
  camera.lookAt(camLook);

  // Studio 3-point lighting rig + Air-Gap emerald point light
  const hemiLight = new HemisphereLight(0xf8f4ec, 0x1a1e26, targetPalette.ambientIntensity);
  const keyLight = new DirectionalLight(0xfff5e8, targetPalette.keyIntensity);
  keyLight.position.set(6.5, 9.5, 5.5);
  const rimLight = new DirectionalLight(0xf5a663, targetPalette.rimIntensity);
  rimLight.position.set(-7.0, 5.5, -5.5);
  const fillLight = new DirectionalLight(0x88b4d8, targetPalette.fillIntensity);
  fillLight.position.set(-3.5, 4.0, 6.5);
  const airgapPointLight = new PointLight(0x34d399, 0.85, 4.2, 2);
  airgapPointLight.position.set(0.0, 0.65, 0.05);
  scene.add(hemiLight, keyLight, rimLight, fillLight, airgapPointLight);

  const gridMat = createArchitecturalGridMaterial(targetPalette);
  const floorGrid = new Mesh(new PlaneGeometry(24, 24), gridMat);
  floorGrid.rotation.x = -Math.PI / 2;
  scene.add(floorGrid);

  const built = buildHeroAssemblies(scene, targetPalette, _colorCopper, _colorEmerald);
  const { assemblies, clickableRoots, conduits, ambientPackets, pulsePackets, airgapCoreMat } = built;

  const themeTargets: HeroThemeTargets = {
    scene,
    renderer,
    bgColor,
    bgTargetColor,
    fog,
    anodizedBaseMat: built.anodizedBaseMat,
    anodizedDarkMat: built.anodizedDarkMat,
    anodizedFinMat: built.anodizedFinMat,
    copperMat: built.copperMat,
    emeraldLedMat: built.emeraldLedMat,
    glassMat: built.glassMat,
    gridMat,
    hemiLight,
    keyLight,
    rimLight,
    fillLight,
    shadowMaterials: built.shadowMaterials,
  };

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
    dom.sync(id);
  }

  function triggerPulse(): void {
    pulseActive = true;
    pulseElapsed = 0;
    if (isReducedMotion) {
      pulseElapsed = pulseDuration * 0.52;
      dom.sync(activePreset, 'VERIFIED GATE · 0 B EGRESS');
      renderSingleFrame(0);
      pulseActive = false;
      return;
    }
    dom.sync(activePreset, 'TRACING SILICON → AIR-GAP → EDGE');
  }

  function applyTheme(nextTheme: SceneTheme, immediate = false): void {
    targetPalette = getThemePalette(nextTheme);
    bgTargetColor.setHex(targetPalette.bg);
    if (immediate || isReducedMotion || !isInViewport || document.hidden) {
      themeBlend = 1;
      snapHeroTheme(themeTargets, targetPalette);
      if (isReducedMotion || !isInViewport) renderSingleFrame(0);
    } else {
      themeBlend = 0;
    }
  }

  function renderSingleFrame(dt: number): void {
    if (isDisposed) return;

    if (themeBlend < 1) {
      themeBlend = Math.min(1, themeBlend + dt * 2.6);
      if (themeBlend >= 1) {
        snapHeroTheme(themeTargets, targetPalette);
      } else {
        lerpHeroTheme(themeTargets, targetPalette, Math.min(1, dt * 8.5), _color);
      }
    }

    const camLerp = isReducedMotion ? 1 : Math.min(1, dt * 5.2);
    camPos.lerp(camTargetPos, camLerp);
    camLook.lerp(camTargetLook, camLerp);
    orbitYawOffset += (targetYawOffset - orbitYawOffset) * Math.min(1, dt * 6.5);
    orbitPitchOffset += (targetPitchOffset - orbitPitchOffset) * Math.min(1, dt * 6.5);

    const idleYaw = isReducedMotion ? 0 : Math.sin(elapsed * 0.24) * 0.055 + pointerParallaxX * 0.09;
    const idlePitch = isReducedMotion ? 0 : pointerParallaxY * 0.045;
    const totalYaw = orbitYawOffset + idleYaw;
    const totalPitch = Math.max(-0.24, Math.min(0.28, orbitPitchOffset + idlePitch));

    const aspectPull = camera.aspect < 1.25 ? 1.2 : 1.0;
    _v1.subVectors(camPos, camLook).multiplyScalar(aspectPull);
    const cosY = Math.cos(totalYaw);
    const sinY = Math.sin(totalYaw);
    _v1.set(_v1.x * cosY - _v1.z * sinY, Math.max(1.25, _v1.y + totalPitch * 2.2), _v1.x * sinY + _v1.z * cosY);
    camera.position.addVectors(camLook, _v1);
    camera.lookAt(camLook);

    for (let i = 0; i < MAX_PACKETS; i++) {
      const c = conduits[i % conduits.length];
      const phaseOffset = Math.floor(i / conduits.length) / (MAX_PACKETS / conduits.length);
      const speed = c.lane === 'local' ? 0.26 : 0.21;
      const t = isReducedMotion ? (0.22 + phaseOffset * 0.7) % 1 : (elapsed * speed + phaseOffset) % 1;
      updatePacketTransform(ambientPackets, i, c.curve, t, 0.55 + Math.sin(t * Math.PI) * 0.55);
    }
    ambientPackets.instanceMatrix.needsUpdate = true;

    let siliconBoost = 0;
    let airgapBoost = 0;
    let edgeBoost = 0;
    let fieldBoost = 0;
    let gateVerifyMix = 0;

    if (pulseActive) {
      pulseElapsed += dt;
      const step = stepPulseWave(
        Math.min(1, pulseElapsed / pulseDuration),
        conduits,
        pulsePackets,
        MAX_PULSE_PACKETS,
        _colorCopper,
        _colorEmerald,
        dom.statusEl,
      );
      siliconBoost = step.siliconBoost;
      airgapBoost = step.airgapBoost;
      edgeBoost = step.edgeBoost;
      fieldBoost = step.fieldBoost;
      gateVerifyMix = step.gateVerifyMix;
      if (step.finished) {
        pulseActive = false;
        dom.sync(activePreset, '0 B DEFAULT EGRESS');
      }
    }

    _color.setHex(targetPalette.copper).lerp(_colorEmerald, Math.max(gateVerifyMix, activePreset === 'airgap' ? 0.7 : 0.25));
    airgapCoreMat.color.copy(_color);
    airgapCoreMat.emissive.copy(_color);
    airgapCoreMat.emissiveIntensity = 1.0 + airgapBoost * 1.6;
    airgapPointLight.intensity = 0.75 + airgapBoost * 1.8;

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
        (a.rimMat.uniforms.uColor.value as Color).setHex(a.id === 'airgap' ? targetPalette.emerald : targetPalette.copperBright);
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

  const startLoop = (): void => {
    if (isDisposed || isReducedMotion || !isInViewport || document.hidden || rafId !== 0) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(loop);
  };
  const stopLoop = (): void => {
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  function raycastAt(clientX: number, clientY: number): Exclude<TopologyNodeId, 'overview'> | null {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    _raycaster.setFromCamera(_ndc, camera);
    for (const hit of _raycaster.intersectObjects(clickableRoots, true)) {
      const nodeId = hit.object.userData.nodeId as Exclude<TopologyNodeId, 'overview'> | undefined;
      if (nodeId) return nodeId;
    }
    return null;
  }

  const onPointerDown = (ev: PointerEvent) => {
    if (ev.button !== 0) return;
    isDragging = true;
    dragMoved = false;
    dragStartX = lastPointerX = ev.clientX;
    dragStartY = lastPointerY = ev.clientY;
    canvas.setPointerCapture(ev.pointerId);
    canvas.style.cursor = 'grabbing';
  };
  const onPointerMove = (ev: PointerEvent) => {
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
      if (Math.hypot(ev.clientX - dragStartX, ev.clientY - dragStartY) > 6) dragMoved = true;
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
  };
  const onPointerUp = (ev: PointerEvent) => {
    if (!isDragging) return;
    isDragging = false;
    if (canvas.hasPointerCapture(ev.pointerId)) canvas.releasePointerCapture(ev.pointerId);
    canvas.style.cursor = hoveredNode ? 'pointer' : 'grab';
    if (!dragMoved) {
      const hit = raycastAt(ev.clientX, ev.clientY);
      if (hit) selectPreset(hit);
    }
  };
  const onPointerLeave = () => {
    pointerParallaxX = 0;
    pointerParallaxY = 0;
    if (!isDragging) {
      hoveredNode = null;
      canvas.style.cursor = 'grab';
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);

  const presetListeners = dom.presetButtons.map((btn) => {
    const handler = () => {
      const presetId = btn.dataset.topoPreset as TopologyNodeId | undefined;
      if (presetId) selectPreset(presetId);
    };
    btn.addEventListener('click', handler);
    return () => btn.removeEventListener('click', handler);
  });
  const onPulseClick = () => triggerPulse();
  pulseButton?.addEventListener('click', onPulseClick);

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

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      isInViewport = entries.some((e) => e.isIntersecting);
      if (isInViewport) startLoop();
      else stopLoop();
    },
    { threshold: 0.05 },
  );
  intersectionObserver.observe(viewport);

  const onVisibilityChange = () => (document.hidden ? stopLoop() : isInViewport && startLoop());
  document.addEventListener('visibilitychange', onVisibilityChange);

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

  const onContextLost = (ev: Event) => {
    ev.preventDefault();
    stopLoop();
    root.dataset.webglState = 'fallback';
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  const unobserveTheme = observeDocumentTheme((nextTheme) => applyTheme(nextTheme));

  root.dataset.webglState = 'live';
  dom.sync('overview');
  renderSingleFrame(0);
  let introPulseTimer = 0;
  if (!isReducedMotion) {
    startLoop();
    introPulseTimer = window.setTimeout(() => {
      if (!isDisposed && isInViewport && !document.hidden) triggerPulse();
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
  document.querySelectorAll<HTMLElement>('[data-hero-topology]').forEach((root) => {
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
if (document.readyState !== 'loading') mountAll();
