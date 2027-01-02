import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  type MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import {
  createStudioEnvironment,
  disposeObject3D,
  getCappedDpr,
  getDocumentTheme,
  getReducedMotionQuery,
  getThemePalette,
  observeDocumentTheme,
  type SceneTheme,
} from './materials';
import { buildExplodedStackPlates, PLATE_COUNT } from './exploded-stack-plates';

// Pre-allocated scratch math objects (zero allocations inside rAF!)
const _v1 = new Vector3();
const _v2 = new Vector3();
const _color = new Color();
const _ndc = new Vector2();
const _raycaster = new Raycaster();

function initExplodedStack(root: HTMLElement): () => void {
  const viewportEl = root.querySelector<HTMLElement>('[data-stack-viewport]');
  const canvasEl = root.querySelector<HTMLCanvasElement>('[data-stack-canvas]');
  if (!viewportEl || !canvasEl) return () => {};
  const viewport: HTMLElement = viewportEl;
  const canvas: HTMLCanvasElement = canvasEl;

  const chapterCards = Array.from(root.querySelectorAll<HTMLElement>('[data-stack-chapter]'));
  const layerPills = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-stack-pill]'));
  const mobilePanels = Array.from(root.querySelectorAll<HTMLElement>('[data-stack-mobile-panel]'));
  const hudIndexEl = root.querySelector<HTMLElement>('[data-stack-hud-index]');
  const hudLabelEl = root.querySelector<HTMLElement>('[data-stack-hud-label]');

  const reducedMotionQuery = getReducedMotionQuery();
  let isReducedMotion = reducedMotionQuery.matches;
  let activeLayer = 0;
  let targetExplode = window.innerWidth < 1024 || isReducedMotion ? 1 : 0.72;
  let currentExplode = targetExplode;
  let hoveredLayer: number | null = null;

  function syncDomActiveLayer(idx: number): void {
    activeLayer = Math.max(0, Math.min(PLATE_COUNT - 1, idx));
    for (const card of chapterCards) {
      const isActive = Number(card.dataset.stackChapter ?? 0) === activeLayer;
      card.classList.toggle('is-active', isActive);
      card.setAttribute('aria-current', isActive ? 'step' : 'false');
    }
    for (const pill of layerPills) {
      const isActive = Number(pill.dataset.stackPill ?? 0) === activeLayer;
      pill.classList.toggle('is-active', isActive);
      pill.setAttribute('aria-selected', isActive ? 'true' : 'false');
    }
    for (const panel of mobilePanels) {
      panel.hidden = Number(panel.dataset.stackMobilePanel ?? 0) !== activeLayer;
    }
    const activeCard = chapterCards[activeLayer];
    if (hudIndexEl) hudIndexEl.textContent = `0${activeLayer + 1} / 05`;
    if (hudLabelEl && activeCard?.dataset.stackShortLabel) {
      hudLabelEl.textContent = activeCard.dataset.stackShortLabel;
    }
  }

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch {
    root.dataset.webglState = 'fallback';
    syncDomActiveLayer(0);
    return () => {};
  }

  let targetPalette = getThemePalette(getDocumentTheme());
  renderer.setPixelRatio(getCappedDpr());
  renderer.setSize(Math.max(viewport.clientWidth, 280), Math.max(viewport.clientHeight, 260), false);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = targetPalette.exposure;

  const scene = new Scene();
  const bgColor = new Color(targetPalette.bg);
  const bgTargetColor = new Color(targetPalette.bg);
  scene.background = bgColor;
  const fog = new FogExp2(targetPalette.fog, 0.036);
  scene.fog = fog;

  const envTarget = createStudioEnvironment(renderer);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = targetPalette.envIntensity;

  const camera = new PerspectiveCamera(33, Math.max(viewport.clientWidth, 280) / Math.max(viewport.clientHeight, 260), 0.1, 50);
  const camPos = new Vector3(5.2, 4.35, 6.2);
  const camLook = new Vector3(0, 1.55, 0);
  camera.position.copy(camPos);
  camera.lookAt(camLook);

  const hemiLight = new HemisphereLight(0xf8f4ec, 0x191d24, targetPalette.ambientIntensity);
  const keyLight = new DirectionalLight(0xfff5e8, targetPalette.keyIntensity);
  keyLight.position.set(6, 9, 6);
  const rimLight = new DirectionalLight(0xf4a86c, targetPalette.rimIntensity);
  rimLight.position.set(-6.5, 5.5, -5.0);
  const fillLight = new DirectionalLight(0x88b4d8, targetPalette.fillIntensity);
  fillLight.position.set(-4.0, 3.5, 5.5);
  scene.add(hemiLight, keyLight, rimLight, fillLight);

  const built = buildExplodedStackPlates(scene, targetPalette);
  const {
    stackPivot,
    gridMat,
    baseShadow,
    rodMat,
    guideRods,
    plates,
    plateRoots,
    anodizedMaterials,
    finMaterials,
    copperMaterials,
    emeraldMaterials,
    glassMaterials,
  } = built;

  let isInViewport = false;
  let isDisposed = false;
  let rafId = 0;
  let lastTime = performance.now();
  let elapsed = 0;
  let themeBlend = 1;
  let pointerYaw = 0;
  let manualLockUntil = 0;

  function setActiveLayer(idx: number, lockScrollMs = 0): void {
    syncDomActiveLayer(idx);
    if (lockScrollMs > 0) manualLockUntil = performance.now() + lockScrollMs;
    if (isReducedMotion) {
      currentExplode = 1;
      targetExplode = 1;
      renderSingleFrame(0, true);
    }
  }

  function updateScrollState(): void {
    if (isReducedMotion || window.innerWidth < 1024) {
      targetExplode = 1;
      return;
    }
    const rect = root.getBoundingClientRect();
    const vh = window.innerHeight || 800;
    const enterProgress = Math.max(0, Math.min(1, (vh * 0.9 - rect.top) / (vh * 0.52)));
    targetExplode = 0.22 + enterProgress * 0.78;
    if (performance.now() < manualLockUntil) return;

    const readingLine = vh * 0.38;
    let bestIdx = activeLayer;
    let bestDist = Infinity;
    for (let i = 0; i < chapterCards.length; i++) {
      const cr = chapterCards[i].getBoundingClientRect();
      const dist = Math.abs(cr.top + cr.height * 0.45 - readingLine);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    if (bestIdx !== activeLayer) syncDomActiveLayer(bestIdx);
  }

  function snapThemeImmediate(): void {
    themeBlend = 1;
    bgColor.copy(bgTargetColor);
    fog.color.copy(bgTargetColor);
    for (const m of anodizedMaterials) m.color.setHex(targetPalette.anodizedBase);
    for (const m of finMaterials) m.color.setHex(targetPalette.anodizedFin);
    for (const m of copperMaterials) m.color.setHex(targetPalette.copper);
    for (const m of emeraldMaterials) {
      m.color.setHex(targetPalette.emerald);
      m.emissive.setHex(targetPalette.emerald);
    }
    for (const m of glassMaterials) m.color.setHex(targetPalette.glassColor);
    rodMat.color.setHex(targetPalette.copper);
    gridMat.uniforms.uMajorColor.value.setHex(targetPalette.gridMajor);
    gridMat.uniforms.uMinorColor.value.setHex(targetPalette.gridMinor);
    gridMat.uniforms.uAccentColor.value.setHex(targetPalette.gridAccent);
    gridMat.uniforms.uOpacity.value = targetPalette.gridOpacity;
    (baseShadow.material as MeshBasicMaterial).opacity = targetPalette.shadowOpacity;
    hemiLight.intensity = targetPalette.ambientIntensity;
    keyLight.intensity = targetPalette.keyIntensity;
    rimLight.intensity = targetPalette.rimIntensity;
    fillLight.intensity = targetPalette.fillIntensity;
    scene.environmentIntensity = targetPalette.envIntensity;
    renderer.toneMappingExposure = targetPalette.exposure;
  }

  function applyTheme(nextTheme: SceneTheme, immediate = false): void {
    targetPalette = getThemePalette(nextTheme);
    bgTargetColor.setHex(targetPalette.bg);
    if (immediate || isReducedMotion || !isInViewport || document.hidden) {
      snapThemeImmediate();
      if (isReducedMotion || !isInViewport) renderSingleFrame(0, true);
    } else {
      themeBlend = 0;
    }
  }

  function renderSingleFrame(dt: number, snap = false): void {
    if (isDisposed) return;
    const k = snap || isReducedMotion ? 1 : Math.min(1, dt * 6.5);

    if (themeBlend < 1) {
      themeBlend = Math.min(1, themeBlend + dt * 2.6);
      if (themeBlend >= 1) {
        snapThemeImmediate();
      } else {
        const tk = Math.min(1, dt * 8.5);
        bgColor.lerp(bgTargetColor, tk);
        fog.color.copy(bgColor);
        _color.setHex(targetPalette.anodizedBase);
        for (const m of anodizedMaterials) m.color.lerp(_color, tk);
        _color.setHex(targetPalette.anodizedFin);
        for (const m of finMaterials) m.color.lerp(_color, tk);
        _color.setHex(targetPalette.copper);
        for (const m of copperMaterials) m.color.lerp(_color, tk);
        rodMat.color.lerp(_color, tk);
        _color.setHex(targetPalette.emerald);
        for (const m of emeraldMaterials) {
          m.color.lerp(_color, tk);
          m.emissive.lerp(_color, tk);
        }
        _color.setHex(targetPalette.glassColor);
        for (const m of glassMaterials) m.color.lerp(_color, tk);
        _color.setHex(targetPalette.gridMajor);
        (gridMat.uniforms.uMajorColor.value as Color).lerp(_color, tk);
        _color.setHex(targetPalette.gridMinor);
        (gridMat.uniforms.uMinorColor.value as Color).lerp(_color, tk);
        _color.setHex(targetPalette.gridAccent);
        (gridMat.uniforms.uAccentColor.value as Color).lerp(_color, tk);
        gridMat.uniforms.uOpacity.value += (targetPalette.gridOpacity - gridMat.uniforms.uOpacity.value) * tk;
        const sm = baseShadow.material as MeshBasicMaterial;
        sm.opacity += (targetPalette.shadowOpacity - sm.opacity) * tk;
        hemiLight.intensity += (targetPalette.ambientIntensity - hemiLight.intensity) * tk;
        keyLight.intensity += (targetPalette.keyIntensity - keyLight.intensity) * tk;
        rimLight.intensity += (targetPalette.rimIntensity - rimLight.intensity) * tk;
        fillLight.intensity += (targetPalette.fillIntensity - fillLight.intensity) * tk;
        scene.environmentIntensity += (targetPalette.envIntensity - scene.environmentIntensity) * tk;
        renderer.toneMappingExposure += (targetPalette.exposure - renderer.toneMappingExposure) * tk;
      }
    }

    currentExplode += (targetExplode - currentExplode) * k;
    const baseSpacing = 0.25 + currentExplode * 0.64;
    let lowestY = 0;
    let highestY = 0;

    for (let i = 0; i < plates.length; i++) {
      const p = plates[i];
      const isActive = i === activeLayer;
      const isHovered = i === hoveredLayer;
      const extraGap = i > activeLayer ? 0.22 * currentExplode : i < activeLayer ? -0.1 * currentExplode : 0.08 * currentExplode;
      const targetY = i * baseSpacing + extraGap;
      const targetZ = isActive ? 0.22 * currentExplode : isHovered ? 0.08 : 0;

      p.currentY += (targetY - p.currentY) * k;
      p.currentZ += (targetZ - p.currentZ) * k;
      p.group.position.set(0, p.currentY, p.currentZ);
      if (i === 0) lowestY = p.currentY;
      if (i === plates.length - 1) highestY = p.currentY;

      const opacityFactor = isActive ? 1.0 : isHovered ? 0.56 : 0.28;
      for (const fm of p.fadeMaterials) {
        fm.mat.opacity += (fm.fullOpacity * opacityFactor - fm.mat.opacity) * k;
      }
      const targetRim = isActive ? 0.62 : isHovered ? 0.28 : 0.04;
      p.rimMat.uniforms.uOpacity.value += (targetRim - p.rimMat.uniforms.uOpacity.value) * k;
      (p.rimMat.uniforms.uColor.value as Color).setHex(i === 2 || i === 4 ? targetPalette.emerald : targetPalette.copperBright);
    }

    const rodSpan = Math.max(0.25, highestY - lowestY);
    const rodMidY = (lowestY + highestY) * 0.5;
    for (const rod of guideRods) {
      rod.scale.y = rodSpan;
      rod.position.y = rodMidY;
    }

    const targetYaw = (activeLayer - 2) * 0.12 + pointerYaw * 0.16 + (isReducedMotion ? 0 : Math.sin(elapsed * 0.32) * 0.05);
    stackPivot.rotation.y += (targetYaw - stackPivot.rotation.y) * k;
    const aspectPull = camera.aspect < 1.25 ? 1.22 : 1.04;
    const focusY = plates[activeLayer].currentY * 0.36 + rodMidY * 0.64;
    const targetCamY = (2.55 + focusY * 0.82) * (camera.aspect < 1.25 ? 1.06 : 1.0);
    _v1.set(5.15 * aspectPull, targetCamY, 6.05 * aspectPull);
    _v2.set(0, focusY, 0);
    camPos.lerp(_v1, k);
    camLook.lerp(_v2, k);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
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

  function raycastPlate(clientX: number, clientY: number): number | null {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    _raycaster.setFromCamera(_ndc, camera);
    for (const hit of _raycaster.intersectObjects(plateRoots, true)) {
      const idx = hit.object.userData.layerIndex;
      if (typeof idx === 'number') return idx;
    }
    return null;
  }

  const onPointerMove = (ev: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0) pointerYaw = ((ev.clientX - rect.left) / rect.width - 0.5) * 2;
    const hit = raycastPlate(ev.clientX, ev.clientY);
    if (hit !== hoveredLayer) {
      hoveredLayer = hit;
      canvas.style.cursor = hit !== null ? 'pointer' : 'default';
      if (isReducedMotion) renderSingleFrame(0, true);
    }
  };
  const onPointerLeave = () => {
    pointerYaw = 0;
    hoveredLayer = null;
    canvas.style.cursor = 'default';
  };
  const onCanvasClick = (ev: MouseEvent) => {
    const hit = raycastPlate(ev.clientX, ev.clientY);
    if (hit !== null) setActiveLayer(hit, 1200);
  };
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('click', onCanvasClick);

  const domCleanups: Array<() => void> = [];
  for (const card of chapterCards) {
    const handler = () => setActiveLayer(Number(card.dataset.stackChapter ?? 0), 1200);
    card.addEventListener('click', handler);
    domCleanups.push(() => card.removeEventListener('click', handler));
  }
  for (const pill of layerPills) {
    const handler = () => setActiveLayer(Number(pill.dataset.stackPill ?? 0), 1200);
    pill.addEventListener('click', handler);
    domCleanups.push(() => pill.removeEventListener('click', handler));
  }

  const onScroll = () => updateScrollState();
  window.addEventListener('scroll', onScroll, { passive: true });

  const resizeObserver = new ResizeObserver(() => {
    if (isDisposed) return;
    const width = Math.max(viewport.clientWidth, 260);
    const height = Math.max(viewport.clientHeight, 240);
    renderer.setPixelRatio(getCappedDpr());
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    updateScrollState();
    if (isReducedMotion) renderSingleFrame(0, true);
  });
  resizeObserver.observe(viewport);

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      isInViewport = entries.some((e) => e.isIntersecting);
      if (isInViewport) {
        updateScrollState();
        startLoop();
      } else {
        stopLoop();
      }
    },
    { threshold: 0.02 },
  );
  intersectionObserver.observe(root);

  const onVisibilityChange = () => (document.hidden ? stopLoop() : isInViewport && startLoop());
  document.addEventListener('visibilitychange', onVisibilityChange);

  const onReducedMotionChange = (ev: MediaQueryListEvent) => {
    isReducedMotion = ev.matches;
    if (isReducedMotion) {
      stopLoop();
      targetExplode = 1;
      currentExplode = 1;
      renderSingleFrame(0, true);
    } else {
      updateScrollState();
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
  syncDomActiveLayer(0);
  updateScrollState();
  renderSingleFrame(0, true);
  if (!isReducedMotion && isInViewport) startLoop();

  return () => {
    isDisposed = true;
    stopLoop();
    unobserveTheme();
    window.removeEventListener('scroll', onScroll);
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('click', onCanvasClick);
    for (const off of domCleanups) off();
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
  document.querySelectorAll<HTMLElement>('[data-exploded-stack]').forEach((root) => {
    if (mountedRoots.has(root)) return;
    mountedRoots.set(root, initExplodedStack(root));
  });
}

function unmountAll(): void {
  for (const cleanup of mountedRoots.values()) cleanup();
  mountedRoots.clear();
}

document.addEventListener('astro:page-load', mountAll);
document.addEventListener('astro:before-swap', unmountAll);
if (document.readyState !== 'loading') mountAll();
