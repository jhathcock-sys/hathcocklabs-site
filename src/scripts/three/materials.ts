import {
  AdditiveBlending,
  type BufferGeometry,
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  type Material,
  type Mesh,
  type Object3D,
  PMREMGenerator,
  ShaderMaterial,
  Shape,
  SRGBColorSpace,
  Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type SceneTheme = 'dark' | 'light';

export interface ThemePalette {
  bg: number;
  fog: number;
  anodizedBase: number;
  anodizedDark: number;
  anodizedFin: number;
  anodizedMid: number;
  copper: number;
  copperBright: number;
  emerald: number;
  glassColor: number;
  glassOpacity: number;
  gridMajor: number;
  gridMinor: number;
  gridAccent: number;
  gridOpacity: number;
  shadowOpacity: number;
  ambientIntensity: number;
  keyIntensity: number;
  rimIntensity: number;
  fillIntensity: number;
  envIntensity: number;
  exposure: number;
}

export const DARK_PALETTE: ThemePalette = {
  bg: 0x07080a,
  fog: 0x07080a,
  anodizedBase: 0x1d222c,
  anodizedDark: 0x11151c,
  anodizedFin: 0x313947,
  anodizedMid: 0x242b37,
  copper: 0xdf884a,
  copperBright: 0xf6ae72,
  emerald: 0x34d399,
  glassColor: 0x203244,
  glassOpacity: 0.36,
  gridMajor: 0x465268,
  gridMinor: 0x222936,
  gridAccent: 0xdf884a,
  gridOpacity: 0.78,
  shadowOpacity: 0.58,
  ambientIntensity: 0.58,
  keyIntensity: 2.85,
  rimIntensity: 2.05,
  fillIntensity: 1.05,
  envIntensity: 0.96,
  exposure: 1.18,
};

export const LIGHT_PALETTE: ThemePalette = {
  bg: 0xf5f2eb,
  fog: 0xf5f2eb,
  anodizedBase: 0x30353e,
  anodizedDark: 0x21252c,
  anodizedFin: 0x565d68,
  anodizedMid: 0x424854,
  copper: 0xb95f24,
  copperBright: 0xd47634,
  emerald: 0x158f62,
  glassColor: 0xc9dbe6,
  glassOpacity: 0.38,
  gridMajor: 0xbfb6a6,
  gridMinor: 0xdad2c4,
  gridAccent: 0xb95f24,
  gridOpacity: 0.65,
  shadowOpacity: 0.24,
  ambientIntensity: 0.85,
  keyIntensity: 2.9,
  rimIntensity: 1.35,
  fillIntensity: 1.2,
  envIntensity: 1.05,
  exposure: 1.06,
};

export function getDocumentTheme(): SceneTheme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export function getThemePalette(theme: SceneTheme): ThemePalette {
  return theme === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
}

export function observeDocumentTheme(callback: (theme: SceneTheme) => void): () => void {
  let current = getDocumentTheme();
  const observer = new MutationObserver(() => {
    const next = getDocumentTheme();
    if (next !== current) {
      current = next;
      callback(next);
    }
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  return () => observer.disconnect();
}

export function getReducedMotionQuery(): MediaQueryList {
  return window.matchMedia('(prefers-reduced-motion: reduce)');
}

export function getCappedDpr(): number {
  const maxDpr = window.innerWidth < 768 ? 1.5 : 2;
  return Math.min(window.devicePixelRatio || 1, maxDpr);
}

/**
 * Creates a procedural RoomEnvironment PMREM texture (zero remote .hdr fetches, strict CSP compliant).
 */
export function createStudioEnvironment(renderer: WebGLRenderer): WebGLRenderTarget {
  const pmrem = new PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new RoomEnvironment();
  const target = pmrem.fromScene(envScene, 0.04);
  envScene.dispose();
  pmrem.dispose();
  return target;
}

/**
 * Creates a machined rectangular slab lying flat on XZ with chamfered corners and beveled top/bottom edges.
 */
export function createChamferedSlabGeometry(
  width: number,
  height: number,
  depth: number,
  cornerRadius = 0.08,
  bevelSize = 0.025,
): BufferGeometry {
  const w = Math.max(0.05, width - bevelSize * 2);
  const d = Math.max(0.05, depth - bevelSize * 2);
  const r = Math.min(cornerRadius, w * 0.45, d * 0.45);
  const hw = w * 0.5;
  const hd = d * 0.5;

  const shape = new Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const coreThickness = Math.max(0.01, height - bevelSize * 2);
  const geo = new ExtrudeGeometry(shape, {
    depth: coreThickness,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 3,
    curveSegments: 8,
  });

  geo.rotateX(-Math.PI / 2);
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Soft radial contact ambient-occlusion shadow texture placed under hardware assemblies.
 */
export function createContactShadowTexture(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface EtchedPlateOptions {
  code: string;
  label: string;
  sublabel?: string;
  accent?: 'copper' | 'emerald';
  variant?: 'silicon' | 'routing' | 'airgap' | 'edge' | 'reticle';
}

/**
 * Procedural laser-etched technical silkscreen texture for anodized hardware plates.
 * Pure Canvas2D — zero remote asset requests.
 */
export function createEtchedPlateTexture(options: EtchedPlateOptions): CanvasTexture {
  const width = 1024;
  const height = 704;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const isReticle = options.variant === 'reticle';
    const accentHex = options.accent === 'emerald' ? '#34d399' : '#d98245';
    const accentSoft = options.accent === 'emerald' ? 'rgba(52, 211, 153, 0.36)' : 'rgba(217, 130, 69, 0.38)';

    // Base anodized surface tone (reticle uses subtle dark glass backdrop)
    ctx.fillStyle = isReticle ? '#16202a' : '#1b2028';
    ctx.fillRect(0, 0, width, height);

    // Subtle brushed anodized aluminum horizontal micro-grain
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.022)';
    ctx.lineWidth = 1;
    for (let y = 0; y < height; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Fine CAD coordinate micro-grid
    ctx.strokeStyle = isReticle ? 'rgba(148, 197, 232, 0.12)' : 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    const step = 48;
    for (let x = step; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 28);
      ctx.lineTo(x, height - 28);
      ctx.stroke();
    }
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(28, y);
      ctx.lineTo(width - 28, y);
      ctx.stroke();
    }

    // Perimeter machined silkscreen border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 28, width - 56, height - 56);

    // Corner fiducial ticks
    const corners: [number, number, number, number][] = [
      [42, 42, 1, 1],
      [width - 42, 42, -1, 1],
      [42, height - 42, 1, -1],
      [width - 42, height - 42, -1, -1],
    ];
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * 22);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * 22, cy);
      ctx.stroke();
    }

    // Variant-specific schematic trace etchings
    ctx.strokeStyle = accentSoft;
    ctx.lineWidth = 2.5;
    if (options.variant === 'silicon') {
      // Die package outline + copper thermal bus traces
      ctx.strokeRect(320, 210, 384, 284);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.strokeRect(360, 248, 304, 208);
      ctx.strokeStyle = accentSoft;
      for (let i = 0; i < 6; i++) {
        const y = 240 + i * 44;
        ctx.beginPath();
        ctx.moveTo(86, y);
        ctx.lineTo(260, y);
        ctx.lineTo(290, y + (i % 2 === 0 ? -12 : 12));
        ctx.lineTo(320, y);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(704, y);
        ctx.lineTo(734, y + (i % 2 === 0 ? 12 : -12));
        ctx.lineTo(938, y);
        ctx.stroke();
      }
    } else if (options.variant === 'routing') {
      // Deterministic bus traces + schema gate matrix
      for (let i = 0; i < 5; i++) {
        const y = 175 + i * 86;
        ctx.beginPath();
        ctx.moveTo(80, y);
        ctx.lineTo(380, y);
        ctx.lineTo(430, 352);
        ctx.lineTo(594, 352);
        ctx.lineTo(644, y);
        ctx.lineTo(944, y);
        ctx.stroke();
      }
      ctx.fillStyle = accentHex;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(380, 175 + i * 112, 5, 0, Math.PI * 2);
        ctx.arc(644, 175 + i * 112, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (options.variant === 'airgap') {
      // 3-Zone isolation dividers (Z1 | Z2 | Z3)
      ctx.setLineDash([12, 10]);
      ctx.strokeStyle = 'rgba(217, 130, 69, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(width * 0.34, 60);
      ctx.lineTo(width * 0.34, height - 60);
      ctx.moveTo(width * 0.66, 60);
      ctx.lineTo(width * 0.66, height - 60);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.font = '600 22px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('ZONE 1 // EDGE', 88, height - 80);
      ctx.fillStyle = '#34d399';
      ctx.fillText('ZONE 2 // STAGE', width * 0.39, height - 80);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillText('ZONE 3 // GATE', width * 0.71, height - 80);
    } else if (options.variant === 'edge') {
      // Parallel isolate blade slot markers
      for (let i = 0; i < 9; i++) {
        const x = 148 + i * 91;
        ctx.strokeStyle = i % 2 === 0 ? accentSoft : 'rgba(255, 255, 255, 0.14)';
        ctx.strokeRect(x - 16, 190, 32, 324);
      }
    } else if (options.variant === 'reticle') {
      // Optical verification crosshair + calibration circles
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, 165, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(217, 130, 69, 0.45)';
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, 225, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.moveTo(width / 2 - 280, height / 2);
      ctx.lineTo(width / 2 + 280, height / 2);
      ctx.moveTo(width / 2, height / 2 - 240);
      ctx.lineTo(width / 2, height / 2 + 240);
      ctx.stroke();
    }

    // Precision top-left laser-etched index & title
    ctx.fillStyle = accentHex;
    ctx.font = '700 44px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(options.code, 68, 108);

    ctx.fillStyle = 'rgba(244, 241, 236, 0.84)';
    ctx.font = '600 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(options.label.toUpperCase(), 148, 102);

    if (options.sublabel) {
      ctx.fillStyle = 'rgba(244, 241, 236, 0.48)';
      ctx.font = '500 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(options.sublabel.toUpperCase(), 68, 144);
    }

    // Pin-1 orientation triangle bottom-right
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.moveTo(width - 68, height - 68);
    ctx.lineTo(width - 96, height - 68);
    ctx.lineTo(width - 68, height - 96);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Custom GLSL Fresnel rim shader for highlighting active assemblies and pulse waves
 * with crisp hardware edge illumination (zero expensive post-processing passes).
 */
export function createFresnelRimMaterial(colorHex: number, initialOpacity = 0): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uColor: { value: new Color(colorHex) },
      uOpacity: { value: initialOpacity },
      uPower: { value: 2.35 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uPower;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        float ndotv = clamp(abs(dot(normalize(vNormalWorld), normalize(vViewDir))), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, uPower);
        float alpha = fresnel * uOpacity;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/**
 * Anti-aliased procedural CAD architectural floor grid with smooth radial fade into stage background.
 */
export function createArchitecturalGridMaterial(palette: ThemePalette): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uMajorColor: { value: new Color(palette.gridMajor) },
      uMinorColor: { value: new Color(palette.gridMinor) },
      uAccentColor: { value: new Color(palette.gridAccent) },
      uOpacity: { value: palette.gridOpacity },
      uRadius: { value: 9.2 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uMajorColor;
      uniform vec3 uMinorColor;
      uniform vec3 uAccentColor;
      uniform float uOpacity;
      uniform float uRadius;
      varying vec3 vWorldPos;

      float gridLine(vec2 coord, float scale, float lineWidth) {
        vec2 p = coord / scale;
        vec2 grid = abs(fract(p - 0.5) - 0.5) / max(fwidth(p), vec2(0.0001));
        float d = min(grid.x, grid.y);
        return 1.0 - smoothstep(lineWidth * 0.6, lineWidth * 1.4, d);
      }

      void main() {
        float dist = length(vWorldPos.xz);
        float radialFade = 1.0 - smoothstep(uRadius * 0.36, uRadius, dist);
        if (radialFade < 0.005) discard;

        float minor = gridLine(vWorldPos.xz, 0.5, 0.9);
        float major = gridLine(vWorldPos.xz, 2.0, 1.15);

        // Subtle origin crosshair axis accent
        float axisX = 1.0 - smoothstep(0.012, 0.032, abs(vWorldPos.z));
        float axisZ = 1.0 - smoothstep(0.012, 0.032, abs(vWorldPos.x));
        float axisMask = max(axisX, axisZ) * (1.0 - smoothstep(2.0, 6.2, dist));

        vec3 col = mix(uMinorColor, uMajorColor, clamp(major, 0.0, 1.0));
        col = mix(col, uAccentColor, axisMask * 0.55);

        float alpha = max(minor * 0.38, max(major * 0.78, axisMask * 0.45)) * radialFade * uOpacity;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Recursively disposes every geometry, material, and texture map under an Object3D.
 */
export function disposeObject3D(root: Object3D): void {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();

  root.traverse((obj) => {
    const mesh = obj as Mesh;
    if (mesh.geometry) {
      geometries.add(mesh.geometry);
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (const m of mat) materials.add(m);
    } else if (mat) {
      materials.add(mat);
    }
  });

  for (const m of materials) {
    const record = m as unknown as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const value = record[key];
      if (value instanceof Texture) {
        textures.add(value);
      }
    }
    m.dispose();
  }

  for (const t of textures) t.dispose();
  for (const g of geometries) g.dispose();
}
