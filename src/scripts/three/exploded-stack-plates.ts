import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  type Scene,
  type ShaderMaterial,
  TorusGeometry,
} from 'three';
import {
  createArchitecturalGridMaterial,
  createChamferedSlabGeometry,
  createContactShadowTexture,
  createEtchedPlateTexture,
  createFresnelRimMaterial,
  type ThemePalette,
} from './materials';

export interface PlateHandle {
  index: number;
  group: Group;
  rimMat: ShaderMaterial;
  fadeMaterials: Array<{ mat: Material; fullOpacity: number }>;
  currentY: number;
  currentZ: number;
}

export const PLATE_COUNT = 5;

const _mat4 = new Matrix4();

function tagLayerIndex(root: Object3D, index: number): void {
  root.traverse((child) => {
    child.userData.layerIndex = index;
  });
}

export interface BuiltExplodedStack {
  stackPivot: Group;
  gridMat: ShaderMaterial;
  baseShadow: Mesh;
  rodMat: MeshStandardMaterial;
  guideRods: Mesh[];
  plates: PlateHandle[];
  plateRoots: Object3D[];
  anodizedMaterials: MeshStandardMaterial[];
  finMaterials: MeshStandardMaterial[];
  copperMaterials: MeshStandardMaterial[];
  emeraldMaterials: MeshStandardMaterial[];
  glassMaterials: MeshPhysicalMaterial[];
}

export function buildExplodedStackPlates(scene: Scene, palette: ThemePalette): BuiltExplodedStack {
  const gridMat = createArchitecturalGridMaterial(palette);
  const floorGrid = new Mesh(new PlaneGeometry(18, 18), gridMat);
  floorGrid.rotation.x = -Math.PI / 2;
  floorGrid.position.y = -0.35;
  scene.add(floorGrid);

  const shadowTex = createContactShadowTexture();
  const baseShadow = new Mesh(
    new PlaneGeometry(5.2, 4.2),
    new MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: palette.shadowOpacity, depthWrite: false }),
  );
  baseShadow.rotation.x = -Math.PI / 2;
  baseShadow.position.y = -0.344;
  scene.add(baseShadow);

  const stackPivot = new Group();
  scene.add(stackPivot);

  const rodMat = new MeshStandardMaterial({
    color: palette.copper,
    metalness: 0.85,
    roughness: 0.28,
    transparent: true,
    opacity: 0.36,
  });
  const rodGeo = new CylinderGeometry(0.012, 0.012, 1.0, 8);
  const guideRods: Mesh[] = [];
  for (const [rx, rz] of [[-1.56, -1.04], [1.56, -1.04], [-1.56, 1.04], [1.56, 1.04]] as const) {
    const rod = new Mesh(rodGeo, rodMat);
    rod.position.set(rx, 1.4, rz);
    stackPivot.add(rod);
    guideRods.push(rod);
  }

  const anodizedMaterials: MeshStandardMaterial[] = [];
  const finMaterials: MeshStandardMaterial[] = [];
  const copperMaterials: MeshStandardMaterial[] = [];
  const emeraldMaterials: MeshStandardMaterial[] = [];
  const glassMaterials: MeshPhysicalMaterial[] = [];

  const makeMat = (
    bucket: MeshStandardMaterial[],
    fadeList: PlateHandle['fadeMaterials'],
    color: number,
    metalness: number,
    roughness: number,
    emissive = false,
  ): MeshStandardMaterial => {
    const mat = new MeshStandardMaterial({
      color,
      metalness,
      roughness,
      transparent: true,
      opacity: 1,
      ...(emissive ? { emissive: new Color(color), emissiveIntensity: 1.3 } : {}),
    });
    bucket.push(mat);
    fadeList.push({ mat, fullOpacity: 1 });
    return mat;
  };

  const makeEtchedTopMat = (
    fadeList: PlateHandle['fadeMaterials'],
    opts: Parameters<typeof createEtchedPlateTexture>[0],
    fullOpacity = 0.96,
  ): MeshStandardMaterial => {
    const mat = new MeshStandardMaterial({
      map: createEtchedPlateTexture(opts),
      metalness: 0.58,
      roughness: 0.36,
      transparent: true,
      opacity: fullOpacity,
    });
    fadeList.push({ mat, fullOpacity });
    return mat;
  };

  const plates: PlateHandle[] = [];
  const plateRoots: Object3D[] = [];
  const registerPlate = (index: number, group: Group, rimMat: ShaderMaterial, fadeMaterials: PlateHandle['fadeMaterials'], currentY: number): void => {
    tagLayerIndex(group, index);
    stackPivot.add(group);
    plateRoots.push(group);
    plates.push({ index, group, rimMat, fadeMaterials, currentY, currentZ: 0 });
  };

  // PLATE 01: SOVEREIGN SILICON & PHYSICAL EDGE
  {
    const group = new Group();
    const fade: PlateHandle['fadeMaterials'] = [];
    const baseMat = makeMat(anodizedMaterials, fade, palette.anodizedBase, 0.78, 0.34);
    const finMat = makeMat(finMaterials, fade, palette.anodizedFin, 0.86, 0.24);
    const copMat = makeMat(copperMaterials, fade, palette.copper, 0.9, 0.22);
    const emMat = makeMat(emeraldMaterials, fade, palette.emerald, 0.15, 0.2, true);
    const topMat = makeEtchedTopMat(fade, { code: '01', label: 'SOVEREIGN SILICON', sublabel: '400 GB/S · 61.6 TOK/S · 0 WAN PORTS', accent: 'copper', variant: 'silicon' });

    const slab = new Mesh(createChamferedSlabGeometry(3.36, 0.24, 2.32, 0.12, 0.03), baseMat);
    const inlay = new Mesh(new PlaneGeometry(3.04, 2.02), topMat);
    inlay.rotation.x = -Math.PI / 2;
    inlay.position.y = 0.123;
    const fins = new InstancedMesh(new BoxGeometry(0.055, 0.14, 0.28), finMat, 16);
    for (let i = 0; i < 16; i++) {
      _mat4.makeTranslation(-1.25 + (i / 15) * 2.5, 0.175, -0.82);
      fins.setMatrixAt(i, _mat4);
    }
    fins.instanceMatrix.needsUpdate = true;
    const pipe = new Mesh(new BoxGeometry(2.74, 0.036, 0.065), copMat);
    pipe.position.set(0, 0.135, 0.78);
    const statusBar = new Mesh(new BoxGeometry(0.72, 0.032, 0.03), emMat);
    statusBar.position.set(-0.95, 0.0, 1.165);
    const rimMat = createFresnelRimMaterial(palette.copperBright, 0.45);
    const rim = new Mesh(createChamferedSlabGeometry(3.44, 0.3, 2.4, 0.13, 0.032), rimMat);
    group.add(slab, inlay, fins, pipe, statusBar, rim);
    registerPlate(0, group, rimMat, fade, 0);
  }

  // PLATE 02: DETERMINISTIC ROUTING & SCHEMA GUARDRAILS
  {
    const group = new Group();
    const fade: PlateHandle['fadeMaterials'] = [];
    const baseMat = makeMat(anodizedMaterials, fade, palette.anodizedBase, 0.78, 0.34);
    const finMat = makeMat(finMaterials, fade, palette.anodizedFin, 0.86, 0.24);
    const copMat = makeMat(copperMaterials, fade, palette.copper, 0.9, 0.22);
    const topMat = makeEtchedTopMat(fade, { code: '02', label: 'SCHEMA GUARDRAILS', sublabel: '4 KIB CLAMP · STRICT JSON · FTS5', accent: 'copper', variant: 'routing' });

    const slab = new Mesh(createChamferedSlabGeometry(3.26, 0.14, 2.24, 0.11, 0.022), baseMat);
    const inlay = new Mesh(new PlaneGeometry(2.96, 1.94), topMat);
    inlay.rotation.x = -Math.PI / 2;
    inlay.position.y = 0.073;
    const busMain = new Mesh(new BoxGeometry(2.45, 0.032, 0.08), copMat);
    busMain.position.set(0, 0.09, 0);
    const busCross = new Mesh(new BoxGeometry(0.08, 0.032, 1.46), copMat);
    busCross.position.set(0, 0.09, 0);
    const dies = new InstancedMesh(createChamferedSlabGeometry(0.46, 0.08, 0.42, 0.04, 0.012), finMat, 4);
    [[-0.76, -0.46], [0.76, -0.46], [-0.76, 0.46], [0.76, 0.46]].forEach(([dx, dz], idx) => {
      _mat4.makeTranslation(dx, 0.11, dz);
      dies.setMatrixAt(idx, _mat4);
    });
    dies.instanceMatrix.needsUpdate = true;
    const rimMat = createFresnelRimMaterial(palette.copperBright, 0.1);
    const rim = new Mesh(createChamferedSlabGeometry(3.34, 0.2, 2.32, 0.12, 0.024), rimMat);
    group.add(slab, inlay, busMain, busCross, dies, rim);
    registerPlate(1, group, rimMat, fade, 0.7);
  }

  // PLATE 03: 3-ZONE AIR-GAP & HUMAN-IN-THE-LOOP GATE
  {
    const group = new Group();
    const fade: PlateHandle['fadeMaterials'] = [];
    const baseMat = makeMat(anodizedMaterials, fade, palette.anodizedBase, 0.78, 0.34);
    const copMat = makeMat(copperMaterials, fade, palette.copper, 0.9, 0.22);
    const emMat = makeMat(emeraldMaterials, fade, palette.emerald, 0.15, 0.2, true);
    const topMat = makeEtchedTopMat(fade, { code: '03', label: '3-ZONE AIR-GAP', sublabel: 'PBKDF2 100K · HUMAN APPROVAL GATE', accent: 'emerald', variant: 'airgap' });

    const leftDeck = new Mesh(createChamferedSlabGeometry(1.32, 0.15, 2.22, 0.09, 0.022), baseMat);
    leftDeck.position.x = -0.96;
    const rightDeck = new Mesh(createChamferedSlabGeometry(1.32, 0.15, 2.22, 0.09, 0.022), baseMat);
    rightDeck.position.x = 0.96;
    const leftInlay = new Mesh(new PlaneGeometry(1.12, 1.92), topMat);
    leftInlay.rotation.x = -Math.PI / 2;
    leftInlay.position.set(-0.96, 0.078, 0);
    const rightInlay = new Mesh(new PlaneGeometry(1.12, 1.92), topMat);
    rightInlay.rotation.x = -Math.PI / 2;
    rightInlay.position.set(0.96, 0.078, 0);
    const railGeo = new BoxGeometry(0.06, 0.22, 2.02);
    const railL = new Mesh(railGeo, copMat);
    railL.position.set(-0.27, 0.08, 0);
    const railR = new Mesh(railGeo, copMat);
    railR.position.set(0.27, 0.08, 0);
    const sealCore = new Mesh(createChamferedSlabGeometry(0.36, 0.16, 0.72, 0.05, 0.015), emMat);
    sealCore.position.set(0, 0.06, 0);
    const rimMat = createFresnelRimMaterial(palette.emerald, 0.1);
    const rim = new Mesh(createChamferedSlabGeometry(3.32, 0.22, 2.3, 0.11, 0.025), rimMat);
    group.add(leftDeck, rightDeck, leftInlay, rightInlay, railL, railR, sealCore, rim);
    registerPlate(2, group, rimMat, fade, 1.4);
  }

  // PLATE 04: EDGE-NATIVE & LOCAL-FIRST DELIVERY
  {
    const group = new Group();
    const fade: PlateHandle['fadeMaterials'] = [];
    const baseMat = makeMat(anodizedMaterials, fade, palette.anodizedBase, 0.78, 0.34);
    const finMat = makeMat(finMaterials, fade, palette.anodizedFin, 0.86, 0.24);
    const copMat = makeMat(copperMaterials, fade, palette.copper, 0.9, 0.22);
    const emMat = makeMat(emeraldMaterials, fade, palette.emerald, 0.15, 0.2, true);
    const topMat = makeEtchedTopMat(fade, { code: '04', label: 'EDGE & LOCAL-FIRST', sublabel: '6 MS STARTUP · 0.24 MS D1 · CAPACITOR 8', accent: 'copper', variant: 'edge' });

    const slab = new Mesh(createChamferedSlabGeometry(3.22, 0.11, 2.18, 0.1, 0.018), baseMat);
    const inlay = new Mesh(new PlaneGeometry(2.92, 1.88), topMat);
    inlay.rotation.x = -Math.PI / 2;
    inlay.position.y = 0.058;
    const blades = new InstancedMesh(createChamferedSlabGeometry(0.08, 0.26, 0.92, 0.02, 0.008), finMat, 9);
    const leds = new InstancedMesh(new BoxGeometry(0.03, 0.04, 0.04), emMat, 9);
    for (let i = 0; i < 9; i++) {
      const bx = -1.12 + (i / 8) * 2.24;
      _mat4.makeTranslation(bx, 0.18, -0.08);
      blades.setMatrixAt(i, _mat4);
      _mat4.makeTranslation(bx, 0.25, 0.39);
      leds.setMatrixAt(i, _mat4);
    }
    blades.instanceMatrix.needsUpdate = true;
    leds.instanceMatrix.needsUpdate = true;
    const rail = new Mesh(new BoxGeometry(2.54, 0.03, 0.06), copMat);
    rail.position.set(0, 0.08, 0.68);
    const rimMat = createFresnelRimMaterial(palette.copperBright, 0.1);
    const rim = new Mesh(createChamferedSlabGeometry(3.3, 0.18, 2.26, 0.11, 0.02), rimMat);
    group.add(slab, inlay, blades, leds, rail, rim);
    registerPlate(3, group, rimMat, fade, 2.1);
  }

  // PLATE 05: AUTOMATED VERIFICATION & ZERO-LEAK CI
  {
    const group = new Group();
    const fade: PlateHandle['fadeMaterials'] = [];
    const copMat = makeMat(copperMaterials, fade, palette.copper, 0.9, 0.22);
    const emMat = makeMat(emeraldMaterials, fade, palette.emerald, 0.15, 0.2, true);
    const plateGlassMat = new MeshPhysicalMaterial({
      color: palette.glassColor,
      roughness: 0.08,
      metalness: 0.06,
      transparent: true,
      opacity: 0.44,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    glassMaterials.push(plateGlassMat);
    fade.push({ mat: plateGlassMat, fullOpacity: 0.48 });

    const reticleMat = makeEtchedTopMat(fade, { code: '05', label: 'VERIFICATION & CI', sublabel: '437 TESTS · STRICT CSP · ZERO LEAKS', accent: 'emerald', variant: 'reticle' }, 0.82);
    const slab = new Mesh(createChamferedSlabGeometry(3.2, 0.075, 2.16, 0.1, 0.015), plateGlassMat);
    const reticlePlane = new Mesh(new PlaneGeometry(2.94, 1.9), reticleMat);
    reticlePlane.rotation.x = -Math.PI / 2;
    reticlePlane.position.y = 0.04;
    group.add(slab, reticlePlane);

    const bGeoX = new BoxGeometry(0.32, 0.055, 0.065);
    const bGeoZ = new BoxGeometry(0.065, 0.055, 0.32);
    for (const [bx, bz, dx, dz] of [[-1.44, -0.94, 1, 1], [1.44, -0.94, -1, 1], [-1.44, 0.94, 1, -1], [1.44, 0.94, -1, -1]] as const) {
      const hx = new Mesh(bGeoX, copMat);
      hx.position.set(bx + dx * 0.12, 0.045, bz);
      const hz = new Mesh(bGeoZ, copMat);
      hz.position.set(bx, 0.045, bz + dz * 0.12);
      group.add(hx, hz);
    }

    const passRing = new Mesh(new TorusGeometry(0.38, 0.016, 10, 40), emMat);
    passRing.rotation.x = Math.PI / 2;
    passRing.position.y = 0.046;
    const rimMat = createFresnelRimMaterial(palette.emerald, 0.1);
    const rim = new Mesh(createChamferedSlabGeometry(3.26, 0.14, 2.22, 0.11, 0.018), rimMat);
    group.add(passRing, rim);
    registerPlate(4, group, rimMat, fade, 2.8);
  }

  return {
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
  };
}
