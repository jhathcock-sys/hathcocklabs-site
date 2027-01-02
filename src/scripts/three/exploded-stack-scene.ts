import {
  ACESFilmicToneMapping,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  type ShaderMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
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

interface PlateHandle {
  index: number;
  group: Group;
  rimMat: ShaderMaterial;
  fadeMaterials: Array<{ mat: Material; fullOpacity: number }>;
  currentY: number;
  currentZ: number;
}

const PLATE_COUNT = 5;

// Pre-allocated scratch math objects (zero allocations inside rAF!)
const _v1 = new Vector3();
const _v2 = new Vector3();
const _mat4 = new Matrix4();
const _color = new Color();
const _ndc = new Vector2();
const _raycaster = new Raycaster();

function tagLayerIndex(root: Object3D, index: number): void {
  root.traverse((child) => {
    child.userData.layerIndex = index;
  });
}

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
      const cardIdx = Number(card.dataset.stackChapter ?? 0);
      const isActive = cardIdx === activeLayer;
      card.classList.toggle('is-active', isActive);
      card.setAttribute('aria-current', isActive ? 'step' : 'false');
    }

    for (const pill of layerPills) {
      const pillIdx = Number(pill.dataset.stackPill ?? 0);
      const isActive = pillIdx === activeLayer;
      pill.classList.toggle('is-active', isActive);
      pill.setAttribute('aria-selected', isActive ? 'true' : 'false');
    }

    for (const panel of mobilePanels) {
      const panelIdx = Number(panel.dataset.stackMobilePanel ?? 0);
      panel.hidden = panelIdx !== activeLayer;
    }

    const activeCard = chapterCards[activeLayer];
    if (hudIndexEl) hudIndexEl.textContent = `0${activeLayer + 1} / 05`;
    if (hudLabelEl && activeCard?.dataset.stackShortLabel) {
      hudLabelEl.textContent = activeCard.dataset.stackShortLabel;
    }
  }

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
    syncDomActiveLayer(0);
    return () => {};
  }

  let currentTheme: SceneTheme = getDocumentTheme();
  let targetPalette = getThemePalette(currentTheme);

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

  const camera = new PerspectiveCamera(
    33,
    Math.max(viewport.clientWidth, 280) / Math.max(viewport.clientHeight, 260),
    0.1,
    50,
  );
  const camPos = new Vector3(5.2, 4.35, 6.2);
  const camLook = new Vector3(0, 1.55, 0);
  camera.position.copy(camPos);
  camera.lookAt(camLook);

  // Studio 3-point lighting
  const hemiLight = new HemisphereLight(0xf8f4ec, 0x191d24, targetPalette.ambientIntensity);
  scene.add(hemiLight);

  const keyLight = new DirectionalLight(0xfff5e8, targetPalette.keyIntensity);
  keyLight.position.set(6, 9, 6);
  scene.add(keyLight);

  const rimLight = new DirectionalLight(0xf4a86c, targetPalette.rimIntensity);
  rimLight.position.set(-6.5, 5.5, -5.0);
  scene.add(rimLight);

  const fillLight = new DirectionalLight(0x88b4d8, targetPalette.fillIntensity);
  fillLight.position.set(-4.0, 3.5, 5.5);
  scene.add(fillLight);

  // Subtle architectural grid floor under the exploded stack
  const gridMat = createArchitecturalGridMaterial(targetPalette);
  const floorGrid = new Mesh(new PlaneGeometry(18, 18), gridMat);
  floorGrid.rotation.x = -Math.PI / 2;
  floorGrid.position.y = -0.35;
  scene.add(floorGrid);

  const shadowTex = createContactShadowTexture();
  const baseShadow = new Mesh(
    new PlaneGeometry(5.2, 4.2),
    new MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: targetPalette.shadowOpacity,
      depthWrite: false,
    }),
  );
  baseShadow.rotation.x = -Math.PI / 2;
  baseShadow.position.y = -0.344;
  scene.add(baseShadow);

  // Master stack pivot (gentle showcase yaw rotation)
  const stackPivot = new Group();
  scene.add(stackPivot);

  // 4 whisper-thin corner vertical datum guide rods connecting Layer 01 -> 05
  const rodMat = new MeshStandardMaterial({
    color: targetPalette.copper,
    metalness: 0.85,
    roughness: 0.28,
    transparent: true,
    opacity: 0.36,
  });
  const rodGeo = new CylinderGeometry(0.012, 0.012, 1.0, 8);
  const guideRods: Mesh[] = [];
  const rodCorners: [number, number][] = [
    [-1.56, -1.04],
    [1.56, -1.04],
    [-1.56, 1.04],
    [1.56, 1.04],
  ];
  for (const [rx, rz] of rodCorners) {
    const rod = new Mesh(rodGeo, rodMat);
    rod.position.set(rx, 1.4, rz);
    stackPivot.add(rod);
    guideRods.push(rod);
  }

  // Helper to create per-plate theme-synced materials so each plate can independently fade opacity!
  const anodizedMaterials: MeshStandardMaterial[] = [];
  const finMaterials: MeshStandardMaterial[] = [];
  const copperMaterials: MeshStandardMaterial[] = [];
  const emeraldMaterials: MeshStandardMaterial[] = [];
  const glassMaterials: MeshPhysicalMaterial[] = [];

  function makeAnodizedMat(fadeList: PlateHandle['fadeMaterials']): MeshStandardMaterial {
    const mat = new MeshStandardMaterial({
      color: targetPalette.anodizedBase,
      metalness: 0.78,
      roughness: 0.34,
      transparent: true,
      opacity: 1,
    });
    anodizedMaterials.push(mat);
    fadeList.push({ mat, fullOpacity: 1 });
    return mat;
  }

  function makeFinMat(fadeList: PlateHandle['fadeMaterials']): MeshStandardMaterial {
    const mat = new MeshStandardMaterial({
      color: targetPalette.anodizedFin,
      metalness: 0.86,
      roughness: 0.24,
      transparent: true,
      opacity: 1,
    });
    finMaterials.push(mat);
    fadeList.push({ mat, fullOpacity: 1 });
    return mat;
  }

  function makeCopperMat(fadeList: PlateHandle['fadeMaterials']): MeshStandardMaterial {
    const mat = new MeshStandardMaterial({
      color: targetPalette.copper,
      metalness: 0.9,
      roughness: 0.22,
      transparent: true,
      opacity: 1,
    });
    copperMaterials.push(mat);
    fadeList.push({ mat, fullOpacity: 1 });
    return mat;
  }

  function makeEmeraldMat(fadeList: PlateHandle['fadeMaterials']): MeshStandardMaterial {
    const mat = new MeshStandardMaterial({
      color: targetPalette.emerald,
      emissive: new Color(targetPalette.emerald),
      emissiveIntensity: 1.3,
      metalness: 0.15,
      roughness: 0.2,
      transparent: true,
      opacity: 1,
    });
    emeraldMaterials.push(mat);
    fadeList.push({ mat, fullOpacity: 1 });
    return mat;
  }

  function makeEtchedTopMat(
    fadeList: PlateHandle['fadeMaterials'],
    opts: Parameters<typeof createEtchedPlateTexture>[0],
    fullOpacity = 0.96,
  ): MeshStandardMaterial {
    const tex = createEtchedPlateTexture(opts);
    const mat = new MeshStandardMaterial({
      map: tex,
      metalness: 0.58,
      roughness: 0.36,
      transparent: true,
      opacity: fullOpacity,
    });
    fadeList.push({ mat, fullOpacity });
    return mat;
  }

  const plates: PlateHandle[] = [];
  const plateRoots: Object3D[] = [];

  // =========================================================================
  // PLATE 01: SOVEREIGN SILICON & PHYSICAL EDGE (Index 0, Bottom Base)
  // =========================================================================
  {
    const group = new Group();
    const fadeMaterials: PlateHandle['fadeMaterials'] = [];
    const baseMat = makeAnodizedMat(fadeMaterials);
    const finMat = makeFinMat(fadeMaterials);
    const copMat = makeCopperMat(fadeMaterials);
    const emMat = makeEmeraldMat(fadeMaterials);
    const topMat = makeEtchedTopMat(fadeMaterials, {
      code: '01',
      label: 'SOVEREIGN SILICON',
      sublabel: '400 GB/S · 61.6 TOK/S · 0 WAN PORTS',
      accent: 'copper',
      variant: 'silicon',
    });

    const slab = new Mesh(createChamferedSlabGeometry(3.36, 0.24, 2.32, 0.12, 0.03), baseMat);
    group.add(slab);

    const inlay = new Mesh(new PlaneGeometry(3.04, 2.02), topMat);
    inlay.rotation.x = -Math.PI / 2;
    inlay.position.y = 0.123;
    group.add(inlay);

    // Side heatsink fins along back and front flanks
    const finGeo = new BoxGeometry(0.055, 0.14, 0.28);
    const fins = new InstancedMesh(finGeo, finMat, 16);
    for (let i = 0; i < 16; i++) {
      const fx = -1.25 + (i / 15) * 2.5;
      _mat4.makeTranslation(fx, 0.175, -0.82);
      fins.setMatrixAt(i, _mat4);
    }
    fins.instanceMatrix.needsUpdate = true;
    group.add(fins);

    // Copper heatpipe rails + corner mounting standoffs
    const pipeGeo = new BoxGeometry(2.74, 0.036, 0.065);
    const pipe = new Mesh(pipeGeo, copMat);
    pipe.position.set(0, 0.135, 0.78);
    group.add(pipe);

    const statusBar = new Mesh(new BoxGeometry(0.72, 0.032, 0.03), emMat);
    statusBar.position.set(-0.95, 0.0, 1.165);
    group.add(statusBar);

    const rimMat = createFresnelRimMaterial(targetPalette.copperBright, 0.45);
    const rim = new Mesh(createChamferedSlabGeometry(3.44, 0.3, 2.4, 0.13, 0.032), rimMat);
    group.add(rim);

    tagLayerIndex(group, 0);
    stackPivot.add(group);
    plateRoots.push(group);
    plates.push({ index: 0, group, rimMat, fadeMaterials, currentY: 0, currentZ: 0 });
  }

  // =========================================================================
  // PLATE 02: DETERMINISTIC ROUTING & SCHEMA GUARDRAILS (Index 1)
  // =========================================================================
  {
    const group = new Group();
    const fadeMaterials: PlateHandle['fadeMaterials'] = [];
    const baseMat = makeAnodizedMat(fadeMaterials);
    const finMat = makeFinMat(fadeMaterials);
    const copMat = makeCopperMat(fadeMaterials);
    const topMat = makeEtchedTopMat(fadeMaterials, {
      code: '02',
      label: 'SCHEMA GUARDRAILS',
      sublabel: '4 KIB CLAMP · STRICT JSON · FTS5',
      accent: 'copper',
      variant: 'routing',
    });

    const slab = new Mesh(createChamferedSlabGeometry(3.26, 0.14, 2.24, 0.11, 0.022), baseMat);
    group.add(slab);

    const inlay = new Mesh(new PlaneGeometry(2.96, 1.94), topMat);
    inlay.rotation.x = -Math.PI / 2;
    inlay.position.y = 0.073;
    group.add(inlay);

    // Raised copper routing busbars
    const busMain = new Mesh(new BoxGeometry(2.45, 0.032, 0.08), copMat);
    busMain.position.set(0, 0.09, 0);
    const busCross = new Mesh(new BoxGeometry(0.08, 0.032, 1.46), copMat);
    busCross.position.set(0, 0.09, 0);
    group.add(busMain, busCross);

    // 4 machined deterministic schema filter dies
    const dieGeo = createChamferedSlabGeometry(0.46, 0.08, 0.42, 0.04, 0.012);
    const dies = new InstancedMesh(dieGeo, finMat, 4);
    [
      [-0.76, -0.46],
      [0.76, -0.46],
      [-0.76, 0.46],
      [0.76, 0.46],
    ].forEach(([dx, dz], idx) => {
      _mat4.makeTranslation(dx, 0.11, dz);
      dies.setMatrixAt(idx, _mat4);
    });
    dies.instanceMatrix.needsUpdate = true;
    group.add(dies);

    const rimMat = createFresnelRimMaterial(targetPalette.copperBright, 0.1);
    const rim = new Mesh(createChamferedSlabGeometry(3.34, 0.2, 2.32, 0.12, 0.024), rimMat);
    group.add(rim);

    tagLayerIndex(group, 1);
    stackPivot.add(group);
    plateRoots.push(group);
    plates.push({ index: 1, group, rimMat, fadeMaterials, currentY: 0.7, currentZ: 0 });
  }

  // =========================================================================
  // PLATE 03: 3-ZONE AIR-GAP & HUMAN-IN-THE-LOOP GATE (Index 2)
  // =========================================================================
  {
    const group = new Group();
    const fadeMaterials: PlateHandle['fadeMaterials'] = [];
    const baseMat = makeAnodizedMat(fadeMaterials);
    const copMat = makeCopperMat(fadeMaterials);
    const emMat = makeEmeraldMat(fadeMaterials);
    const topMat = makeEtchedTopMat(fadeMaterials, {
      code: '03',
      label: '3-ZONE AIR-GAP',
      sublabel: 'PBKDF2 100K · HUMAN APPROVAL GATE',
      accent: 'emerald',
      variant: 'airgap',
    });

    // Split dual security decks separated by a real physical cryptographic isolation gap
    const leftDeck = new Mesh(createChamferedSlabGeometry(1.32, 0.15, 2.22, 0.09, 0.022), baseMat);
    leftDeck.position.x = -0.96;
    const rightDeck = new Mesh(createChamferedSlabGeometry(1.32, 0.15, 2.22, 0.09, 0.022), baseMat);
    rightDeck.position.x = 0.96;
    group.add(leftDeck, rightDeck);

    // Separate left/right etched inlays so the physical center air-gap trench stays visibly open
    const leftInlay = new Mesh(new PlaneGeometry(1.12, 1.92), topMat);
    leftInlay.rotation.x = -Math.PI / 2;
    leftInlay.position.set(-0.96, 0.078, 0);
    const rightInlay = new Mesh(new PlaneGeometry(1.12, 1.92), topMat);
    rightInlay.rotation.x = -Math.PI / 2;
    rightInlay.position.set(0.96, 0.078, 0);
    group.add(leftInlay, rightInlay);

    // Copper EMI isolation barrier rails bordering the air-gap channel
    const railGeo = new BoxGeometry(0.06, 0.22, 2.02);
    const railL = new Mesh(railGeo, copMat);
    railL.position.set(-0.27, 0.08, 0);
    const railR = new Mesh(railGeo, copMat);
    railR.position.set(0.27, 0.08, 0);
    group.add(railL, railR);

    // Central emerald verified cryptographic approval seal bridging the gap
    const sealCore = new Mesh(createChamferedSlabGeometry(0.36, 0.16, 0.72, 0.05, 0.015), emMat);
    sealCore.position.set(0, 0.06, 0);
    group.add(sealCore);

    const rimMat = createFresnelRimMaterial(targetPalette.emerald, 0.1);
    const rim = new Mesh(createChamferedSlabGeometry(3.32, 0.22, 2.3, 0.11, 0.025), rimMat);
    group.add(rim);

    tagLayerIndex(group, 2);
    stackPivot.add(group);
    plateRoots.push(group);
    plates.push({ index: 2, group, rimMat, fadeMaterials, currentY: 1.4, currentZ: 0 });
  }

  // =========================================================================
  // PLATE 04: EDGE-NATIVE & LOCAL-FIRST DELIVERY (Index 3)
  // =========================================================================
  {
    const group = new Group();
    const fadeMaterials: PlateHandle['fadeMaterials'] = [];
    const baseMat = makeAnodizedMat(fadeMaterials);
    const finMat = makeFinMat(fadeMaterials);
    const copMat = makeCopperMat(fadeMaterials);
    const emMat = makeEmeraldMat(fadeMaterials);
    const topMat = makeEtchedTopMat(fadeMaterials, {
      code: '04',
      label: 'EDGE & LOCAL-FIRST',
      sublabel: '6 MS STARTUP · 0.24 MS D1 · CAPACITOR 8',
      accent: 'copper',
      variant: 'edge',
    });

    const slab = new Mesh(createChamferedSlabGeometry(3.22, 0.11, 2.18, 0.1, 0.018), baseMat);
    group.add(slab);

    const inlay = new Mesh(new PlaneGeometry(2.92, 1.88), topMat);
    inlay.rotation.x = -Math.PI / 2;
    inlay.position.y = 0.058;
    group.add(inlay);

    // 9 vertical V8 isolate micro-blades across the edge plane
    const bladeGeo = createChamferedSlabGeometry(0.08, 0.26, 0.92, 0.02, 0.008);
    const blades = new InstancedMesh(bladeGeo, finMat, 9);
    const ledGeo = new BoxGeometry(0.03, 0.04, 0.04);
    const leds = new InstancedMesh(ledGeo, emMat, 9);
    for (let i = 0; i < 9; i++) {
      const bx = -1.12 + (i / 8) * 2.24;
      _mat4.makeTranslation(bx, 0.18, -0.08);
      blades.setMatrixAt(i, _mat4);
      _mat4.makeTranslation(bx, 0.25, 0.39);
      leds.setMatrixAt(i, _mat4);
    }
    blades.instanceMatrix.needsUpdate = true;
    leds.instanceMatrix.needsUpdate = true;
    group.add(blades, leds);

    // Copper edge interconnect rail
    const rail = new Mesh(new BoxGeometry(2.54, 0.03, 0.06), copMat);
    rail.position.set(0, 0.08, 0.68);
    group.add(rail);

    const rimMat = createFresnelRimMaterial(targetPalette.copperBright, 0.1);
    const rim = new Mesh(createChamferedSlabGeometry(3.3, 0.18, 2.26, 0.11, 0.02), rimMat);
    group.add(rim);

    tagLayerIndex(group, 3);
    stackPivot.add(group);
    plateRoots.push(group);
    plates.push({ index: 3, group, rimMat, fadeMaterials, currentY: 2.1, currentZ: 0 });
  }

  // =========================================================================
  // PLATE 05: AUTOMATED VERIFICATION & ZERO-LEAK CI (Index 4, Top Reticle)
  // =========================================================================
  {
    const group = new Group();
    const fadeMaterials: PlateHandle['fadeMaterials'] = [];
    const copMat = makeCopperMat(fadeMaterials);
    const emMat = makeEmeraldMat(fadeMaterials);

    const plateGlassMat = new MeshPhysicalMaterial({
      color: targetPalette.glassColor,
      roughness: 0.08,
      metalness: 0.06,
      transparent: true,
      opacity: 0.44,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    glassMaterials.push(plateGlassMat);
    fadeMaterials.push({ mat: plateGlassMat, fullOpacity: 0.48 });

    const reticleMat = makeEtchedTopMat(
      fadeMaterials,
      {
        code: '05',
        label: 'VERIFICATION & CI',
        sublabel: '437 TESTS · STRICT CSP · ZERO LEAKS',
        accent: 'emerald',
        variant: 'reticle',
      },
      0.82,
    );

    const slab = new Mesh(createChamferedSlabGeometry(3.2, 0.075, 2.16, 0.1, 0.015), plateGlassMat);
    group.add(slab);

    const reticlePlane = new Mesh(new PlaneGeometry(2.94, 1.9), reticleMat);
    reticlePlane.rotation.x = -Math.PI / 2;
    reticlePlane.position.y = 0.04;
    group.add(reticlePlane);

    // 4 machined copper optical calibration corner brackets
    const bracketGeo = new BoxGeometry(0.32, 0.055, 0.065);
    const bracketGeoZ = new BoxGeometry(0.065, 0.055, 0.32);
    const bracketCoords: [number, number, number, number][] = [
      [-1.44, -0.94, 1, 1],
      [1.44, -0.94, -1, 1],
      [-1.44, 0.94, 1, -1],
      [1.44, 0.94, -1, -1],
    ];
    for (const [bx, bz, dx, dz] of bracketCoords) {
      const hx = new Mesh(bracketGeo, copMat);
      hx.position.set(bx + dx * 0.12, 0.045, bz);
      const hz = new Mesh(bracketGeoZ, copMat);
      hz.position.set(bx, 0.045, bz + dz * 0.12);
      group.add(hx, hz);
    }

    // Center emerald verification pass ring
    const passRing = new Mesh(new TorusGeometry(0.38, 0.016, 10, 40), emMat);
    passRing.rotation.x = Math.PI / 2;
    passRing.position.y = 0.046;
    group.add(passRing);

    const rimMat = createFresnelRimMaterial(targetPalette.emerald, 0.1);
    const rim = new Mesh(createChamferedSlabGeometry(3.26, 0.14, 2.22, 0.11, 0.018), rimMat);
    group.add(rim);

    tagLayerIndex(group, 4);
    stackPivot.add(group);
    plateRoots.push(group);
    plates.push({ index: 4, group, rimMat, fadeMaterials, currentY: 2.8, currentZ: 0 });
  }

  // =========================================================================
  // SCROLL CHOREOGRAPHY + INTERACTION + LIFECYCLE
  // =========================================================================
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
    if (lockScrollMs > 0) {
      manualLockUntil = performance.now() + lockScrollMs;
    }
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
    // Smoothly explode as section enters viewport
    const enterProgress = Math.max(0, Math.min(1, (vh * 0.9 - rect.top) / (vh * 0.52)));
    targetExplode = 0.22 + enterProgress * 0.78;

    if (performance.now() < manualLockUntil) return;

    // Pick chapter closest to upper-middle reading line (38% of viewport height)
    const readingLine = vh * 0.38;
    let bestIdx = activeLayer;
    let bestDist = Infinity;
    for (let i = 0; i < chapterCards.length; i++) {
      const cr = chapterCards[i].getBoundingClientRect();
      const center = cr.top + cr.height * 0.45;
      const dist = Math.abs(center - readingLine);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    if (bestIdx !== activeLayer) {
      syncDomActiveLayer(bestIdx);
    }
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
    currentTheme = nextTheme;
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

    // Theme blend with exact final snap (zero residual grey tint on Light <-> Dark toggle)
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

    // Position each plate along Y with subtle active sled pull-out + breathing gap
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

      // Active plate stays crisp 100%, inactive plates dim cleanly to 0.28 for architectural legibility
      const opacityFactor = isActive ? 1.0 : isHovered ? 0.56 : 0.28;
      for (const fm of p.fadeMaterials) {
        const targetOp = fm.fullOpacity * opacityFactor;
        fm.mat.opacity += (targetOp - fm.mat.opacity) * k;
      }

      const targetRim = isActive ? 0.62 : isHovered ? 0.28 : 0.04;
      p.rimMat.uniforms.uOpacity.value += (targetRim - p.rimMat.uniforms.uOpacity.value) * k;
      (p.rimMat.uniforms.uColor.value as Color).setHex(
        i === 2 || i === 4 ? targetPalette.emerald : targetPalette.copperBright,
      );
    }

    // Scale vertical corner guide rods to span exact stack height
    const rodSpan = Math.max(0.25, highestY - lowestY);
    const rodMidY = (lowestY + highestY) * 0.5;
    for (const rod of guideRods) {
      rod.scale.y = rodSpan;
      rod.position.y = rodMidY;
    }

    // Subtle camera rotation and Y-tracking toward active layer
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

  // Raycasting on 3D plates
  function raycastPlate(clientX: number, clientY: number): number | null {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    _raycaster.setFromCamera(_ndc, camera);
    const hits = _raycaster.intersectObjects(plateRoots, true);
    for (const hit of hits) {
      const idx = hit.object.userData.layerIndex;
      if (typeof idx === 'number') return idx;
    }
    return null;
  }

  const onPointerMove = (ev: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0) {
      pointerYaw = ((ev.clientX - rect.left) / rect.width - 0.5) * 2;
    }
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
    if (hit !== null) {
      setActiveLayer(hit, 1200);
    }
  };

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('click', onCanvasClick);

  // DOM chapter click + pill click listeners
  const domCleanups: Array<() => void> = [];
  for (const card of chapterCards) {
    const handler = () => {
      const idx = Number(card.dataset.stackChapter ?? 0);
      setActiveLayer(idx, 1200);
    };
    card.addEventListener('click', handler);
    domCleanups.push(() => card.removeEventListener('click', handler));
  }

  for (const pill of layerPills) {
    const handler = () => {
      const idx = Number(pill.dataset.stackPill ?? 0);
      setActiveLayer(idx, 1200);
    };
    pill.addEventListener('click', handler);
    domCleanups.push(() => pill.removeEventListener('click', handler));
  }

  // Passive scroll listener (only computes target progress & active index — zero scroll-jacking!)
  const onScroll = () => updateScrollState();
  window.addEventListener('scroll', onScroll, { passive: true });

  // ResizeObserver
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

  // IntersectionObserver (pause offscreen)
  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries.some((e) => e.isIntersecting);
      isInViewport = visible;
      if (visible) {
        updateScrollState();
        startLoop();
      } else {
        stopLoop();
      }
    },
    { threshold: 0.02 },
  );
  intersectionObserver.observe(root);

  const onVisibilityChange = () => {
    if (document.hidden) {
      stopLoop();
    } else if (isInViewport) {
      startLoop();
    }
  };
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

  // Initial sync & first frame
  root.dataset.webglState = 'live';
  syncDomActiveLayer(0);
  updateScrollState();
  renderSingleFrame(0, true);
  if (!isReducedMotion && isInViewport) {
    startLoop();
  }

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
  const roots = document.querySelectorAll<HTMLElement>('[data-exploded-stack]');
  roots.forEach((root) => {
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
if (document.readyState !== 'loading') {
  mountAll();
}
