import * as THREE from "three";
import {
  getRiverCenterX,
  getTerrainAt,
  WORLD_SIZE,
} from "@/shared/worldData";

// Deterministic fast hash for tactile desert textures, weave grain & stone variation
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves = 3): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  return [c, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export interface AlbionMaterialPack {
  terrainTexture: THREE.CanvasTexture;
  terrainBumpTexture: THREE.CanvasTexture;
  waterTexture: THREE.CanvasTexture;
  tunicTex: THREE.Texture;
  barkMat: THREE.MeshStandardMaterial;
  cedarBarkMat: THREE.MeshStandardMaterial;
  stoneMat: THREE.MeshStandardMaterial;
  sandstoneWallMat: THREE.MeshStandardMaterial;
  mesaRockMat: THREE.MeshStandardMaterial;
  linenMat: THREE.MeshStandardMaterial;
  crimsonTapestryMat: THREE.MeshStandardMaterial;
  royalBlueTapestryMat: THREE.MeshStandardMaterial;
  bedouinTentMat: THREE.MeshStandardMaterial;
  bronzeMat: THREE.MeshStandardMaterial;
  goldMat: THREE.MeshStandardMaterial;
  ironMat: THREE.MeshStandardMaterial;
  darkWoodMat: THREE.MeshStandardMaterial;
  terracottaClayMat: THREE.MeshStandardMaterial;
  // Desert faceted character & world specialist materials
  scaleArmorMat: THREE.MeshStandardMaterial;
  gildedScaleArmorMat: THREE.MeshStandardMaterial;
  leatherMat: THREE.MeshStandardMaterial;
  darkLeatherMat: THREE.MeshStandardMaterial;
  pouchMat: THREE.MeshStandardMaterial;
  bedrollMat: THREE.MeshStandardMaterial;
  bedrollEndMat: THREE.MeshStandardMaterial;
  flagstoneMat: THREE.MeshStandardMaterial;
  adobeMat: THREE.MeshStandardMaterial;
  ruinStoneMat: THREE.MeshStandardMaterial;
  wellStoneMat: THREE.MeshStandardMaterial;
  palmTrunkMat: THREE.MeshStandardMaterial;
  palmFrondMat: THREE.MeshStandardMaterial;
  palmFrondDarkMat: THREE.MeshStandardMaterial;
  duneMat: THREE.MeshStandardMaterial;
  shieldBronzeMat: THREE.MeshStandardMaterial;
  crookWoodMat: THREE.MeshStandardMaterial;
  // Decals & VFX
  shadowDecalTex: THREE.CanvasTexture;
  glowRingTex: THREE.CanvasTexture;
  particleTex: THREE.CanvasTexture;
  dustPuffTex: THREE.CanvasTexture;
  slashArcTex: THREE.CanvasTexture;
  // Dynamic cached material factories
  getFaceMaterial: (skinHex: string, beardHex?: string, fierce?: boolean) => THREE.MeshStandardMaterial;
  getWovenLinenMaterial: (tintHex: string) => THREE.MeshStandardMaterial;
  getStripedSashMaterial: (primaryHex: string) => THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Generates a warm sun-drenched desert oasis environment map via PMREMGenerator
 * so flat-shaded faceted bronze scale armor and bronze shields catch rich golden facet highlights.
 */
export function createDesertEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const [canvas, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, "#dcdccf"); // Warm pale desert zenith
  grad.addColorStop(0.32, "#f0ead6"); // Luminous desert sky
  grad.addColorStop(0.49, "#fff4d6"); // Sunlit horizon glow
  grad.addColorStop(0.55, "#d8bd8d"); // Sun-baked desert sand bounce
  grad.addColorStop(0.78, "#b59360"); // Warm ochre earth reflection
  grad.addColorStop(1.0, "#7c5e38"); // Deep warm ground bounce
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Hot desert sun disc for crisp golden specular facet glints on armor & shield
  const sunGrad = ctx.createRadialGradient(340, 74, 4, 340, 74, 62);
  sunGrad.addColorStop(0.0, "rgba(255, 252, 232, 1.0)");
  sunGrad.addColorStop(0.25, "rgba(255, 238, 186, 0.85)");
  sunGrad.addColorStop(1.0, "rgba(255, 230, 165, 0.0)");
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(340, 74, 62, 0, Math.PI * 2);
  ctx.fill();

  // Secondary warm bounce highlight on opposite side
  const fillGrad = ctx.createRadialGradient(110, 108, 4, 110, 108, 70);
  fillGrad.addColorStop(0.0, "rgba(250, 238, 210, 0.5)");
  fillGrad.addColorStop(1.0, "rgba(250, 238, 210, 0.0)");
  ctx.fillStyle = fillGrad;
  ctx.beginPath();
  ctx.arc(110, 108, 70, 0, Math.PI * 2);
  ctx.fill();

  const equirect = new THREE.CanvasTexture(canvas);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return envRT.texture;
}

/**
 * Generates a 1024x1024 warm sun-drenched desert oasis world terrain texture:
 * wind-rippled golden sand, muted arid desert oasis grass, warm sandstone plaza mortar,
 * sandy caravan paths, Timna ochre quarry strata, and clear oasis Jordan riverbanks.
 */
function createDesertTerrainTexture(): THREE.CanvasTexture {
  const size = 1024;
  const [canvas, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const PALETTE: Record<string, [number, number, number]> = {
    // Arid golden desert oasis ground (rich warm sand-gold so pale limestone slabs pop!)
    oasisGrass: [194, 178, 120],
    oasisLush: [164, 162, 102],
    oasisSand: [216, 188, 134],
    // Rich sunlit golden desert sand matching reference foreground & mid-ground
    sand: [218, 189, 134],
    sandShadow: [194, 162, 108],
    wetSand: [176, 148, 100],
    foam: [224, 239, 235],
    // Packed desert caravan road
    road: [204, 176, 124],
    // Shiloh courtyard golden sand bed beneath pale chamfered sandstone flagstones
    stone: [200, 174, 126],
    water: [66, 128, 134],
    // Sun-baked ochre quarry
    quarry: [202, 150, 100],
    quarryDark: [170, 118, 76],
    // Irrigated desert garden soil
    farmland: [176, 140, 92],
  };

  for (let py = 0; py < size; py++) {
    const wz = (py / size) * WORLD_SIZE;
    for (let px = 0; px < size; px++) {
      const wx = (px / size) * WORLD_SIZE;

      const warpX = (fbm(wx * 0.26, wz * 0.26, 2) - 0.5) * 1.8;
      const warpZ = (fbm(wx * 0.26 + 17.3, wz * 0.26 + 9.1, 2) - 0.5) * 1.8;
      const kind = getTerrainAt(wx + warpX * 0.55, wz + warpZ * 0.55);
      const exactKind = getTerrainAt(wx, wz);

      const macro = fbm(wx * 0.24, wz * 0.24, 3);
      const grain = fbm(wx * 2.4, wz * 2.4, 2);
      const fine = valueNoise(wx * 8.5, wz * 8.5);
      // Gentle wind-swept desert sand ripples
      const rippleWave = Math.sin((wx * 0.9 + wz * 2.35) + macro * 4.2) * 0.5 + 0.5;
      const rippleDelta = (rippleWave - 0.5) * 13;

      let r = PALETTE.sand[0];
      let g = PALETTE.sand[1];
      let b = PALETTE.sand[2];

      if (exactKind === "water") {
        const riverDist = Math.abs(wx - getRiverCenterX(wz));
        const edgeFoam = riverDist > 1.7 ? Math.min(1, (riverDist - 1.7) / 0.5) : 0;
        r = PALETTE.water[0] * (1 - edgeFoam * 0.42) + PALETTE.foam[0] * edgeFoam * 0.42;
        g = PALETTE.water[1] * (1 - edgeFoam * 0.42) + PALETTE.foam[1] * edgeFoam * 0.42;
        b = PALETTE.water[2] * (1 - edgeFoam * 0.42) + PALETTE.foam[2] * edgeFoam * 0.42;
      } else if (exactKind === "stone" && wx > 24 && wx < 40 && wz > 21 && wz < 37) {
        // Warm sandy limestone courtyard pad with faint ashlar joints beneath 3D beveled slabs
        const tileU = wx * 0.85;
        const tileV = wz * 0.85;
        const row = Math.floor(tileV);
        const col = Math.floor(tileU + (row % 2) * 0.5);
        const fu = tileU + (row % 2) * 0.5 - col;
        const fv = tileV - row;
        const edgeDist = Math.min(fu, 1 - fu, fv, 1 - fv);
        const seam = Math.max(0, 1 - edgeDist / 0.075);
        const tileTint = (hash2(col, row) - 0.5) * 16;
        [r, g, b] = PALETTE.stone;
        r += tileTint + (grain - 0.5) * 12 - seam * 26;
        g += tileTint * 0.94 + (grain - 0.5) * 11 - seam * 24;
        b += tileTint * 0.84 + (grain - 0.5) * 9 - seam * 20;
      } else if (exactKind === "road") {
        // Sun-baked packed desert trail with subtle sandy shoulder blend & grit
        const trackEdge = (grain - 0.5) * 16 + (fine - 0.5) * 10;
        r = PALETTE.road[0] + trackEdge + rippleDelta * 0.35;
        g = PALETTE.road[1] + trackEdge * 0.92 + rippleDelta * 0.3;
        b = PALETTE.road[2] + trackEdge * 0.8 + rippleDelta * 0.22;
      } else if (kind === "farmland") {
        // Warm sandy oasis garden furrows
        const furrow = Math.sin(wz * 4.8 + Math.sin(wx * 0.7) * 0.6) * 0.5 + 0.5;
        r = PALETTE.farmland[0] - 12 + furrow * 24 + (grain - 0.5) * 14;
        g = PALETTE.farmland[1] - 10 + furrow * 20 + (grain - 0.5) * 12;
        b = PALETTE.farmland[2] - 8 + furrow * 14 + (grain - 0.5) * 10;
      } else if (kind === "quarry") {
        // Sun-baked Timna sandstone ochre strata
        const strata = Math.sin(wx * 0.85 + wz * 1.15 + macro * 4.2) * 0.5 + 0.5;
        r = PALETTE.quarryDark[0] + (PALETTE.quarry[0] - PALETTE.quarryDark[0]) * strata + (grain - 0.5) * 16;
        g = PALETTE.quarryDark[1] + (PALETTE.quarry[1] - PALETTE.quarryDark[1]) * strata + (grain - 0.5) * 14;
        b = PALETTE.quarryDark[2] + (PALETTE.quarry[2] - PALETTE.quarryDark[2]) * strata + (grain - 0.5) * 10;
      } else if (kind === "sand" || exactKind === "stone") {
        const riverDist = Math.abs(wx - getRiverCenterX(wz));
        const wet = riverDist < 3.6 ? Math.max(0, 1 - (riverDist - 2.0) / 1.6) : 0;
        const duneShade = Math.max(0, Math.min(1, macro * 1.15));
        const sr = PALETTE.sandShadow[0] * (1 - duneShade) + PALETTE.sand[0] * duneShade;
        const sg = PALETTE.sandShadow[1] * (1 - duneShade) + PALETTE.sand[1] * duneShade;
        const sb = PALETTE.sandShadow[2] * (1 - duneShade) + PALETTE.sand[2] * duneShade;
        r = sr * (1 - wet) + PALETTE.wetSand[0] * wet + rippleDelta + (grain - 0.5) * 12 + (fine - 0.5) * 8;
        g = sg * (1 - wet) + PALETTE.wetSand[1] * wet + rippleDelta * 0.88 + (grain - 0.5) * 10 + (fine - 0.5) * 7;
        b = sb * (1 - wet) + PALETTE.wetSand[2] * wet + rippleDelta * 0.72 + (grain - 0.5) * 8 + (fine - 0.5) * 6;
      } else {
        // Arid golden desert oasis ground: mostly sunlit warm sand blended with dry olive-sage scrub patches!
        const riverDist = Math.abs(wx - getRiverCenterX(wz));
        const oasisProximity = Math.max(0, 1 - riverDist / 14);
        const sandyBlend = Math.max(0.28, Math.min(0.88, macro * 1.25 - oasisProximity * 0.32));
        const lushBlend = Math.max(0, Math.min(0.45, (0.52 - macro) * 1.3 + oasisProximity * 0.35));
        const baseW = Math.max(0, 1 - sandyBlend - lushBlend);
        r =
          PALETTE.oasisGrass[0] * baseW +
          PALETTE.oasisSand[0] * sandyBlend +
          PALETTE.oasisLush[0] * lushBlend +
          rippleDelta * 0.55 +
          (grain - 0.5) * 14 +
          (fine - 0.5) * 7;
        g =
          PALETTE.oasisGrass[1] * baseW +
          PALETTE.oasisSand[1] * sandyBlend +
          PALETTE.oasisLush[1] * lushBlend +
          rippleDelta * 0.5 +
          (grain - 0.5) * 12 +
          (fine - 0.5) * 6;
        b =
          PALETTE.oasisGrass[2] * baseW +
          PALETTE.oasisSand[2] * sandyBlend +
          PALETTE.oasisLush[2] * lushBlend +
          rippleDelta * 0.38 +
          (grain - 0.5) * 9 +
          (fine - 0.5) * 5;
      }

      // Scattered tiny desert gravel/sandstone specks across dry areas
      if (exactKind !== "water" && fine > 0.945) {
        r -= 14;
        g -= 13;
        b -= 10;
      } else if (exactKind !== "water" && fine < 0.04) {
        r += 12;
        g += 10;
        b += 6;
      }

      // Soft warm perimeter desert dune blend
      const edgeFade = Math.min(wx, WORLD_SIZE - wx, wz, WORLD_SIZE - wz);
      if (edgeFade < 5.2) {
        const tEdge = 1 - Math.max(0, edgeFade / 5.2);
        r = r * (1 - tEdge * 0.25) + 206 * (tEdge * 0.25);
        g = g * (1 - tEdge * 0.25) + 180 * (tEdge * 0.25);
        b = b * (1 - tEdge * 0.25) + 136 * (tEdge * 0.25);
      }

      const idx = (py * size + px) * 4;
      data[idx] = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, g));
      data[idx + 2] = Math.max(0, Math.min(255, b));
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  // Subtle carved sandstone compass inlay at Shiloh Courtyard center (32, 29)
  const cx = (32 / WORLD_SIZE) * size;
  const cy = (29 / WORLD_SIZE) * size;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = "rgba(138, 114, 78, 0.38)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(166, 134, 82, 0.28)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tileable desert sand-ripple & fine grit micro-bump map.
 */
function createDesertTerrainBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const ripple = Math.sin(v * 6 + Math.sin(u * 2) * 0.9) * 0.35;
      const grit = (hash2(x, y) - 0.5) * 0.28 + (valueNoise(x * 0.16, y * 0.16) - 0.5) * 0.4;
      const val = Math.max(0, Math.min(255, Math.round(128 + (ripple + grit) * 78)));
      const idx = (y * size + x) * 4;
      img.data[idx] = val;
      img.data[idx + 1] = val;
      img.data[idx + 2] = val;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(c, 20, 20, false);
}

/**
 * Generates the iconic hammered HEXAGONAL BRONZE SCALE ARMOR texture + bump + roughness maps
 * matching the desert traveler's vest in the reference art!
 */
function createHexScaleArmorTextures(gilded = false): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);

  // Dark warm bronze-leather backing beneath hexagonal scales
  ctx.fillStyle = gilded ? "#5c3d1e" : "#56381c";
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#2a2a2a";
  bctx.fillRect(0, 0, size, size);

  // Tightly interlocking hammered hexagonal bronze scales (exact density & warm gold sheen of reference!)
  const cols = 10;
  const rows = 11;
  const colW = size / cols;
  const rowH = size / rows;
  const rx = colW * 0.51;
  const ry = rowH * 0.6;

  for (let r = -1; r <= rows + 1; r++) {
    for (let col = -1; col <= cols + 1; col++) {
      const offsetX = (r % 2 !== 0 ? 0.5 : 0) * colW;
      const cx = col * colW + offsetX;
      const cy = r * rowH;

      // Subtle per-scale hammered bronze/gold shimmer (upper chest catches bright sunlit gold!)
      const h = hash2(col + 31, r + 17);
      const sheen = 0.86 + h * 0.28;
      const baseR = Math.min(255, Math.round((gilded ? 236 : 216) * sheen));
      const baseG = Math.min(255, Math.round((gilded ? 186 : 162) * sheen));
      const baseB = Math.min(255, Math.round((gilded ? 92 : 84) * sheen));

      const drawHex = (context: CanvasRenderingContext2D, scaleR: number) => {
        context.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2 - Math.PI / 2;
          const px = cx + Math.cos(ang) * rx * scaleR;
          const py = cy + Math.sin(ang) * ry * scaleR;
          if (k === 0) context.moveTo(px, py);
          else context.lineTo(px, py);
        }
        context.closePath();
      };

      // Luminous hammered bronze-to-gold gradient across each scale
      const grad = ctx.createLinearGradient(cx - rx * 0.5, cy - ry * 0.85, cx + rx * 0.6, cy + ry * 0.85);
      grad.addColorStop(0.0, `rgb(${Math.min(255, baseR + 42)}, ${Math.min(255, baseG + 38)}, ${Math.min(255, baseB + 26)})`);
      grad.addColorStop(0.5, `rgb(${baseR}, ${baseG}, ${baseB})`);
      grad.addColorStop(1.0, `rgb(${Math.round(baseR * 0.62)}, ${Math.round(baseG * 0.56)}, ${Math.round(baseB * 0.48)})`);

      drawHex(ctx, 0.96);
      ctx.fillStyle = grad;
      ctx.fill();

      // Crisp thin warm-bronze seam outline (not heavy black)
      ctx.strokeStyle = "rgba(74, 46, 22, 0.82)";
      ctx.lineWidth = 2.0;
      ctx.stroke();

      // Inner hammered highlight bevel
      drawHex(ctx, 0.76);
      ctx.strokeStyle = gilded ? "rgba(255, 245, 194, 0.48)" : "rgba(255, 232, 168, 0.36)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Tiny hammered dimples on each scale
      for (let d = 0; d < 2; d++) {
        const dx = cx + (hash2(col * 5 + d, r * 3) - 0.5) * rx * 0.65;
        const dy = cy + (hash2(col * 7, r * 9 + d) - 0.5) * ry * 0.65;
        ctx.fillStyle = d === 0 ? "rgba(255,244,204,0.2)" : "rgba(74,44,18,0.14)";
        ctx.beginPath();
        ctx.arc(dx, dy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bump map: bright domed center, subtle seam
      const bGrad = bctx.createRadialGradient(cx, cy - ry * 0.15, 2, cx, cy, Math.max(rx, ry));
      bGrad.addColorStop(0.0, "#f5f5f5");
      bGrad.addColorStop(0.75, "#c0c0c0");
      bGrad.addColorStop(1.0, "#383838");
      drawHex(bctx, 0.95);
      bctx.fillStyle = bGrad;
      bctx.fill();
    }
  }

  return {
    map: configureTexture(c, 1.15, 1.25, true),
    bumpMap: configureTexture(bc, 1.15, 1.25, false),
  };
}

/**
 * Generates crisp hand-loomed desert linen weave texture + subtle bump map
 * for the off-white tunic, keffiyeh headscarf, and Tabernacle cloth.
 */
function createWovenLinenTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const bimg = bctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const warp = Math.sin((x / 3.2) * Math.PI * 2) * 0.5 + 0.5;
      const weft = Math.sin((y / 3.2) * Math.PI * 2) * 0.5 + 0.5;
      const weave = ((x >> 1) + (y >> 1)) % 2 === 0 ? warp * 0.65 + weft * 0.35 : weft * 0.65 + warp * 0.35;
      const slub = (fbm(x * 0.05, y * 0.05, 2) - 0.5) * 18;
      const dust = (fbm(x * 0.02 + 12, y * 0.02 + 7, 2) - 0.5) * 14;
      const threadVar = (weave - 0.5) * 14;

      const r = 232 + slub + dust + threadVar;
      const g = 223 + slub * 0.95 + dust * 0.9 + threadVar * 0.95;
      const b = 201 + slub * 0.85 + dust * 0.78 + threadVar * 0.88;

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.max(0, Math.min(255, r));
      img.data[idx + 1] = Math.max(0, Math.min(255, g));
      img.data[idx + 2] = Math.max(0, Math.min(255, b));
      img.data[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, 128 + (weave - 0.5) * 90 + slub * 1.4));
      bimg.data[idx] = bv;
      bimg.data[idx + 1] = bv;
      bimg.data[idx + 2] = bv;
      bimg.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  bctx.putImageData(bimg, 0, 0);
  return {
    map: configureTexture(c, 2, 2, true),
    bumpMap: configureTexture(bc, 2, 2, false),
  };
}

/**
 * Generates an authentic striped Levantine woven waist sash texture
 * (crimson/tribe color with warm cream, ochre & umber woven cross-stripes).
 */
function createStripedSashTexture(primaryHex: string): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const base = new THREE.Color(primaryHex);
  const dark = base.clone().multiplyScalar(0.62);
  const mutedCream = base.clone().lerp(new THREE.Color("#d9c298"), 0.58);
  const ochre = base.clone().lerp(new THREE.Color("#c99954"), 0.52);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  // Subtle sun-baked earthy Levantine woven stripes (warm tan/ochre/dark bands, not harsh white!)
  for (let y = 0; y < size; y += 36) {
    ctx.fillStyle = `#${dark.getHexString()}`;
    ctx.fillRect(0, y, size, 6);
    ctx.fillStyle = `#${mutedCream.getHexString()}`;
    ctx.fillRect(0, y + 8, size, 4);
    ctx.fillStyle = `#${ochre.getHexString()}`;
    ctx.fillRect(0, y + 15, size, 5);
    ctx.fillStyle = `#${dark.getHexString()}`;
    ctx.fillRect(0, y + 24, size, 4);
  }

  // Hand-loomed woven cross-thread grain
  for (let x = 0; x < size; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? "rgba(235, 214, 178, 0.14)" : "rgba(48, 26, 14, 0.12)";
    ctx.fillRect(x, 0, 2, size);
  }
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = "rgba(46, 26, 14, 0.08)";
    ctx.fillRect(0, y, size, 1);
  }

  return configureTexture(c, 1, 1, true);
}

/**
 * Coarse ribbed woven burlap mat texture + spiral rolled-mat end texture for the traveler's bedroll!
 */
function createBedrollTextures(): {
  bodyMap: THREE.CanvasTexture;
  endMap: THREE.CanvasTexture;
} {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = "#b8a586";
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? "rgba(76, 58, 38, 0.25)" : "rgba(245, 232, 206, 0.2)";
    ctx.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = x % 16 === 0 ? "rgba(68, 52, 34, 0.22)" : "rgba(240, 226, 198, 0.15)";
    ctx.fillRect(x, 0, 3, 256);
  }

  // Spiral roll end-cap texture (matches the visible rolled layers in the reference!)
  const [ec, ectx] = makeCanvas(256, 256);
  ectx.fillStyle = "#a89474";
  ectx.fillRect(0, 0, 256, 256);
  ectx.save();
  ectx.translate(128, 128);
  ectx.strokeStyle = "#4d3c28";
  ectx.lineWidth = 6;
  ectx.beginPath();
  for (let a = 0; a < Math.PI * 10; a += 0.12) {
    const rad = 6 + a * 3.6;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (a === 0) ectx.moveTo(px, py);
    else ectx.lineTo(px, py);
  }
  ectx.stroke();
  ectx.strokeStyle = "rgba(238, 224, 196, 0.55)";
  ectx.lineWidth = 3;
  ectx.beginPath();
  for (let a = 0.25; a < Math.PI * 10; a += 0.12) {
    const rad = 8 + a * 3.6;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (a === 0.25) ectx.moveTo(px, py);
    else ectx.lineTo(px, py);
  }
  ectx.stroke();
  ectx.restore();

  return {
    bodyMap: configureTexture(c, 2, 1, true),
    endMap: configureTexture(ec, 1, 1, true),
  };
}

/**
 * Generates worn desert leather texture + bump map for X-straps, bracer, sandals, and armor trim.
 */
function createWornLeatherTextures(baseHex = "#5e3e26"): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const base = new THREE.Color(baseHex);
  const img = ctx.createImageData(size, size);
  const bimg = bctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(x * 0.06, y * 0.06, 3);
      const pore = valueNoise(x * 0.28, y * 0.28);
      const tone = 0.8 + n * 0.34 + (pore - 0.5) * 0.14;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.max(0, Math.min(255, base.r * 255 * tone));
      img.data[idx + 1] = Math.max(0, Math.min(255, base.g * 255 * tone));
      img.data[idx + 2] = Math.max(0, Math.min(255, base.b * 255 * tone));
      img.data[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, 110 + n * 80 + (pore - 0.5) * 50));
      bimg.data[idx] = bv;
      bimg.data[idx + 1] = bv;
      bimg.data[idx + 2] = bv;
      bimg.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bctx.putImageData(bimg, 0, 0);
  return {
    map: configureTexture(c, 1, 1, true),
    bumpMap: configureTexture(bc, 1, 1, false),
  };
}

/**
 * Generates hammered antique bronze diffuse + bump maps for the faceted concentric shield,
 * altar, fittings, and warrior armor.
 */
function createHammeredBronzeTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, "#d8a85a");
  grad.addColorStop(0.5, "#b5823d");
  grad.addColorStop(1, "#825926");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = "#888888";
  bctx.fillRect(0, 0, size, size);

  // Hammered dimple texture
  for (let i = 0; i < 120; i++) {
    const px = hash2(i, 1.7) * size;
    const py = hash2(i, 8.3) * size;
    const rad = 5 + hash2(i, 4.2) * 11;
    const bright = i % 2 === 0;
    ctx.fillStyle = bright ? "rgba(255, 232, 175, 0.16)" : "rgba(56, 34, 12, 0.16)";
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();

    bctx.fillStyle = bright ? "rgba(215,215,215,0.28)" : "rgba(45,45,45,0.28)";
    bctx.beginPath();
    bctx.arc(px, py, rad, 0, Math.PI * 2);
    bctx.fill();
  }

  return {
    map: configureTexture(c, 1, 1, true),
    bumpMap: configureTexture(bc, 1, 1, false),
  };
}

/**
 * Generates subtle sun-bleached desert sandstone & adobe mudbrick mottling (NOT heavy dark outlines!)
 * matching the paving slabs, adobe houses, and desert ruins in the reference art.
 */
function createDesertSandstoneTextures(baseHex: string, blockCoursing = false): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const base = new THREE.Color(baseHex);
  const img = ctx.createImageData(size, size);
  const bimg = bctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const m = fbm(x * 0.035, y * 0.035, 3);
      const grain = fbm(x * 0.14, y * 0.14, 2);
      const pore = valueNoise(x * 0.4, y * 0.4);
      let tone = 0.85 + m * 0.24 + (grain - 0.5) * 0.12 + (pore - 0.5) * 0.08;
      let bump = 128 + (m - 0.5) * 65 + (grain - 0.5) * 55;

      if (blockCoursing) {
        const rows = 8;
        const rowH = size / rows;
        const rIdx = Math.floor(y / rowH);
        const colW = size / 4;
        const shiftX = (x + (rIdx % 2) * (colW * 0.5)) % size;
        const cIdx = Math.floor(shiftX / colW);
        const fy = (y % rowH) / rowH;
        const fx = (shiftX % colW) / colW;
        const mortar = fy < 0.09 || fy > 0.91 || fx < 0.05 || fx > 0.95;
        const blockTint = (hash2(cIdx, rIdx) - 0.5) * 0.16;
        tone += blockTint;
        if (mortar) {
          tone *= 0.78;
          bump -= 62;
        }
      }

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.max(0, Math.min(255, base.r * 255 * tone));
      img.data[idx + 1] = Math.max(0, Math.min(255, base.g * 255 * tone));
      img.data[idx + 2] = Math.max(0, Math.min(255, base.b * 255 * tone));
      img.data[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, bump));
      bimg.data[idx] = bv;
      bimg.data[idx + 1] = bv;
      bimg.data[idx + 2] = bv;
      bimg.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  bctx.putImageData(bimg, 0, 0);
  return {
    map: configureTexture(c, 1, 1, true),
    bumpMap: configureTexture(bc, 1, 1, false),
  };
}

/**
 * Generates carved rustic wood grain & horizontally ringed date-palm bark textures.
 */
function createWoodTexture(baseHex: string, palmRings = false): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const base = new THREE.Color(baseHex);
  const img = ctx.createImageData(size, size);
  const bimg = bctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let tone: number;
      let bump: number;
      if (palmRings) {
        const ring = Math.sin((y / size) * Math.PI * 16 + Math.sin(x * 0.08) * 0.5) * 0.5 + 0.5;
        const bark = fbm(x * 0.12, y * 0.04, 2);
        tone = 0.72 + ring * 0.34 + (bark - 0.5) * 0.16;
        bump = 85 + ring * 115 + (bark - 0.5) * 40;
      } else {
        const streak = fbm(x * 0.22, y * 0.03, 3);
        const grain = Math.sin(x * 0.45 + streak * 5) * 0.5 + 0.5;
        tone = 0.76 + streak * 0.28 + (grain - 0.5) * 0.14;
        bump = 115 + (streak - 0.5) * 80 + (grain - 0.5) * 45;
      }
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.max(0, Math.min(255, base.r * 255 * tone));
      img.data[idx + 1] = Math.max(0, Math.min(255, base.g * 255 * tone));
      img.data[idx + 2] = Math.max(0, Math.min(255, base.b * 255 * tone));
      img.data[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, bump));
      bimg.data[idx] = bv;
      bimg.data[idx + 1] = bv;
      bimg.data[idx + 2] = bv;
      bimg.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bctx.putImageData(bimg, 0, 0);
  return {
    map: configureTexture(c, 1, 2, true),
    bumpMap: configureTexture(bc, 1, 2, false),
  };
}

/**
 * Generates subtle ribbed olive-green palm frond texture.
 */
function createPalmFrondTexture(baseHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  const base = new THREE.Color(baseHex);
  const tip = base.clone().lerp(new THREE.Color("#a8b85c"), 0.28);
  const stem = base.clone().multiplyScalar(0.76);

  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, `#${stem.getHexString()}`);
  grad.addColorStop(0.55, `#${base.getHexString()}`);
  grad.addColorStop(1, `#${tip.getHexString()}`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  // Diagonal palm leaflet ribs
  ctx.strokeStyle = "rgba(42, 60, 20, 0.22)";
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 14) {
    ctx.beginPath();
    ctx.moveTo(64, y);
    ctx.lineTo(0, y - 22);
    ctx.moveTo(64, y);
    ctx.lineTo(128, y - 22);
    ctx.stroke();
  }
  // Center spine rib
  ctx.strokeStyle = "rgba(182, 194, 110, 0.35)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 0);
  ctx.lineTo(64, 256);
  ctx.stroke();

  return configureTexture(c, 1, 1, true);
}

function createWaterCausticsTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = "#3f878f";
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 42; i++) {
    const x = hash2(i, 1.3) * 256;
    const y = hash2(i, 4.7) * 256;
    const rx = 18 + hash2(i, 8.2) * 34;
    const ry = 6 + hash2(i, 2.9) * 14;
    ctx.strokeStyle = i % 3 === 0 ? "rgba(220, 245, 240, 0.32)" : "rgba(116, 194, 198, 0.24)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (let y = 0; y < 256; y += 14) {
    ctx.strokeStyle = "rgba(232, 248, 242, 0.16)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const wy = y + Math.sin((x / 256) * Math.PI * 4 + y) * 3.2;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  return configureTexture(c, 3, 14, true);
}

function createTapestryTexture(primary: string, stripe1: string, stripe2: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = stripe1;
    ctx.fillRect(0, y, 256, 6);
    ctx.fillStyle = stripe2;
    ctx.fillRect(0, y + 9, 256, 3);
  }
  ctx.fillStyle = "rgba(255,245,220,0.09)";
  for (let i = 0; i < 256; i += 4) {
    ctx.fillRect(i, 0, 1, 256);
  }
  return configureTexture(c, 1, 1, true);
}

function createMetalTexture(base: string, shine: string, dark: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, shine);
  grad.addColorStop(0.5, base);
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,245,210,0.18)" : "rgba(40,22,8,0.16)";
    ctx.beginPath();
    ctx.arc(hash2(i, 9) * 128, hash2(i, 12) * 128, 4 + hash2(i, 3) * 6, 0, Math.PI * 2);
    ctx.fill();
  }
  return configureTexture(c, 1, 1, true);
}

function createSoftShadowDecalTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, "rgba(62, 44, 24, 0.44)");
  grad.addColorStop(0.62, "rgba(62, 44, 24, 0.2)");
  grad.addColorStop(1, "rgba(62, 44, 24, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createGlowRingTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(64, 64, 48, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.32)";
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(64, 64, 48, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createParticleTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.4, "rgba(255,244,200,0.65)");
  grad.addColorStop(1, "rgba(255,244,200,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createDustPuffTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, "rgba(244, 228, 194, 0.85)");
  grad.addColorStop(0.55, "rgba(218, 192, 146, 0.45)");
  grad.addColorStop(1, "rgba(218, 192, 146, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSlashArcTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.save();
  ctx.translate(128, 128);

  for (let pass = 0; pass < 3; pass++) {
    const startA = -Math.PI * 0.72;
    const endA = Math.PI * 0.35;
    const steps = 36;
    for (let i = 0; i < steps; i++) {
      const f0 = i / steps;
      const f1 = (i + 1) / steps;
      const a0 = startA + (endA - startA) * f0;
      const a1 = startA + (endA - startA) * f1;
      const taper = Math.sin(f0 * Math.PI);
      const width = (pass === 0 ? 28 : pass === 1 ? 14 : 6) * taper * (0.4 + f0 * 0.8);
      const alpha = (pass === 0 ? 0.25 : pass === 1 ? 0.58 : 0.95) * taper * f0;
      ctx.strokeStyle =
        pass === 2
          ? `rgba(255, 252, 230, ${alpha})`
          : `rgba(255, 212, 110, ${alpha})`;
      ctx.lineWidth = Math.max(1, width);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, 92 - pass * 2, a0, a1);
      ctx.stroke();
    }
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp stylized low-poly character face texture aligned to our faceted head mesh.
 * Front (+Z) maps to U=0.25 (x=64 on 256px width) matching Three.js spherical UV layout.
 */
function createFacetedFaceTexture(skinHex: string, beardHex?: string, fierce = false): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  const base = new THREE.Color(skinHex);
  const shadow = base.clone().multiplyScalar(0.84);
  const highlight = base.clone().lerp(new THREE.Color("#f8e4c8"), 0.18);

  const bg = ctx.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, `#${highlight.getHexString()}`);
  bg.addColorStop(0.62, `#${base.getHexString()}`);
  bg.addColorStop(1, `#${shadow.getHexString()}`);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);

  // Front face center at u=0.25 -> x=64 (midline y=64 on SphereGeometry)
  const fx = 64;
  const fy = 63;

  // Warm angular cheek & nose bridge shading
  ctx.fillStyle = "rgba(128, 74, 44, 0.18)";
  ctx.fillRect(fx - 3, fy - 2, 6, 13);
  for (const sx of [-16, 16]) {
    ctx.fillStyle = "rgba(154, 86, 54, 0.14)";
    ctx.fillRect(fx + sx - 5, fy + 5, 10, 7);
  }

  // Crisp heroic stylized low-poly eyes & strong angular eyebrows (well below keffiyeh!)
  for (const dir of [-1, 1]) {
    const ex = fx + dir * 12.5;
    const ey = fy + 1.5;

    // Subtle brow-socket shadow plane
    ctx.fillStyle = "rgba(92, 52, 30, 0.24)";
    ctx.fillRect(ex - 6.5, ey - 4.2, 13, 6.8);

    // Clean stylized almond sclera
    ctx.fillStyle = "#f4ece0";
    ctx.beginPath();
    ctx.ellipse(ex, ey, 4.7, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dark expressive iris & pupil
    ctx.fillStyle = fierce ? "#4a1b10" : "#241710";
    ctx.beginPath();
    ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ex + 0.85, ey - 0.65, 0.65, 0, Math.PI * 2);
    ctx.fill();

    // Upper eyelid line
    ctx.strokeStyle = "#2b1c14";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ex - 5, ey - 1.1);
    ctx.quadraticCurveTo(ex, ey - 3.3, ex + 5, ey - 1.1);
    ctx.stroke();

    // Bold chiseled horizontal eyebrow sitting right above eye socket
    ctx.fillStyle = beardHex || "#2e2018";
    ctx.beginPath();
    if (fierce) {
      ctx.moveTo(ex - dir * 6.5, ey - 3.8);
      ctx.lineTo(ex + dir * 6.5, ey - 7.6);
      ctx.lineTo(ex + dir * 6.0, ey - 4.8);
      ctx.lineTo(ex - dir * 6.0, ey - 1.8);
    } else {
      ctx.moveTo(ex - dir * 6.2, ey - 5.6);
      ctx.lineTo(ex + dir * 2.4, ey - 6.4);
      ctx.lineTo(ex + dir * 6.4, ey - 4.8);
      ctx.lineTo(ex + dir * 5.8, ey - 2.8);
      ctx.lineTo(ex + dir * 2.0, ey - 4.4);
      ctx.lineTo(ex - dir * 5.8, ey - 3.5);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Full sculpted-look beard & mustache wrapping smoothly from sideburns across the jaw & chin!
  if (beardHex) {
    ctx.fillStyle = beardHex;
    ctx.beginPath();
    ctx.moveTo(fx - 28, fy - 1);
    ctx.lineTo(fx - 22, fy + 10);
    ctx.lineTo(fx - 12, fy + 14.5);
    ctx.lineTo(fx, fy + 12.2);
    ctx.lineTo(fx + 12, fy + 14.5);
    ctx.lineTo(fx + 22, fy + 10);
    ctx.lineTo(fx + 28, fy - 1);
    ctx.lineTo(fx + 30, fy + 30);
    ctx.lineTo(fx + 16, fy + 48);
    ctx.lineTo(fx - 16, fy + 48);
    ctx.lineTo(fx - 30, fy + 30);
    ctx.closePath();
    ctx.fill();

    // Subtle warm lip strip peeking naturally between mustache & chin beard
    ctx.fillStyle = "#b8795c";
    ctx.beginPath();
    ctx.ellipse(fx, fy + 19.2, 5.2, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#5c3322";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(fx - 4.6, fy + 19.2);
    ctx.lineTo(fx + 4.6, fy + 19.2);
    ctx.stroke();
  } else {
    ctx.strokeStyle = "#8a503c";
    ctx.lineWidth = 2.0;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(fx - 5.5, fy + 17.5);
    ctx.lineTo(fx + 5.5, fy + 17.5);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the luminous, warm sun-drenched desert oasis sky dome matching the reference image:
 * pale warm hazy desert sky fading seamlessly into warm sand-cream horizon haze.
 */
export function createAlbionSkyDome(): {
  skyGroup: THREE.Group;
  update: (t: number, centerX: number, centerZ: number) => void;
  dispose: () => void;
} {
  const skyGroup = new THREE.Group();

  const [c, ctx] = makeCanvas(64, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, "#cad6d0"); // Soft pale desert zenith
  grad.addColorStop(0.28, "#e0e3d5"); // Sun-bleached sky
  grad.addColorStop(0.48, "#efe9d6"); // Bright warm cream sky above horizon
  grad.addColorStop(0.56, "#e8dbc0"); // Warm desert dust haze
  grad.addColorStop(0.68, "#d8c29a"); // Sun-baked desert horizon bounce
  grad.addColorStop(1.0, "#bfa477");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  const skyTex = new THREE.CanvasTexture(c);
  skyTex.colorSpace = THREE.SRGBColorSpace;

  const domeGeo = new THREE.SphereGeometry(135, 24, 16);
  const domeMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  skyGroup.add(dome);

  // Subtle translucent sunlit desert high-altitude wisps (very soft, non-cartoon)
  const [cc, cctx] = makeCanvas(128, 64);
  cctx.clearRect(0, 0, 128, 64);
  const cg = cctx.createRadialGradient(64, 32, 4, 64, 32, 58);
  cg.addColorStop(0, "rgba(255, 250, 236, 0.38)");
  cg.addColorStop(0.6, "rgba(248, 240, 218, 0.16)");
  cg.addColorStop(1, "rgba(248, 240, 218, 0)");
  cctx.fillStyle = cg;
  cctx.beginPath();
  cctx.ellipse(64, 32, 58, 16, 0, 0, Math.PI * 2);
  cctx.fill();
  const cloudTex = new THREE.CanvasTexture(cc);
  cloudTex.colorSpace = THREE.SRGBColorSpace;

  const cloudRing = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    map: cloudTex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  const cloudGeo = new THREE.PlaneGeometry(34, 10);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const dist = 86 + (i % 3) * 10;
    const cloud = new THREE.Mesh(cloudGeo, cloudMat);
    cloud.position.set(Math.cos(a) * dist, 28 + (i % 3) * 6, Math.sin(a) * dist);
    cloud.lookAt(0, 22, 0);
    cloudRing.add(cloud);
  }
  skyGroup.add(cloudRing);

  return {
    skyGroup,
    update: (t: number, centerX: number, centerZ: number) => {
      skyGroup.position.set(centerX, 0, centerZ);
      cloudRing.rotation.y = t * 0.005;
    },
    dispose: () => {
      domeGeo.dispose();
      domeMat.dispose();
      skyTex.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      cloudTex.dispose();
    },
  };
}

export function createAlbionMaterialPack(): AlbionMaterialPack {
  const terrainTexture = createDesertTerrainTexture();
  const terrainBumpTexture = createDesertTerrainBumpTexture();
  const waterTexture = createWaterCausticsTexture();
  const shadowDecalTex = createSoftShadowDecalTexture();
  const glowRingTex = createGlowRingTexture();
  const particleTex = createParticleTexture();
  const dustPuffTex = createDustPuffTexture();
  const slashArcTex = createSlashArcTexture();

  // Bespoke desert faceted PBR texture sets (calibrated true albedo — no double-darkening!)
  const hexScale = createHexScaleArmorTextures(false);
  const gildedHexScale = createHexScaleArmorTextures(true);
  const linen = createWovenLinenTextures();
  const leather = createWornLeatherTextures("#8f623d");
  const darkLeather = createWornLeatherTextures("#664730");
  const pouch = createWornLeatherTextures("#9e9684");
  const bedroll = createBedrollTextures();
  const bronze = createHammeredBronzeTextures();
  const flagstone = createDesertSandstoneTextures("#ddd4c0", false);
  const adobe = createDesertSandstoneTextures("#dac6a4", false);
  const ruinStone = createDesertSandstoneTextures("#ccb895", true);
  const wellStone = createDesertSandstoneTextures("#b8ab94", true);
  const duneTex = createDesertSandstoneTextures("#d6be92", false);
  const wood = createWoodTexture("#ad8050", false);
  const palmBark = createWoodTexture("#ab845a", true);
  const palmFrondTex = createPalmFrondTexture("#6e883e");
  const palmFrondDarkTex = createPalmFrondTexture("#4e692c");
  const crimsonSashTex = createStripedSashTexture("#8f3b2e");
  const blueSashTex = createStripedSashTexture("#45698c");
  const bedouinTex = createTapestryTexture("#7d5f43", "#a86d40", "#59412d");
  const ironTex = createMetalTexture("#99a6b0", "#d4dfe8", "#58626b");

  const textures: THREE.Texture[] = [
    terrainTexture,
    terrainBumpTexture,
    waterTexture,
    hexScale.map,
    hexScale.bumpMap,
    gildedHexScale.map,
    gildedHexScale.bumpMap,
    linen.map,
    linen.bumpMap,
    leather.map,
    leather.bumpMap,
    darkLeather.map,
    darkLeather.bumpMap,
    pouch.map,
    pouch.bumpMap,
    bedroll.bodyMap,
    bedroll.endMap,
    bronze.map,
    bronze.bumpMap,
    flagstone.map,
    flagstone.bumpMap,
    adobe.map,
    adobe.bumpMap,
    ruinStone.map,
    ruinStone.bumpMap,
    wellStone.map,
    wellStone.bumpMap,
    duneTex.map,
    duneTex.bumpMap,
    wood.map,
    wood.bumpMap,
    palmBark.map,
    palmBark.bumpMap,
    palmFrondTex,
    palmFrondDarkTex,
    crimsonSashTex,
    blueSashTex,
    bedouinTex,
    ironTex,
    shadowDecalTex,
    glowRingTex,
    particleTex,
    dustPuffTex,
    slashArcTex,
  ];

  // ALL world & character materials use crisp flatShading: true + true-albedo textures!
  const barkMat = new THREE.MeshStandardMaterial({
    map: wood.map,
    bumpMap: wood.bumpMap,
    bumpScale: 0.04,
    color: "#ffffff",
    roughness: 0.88,
    metalness: 0.02,
    flatShading: true,
  });
  const cedarBarkMat = new THREE.MeshStandardMaterial({
    map: wood.map,
    bumpMap: wood.bumpMap,
    bumpScale: 0.04,
    color: "#ebc2a4",
    roughness: 0.86,
    metalness: 0.02,
    flatShading: true,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: ruinStone.map,
    bumpMap: ruinStone.bumpMap,
    bumpScale: 0.04,
    color: "#e6d8be",
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });
  const sandstoneWallMat = new THREE.MeshStandardMaterial({
    map: adobe.map,
    bumpMap: adobe.bumpMap,
    bumpScale: 0.032,
    color: "#ebe0c8",
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });
  const mesaRockMat = new THREE.MeshStandardMaterial({
    map: duneTex.map,
    bumpMap: duneTex.bumpMap,
    bumpScale: 0.045,
    color: "#d9b489",
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const linenMat = new THREE.MeshStandardMaterial({
    map: linen.map,
    bumpMap: linen.bumpMap,
    bumpScale: 0.024,
    color: "#ece2cd",
    roughness: 0.9,
    metalness: 0.01,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const crimsonTapestryMat = new THREE.MeshStandardMaterial({
    map: crimsonSashTex,
    bumpMap: linen.bumpMap,
    bumpScale: 0.024,
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const royalBlueTapestryMat = new THREE.MeshStandardMaterial({
    map: blueSashTex,
    bumpMap: linen.bumpMap,
    bumpScale: 0.024,
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const bedouinTentMat = new THREE.MeshStandardMaterial({
    map: bedouinTex,
    bumpMap: linen.bumpMap,
    bumpScale: 0.026,
    roughness: 0.9,
    metalness: 0.01,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    map: bronze.map,
    bumpMap: bronze.bumpMap,
    bumpScale: 0.032,
    color: "#deb162",
    roughness: 0.34,
    metalness: 0.54,
    flatShading: true,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    map: bronze.map,
    bumpMap: bronze.bumpMap,
    bumpScale: 0.025,
    color: "#f7d478",
    roughness: 0.26,
    metalness: 0.65,
    flatShading: true,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    map: ironTex,
    bumpMap: bronze.bumpMap,
    bumpScale: 0.025,
    roughness: 0.34,
    metalness: 0.62,
    flatShading: true,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    map: wood.map,
    bumpMap: wood.bumpMap,
    bumpScale: 0.032,
    color: "#e6d2bc",
    roughness: 0.84,
    metalness: 0.02,
    flatShading: true,
  });
  const terracottaClayMat = new THREE.MeshStandardMaterial({
    color: "#c76c48",
    bumpMap: adobe.bumpMap,
    bumpScale: 0.02,
    roughness: 0.72,
    metalness: 0.04,
    flatShading: true,
  });

  // Specialist desert low-poly materials calibrated against reference sunlight!
  const scaleArmorMat = new THREE.MeshStandardMaterial({
    map: hexScale.map,
    bumpMap: hexScale.bumpMap,
    bumpScale: 0.05,
    color: "#f2d294",
    roughness: 0.34,
    metalness: 0.48,
    flatShading: true,
  });
  const gildedScaleArmorMat = new THREE.MeshStandardMaterial({
    map: gildedHexScale.map,
    bumpMap: gildedHexScale.bumpMap,
    bumpScale: 0.055,
    color: "#ffde8a",
    roughness: 0.26,
    metalness: 0.6,
    flatShading: true,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    map: leather.map,
    bumpMap: leather.bumpMap,
    bumpScale: 0.025,
    color: "#ffffff",
    roughness: 0.8,
    metalness: 0.04,
    flatShading: true,
  });
  const darkLeatherMat = new THREE.MeshStandardMaterial({
    map: darkLeather.map,
    bumpMap: darkLeather.bumpMap,
    bumpScale: 0.025,
    color: "#ffffff",
    roughness: 0.84,
    metalness: 0.03,
    flatShading: true,
  });
  const pouchMat = new THREE.MeshStandardMaterial({
    map: pouch.map,
    bumpMap: pouch.bumpMap,
    bumpScale: 0.025,
    color: "#ffffff",
    roughness: 0.88,
    metalness: 0.02,
    flatShading: true,
  });
  const bedrollMat = new THREE.MeshStandardMaterial({
    map: bedroll.bodyMap,
    bumpMap: linen.bumpMap,
    bumpScale: 0.03,
    color: "#f2ebd9",
    roughness: 0.92,
    metalness: 0.01,
    flatShading: true,
  });
  const bedrollEndMat = new THREE.MeshStandardMaterial({
    map: bedroll.endMap,
    color: "#f2ebd9",
    roughness: 0.92,
    metalness: 0.01,
    flatShading: true,
  });
  const flagstoneMat = new THREE.MeshStandardMaterial({
    map: flagstone.map,
    bumpMap: flagstone.bumpMap,
    bumpScale: 0.024,
    color: "#ffffff",
    roughness: 0.9,
    metalness: 0.01,
    flatShading: true,
  });
  const adobeMat = new THREE.MeshStandardMaterial({
    map: adobe.map,
    bumpMap: adobe.bumpMap,
    bumpScale: 0.03,
    color: "#ffffff",
    roughness: 0.92,
    metalness: 0.01,
    flatShading: true,
  });
  const ruinStoneMat = new THREE.MeshStandardMaterial({
    map: ruinStone.map,
    bumpMap: ruinStone.bumpMap,
    bumpScale: 0.042,
    color: "#ffffff",
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const wellStoneMat = new THREE.MeshStandardMaterial({
    map: wellStone.map,
    bumpMap: wellStone.bumpMap,
    bumpScale: 0.048,
    color: "#ffffff",
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const palmTrunkMat = new THREE.MeshStandardMaterial({
    map: palmBark.map,
    bumpMap: palmBark.bumpMap,
    bumpScale: 0.045,
    color: "#ffffff",
    roughness: 0.88,
    metalness: 0.01,
    flatShading: true,
  });
  const palmFrondMat = new THREE.MeshStandardMaterial({
    map: palmFrondTex,
    roughness: 0.8,
    metalness: 0.02,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const palmFrondDarkMat = new THREE.MeshStandardMaterial({
    map: palmFrondDarkTex,
    roughness: 0.84,
    metalness: 0.02,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const duneMat = new THREE.MeshStandardMaterial({
    map: duneTex.map,
    bumpMap: duneTex.bumpMap,
    bumpScale: 0.022,
    color: "#e6d1a8",
    roughness: 0.94,
    metalness: 0.01,
    flatShading: true,
  });
  const shieldBronzeMat = new THREE.MeshStandardMaterial({
    map: bronze.map,
    bumpMap: bronze.bumpMap,
    bumpScale: 0.036,
    color: "#e2b668",
    roughness: 0.34,
    metalness: 0.52,
    flatShading: true,
  });
  const crookWoodMat = new THREE.MeshStandardMaterial({
    map: wood.map,
    bumpMap: wood.bumpMap,
    bumpScale: 0.028,
    color: "#ffffff",
    roughness: 0.8,
    metalness: 0.03,
    flatShading: true,
  });

  const faceCache = new Map<string, { mat: THREE.MeshStandardMaterial; tex: THREE.CanvasTexture }>();
  const getFaceMaterial = (skinHex: string, beardHex?: string, fierce = false) => {
    const key = `${skinHex}|${beardHex || ""}|${fierce ? 1 : 0}`;
    const cached = faceCache.get(key);
    if (cached) return cached.mat;
    const tex = createFacetedFaceTexture(skinHex, beardHex, fierce);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.76,
      metalness: 0.02,
      flatShading: true,
    });
    faceCache.set(key, { mat, tex });
    return mat;
  };

  const linenCache = new Map<string, THREE.MeshStandardMaterial>();
  const getWovenLinenMaterial = (tintHex: string) => {
    const key = tintHex.toLowerCase();
    const cached = linenCache.get(key);
    if (cached) return cached;
    const mat = new THREE.MeshStandardMaterial({
      map: linen.map,
      bumpMap: linen.bumpMap,
      bumpScale: 0.024,
      color: tintHex,
      roughness: 0.88,
      metalness: 0.01,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    linenCache.set(key, mat);
    return mat;
  };

  const sashCache = new Map<string, { mat: THREE.MeshStandardMaterial; tex: THREE.CanvasTexture }>();
  const getStripedSashMaterial = (primaryHex: string) => {
    const key = primaryHex.toLowerCase();
    const cached = sashCache.get(key);
    if (cached) return cached.mat;
    const tex = createStripedSashTexture(primaryHex);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      bumpMap: linen.bumpMap,
      bumpScale: 0.022,
      roughness: 0.86,
      metalness: 0.02,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    sashCache.set(key, { mat, tex });
    return mat;
  };

  const materials = [
    barkMat,
    cedarBarkMat,
    stoneMat,
    sandstoneWallMat,
    mesaRockMat,
    linenMat,
    crimsonTapestryMat,
    royalBlueTapestryMat,
    bedouinTentMat,
    bronzeMat,
    goldMat,
    ironMat,
    darkWoodMat,
    terracottaClayMat,
    scaleArmorMat,
    gildedScaleArmorMat,
    leatherMat,
    darkLeatherMat,
    pouchMat,
    bedrollMat,
    bedrollEndMat,
    flagstoneMat,
    adobeMat,
    ruinStoneMat,
    wellStoneMat,
    palmTrunkMat,
    palmFrondMat,
    palmFrondDarkMat,
    duneMat,
    shieldBronzeMat,
    crookWoodMat,
  ];

  return {
    terrainTexture,
    terrainBumpTexture,
    waterTexture,
    tunicTex: linen.map,
    barkMat,
    cedarBarkMat,
    stoneMat,
    sandstoneWallMat,
    mesaRockMat,
    linenMat,
    crimsonTapestryMat,
    royalBlueTapestryMat,
    bedouinTentMat,
    bronzeMat,
    goldMat,
    ironMat,
    darkWoodMat,
    terracottaClayMat,
    scaleArmorMat,
    gildedScaleArmorMat,
    leatherMat,
    darkLeatherMat,
    pouchMat,
    bedrollMat,
    bedrollEndMat,
    flagstoneMat,
    adobeMat,
    ruinStoneMat,
    wellStoneMat,
    palmTrunkMat,
    palmFrondMat,
    palmFrondDarkMat,
    duneMat,
    shieldBronzeMat,
    crookWoodMat,
    shadowDecalTex,
    glowRingTex,
    particleTex,
    dustPuffTex,
    slashArcTex,
    getFaceMaterial,
    getWovenLinenMaterial,
    getStripedSashMaterial,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
      faceCache.forEach((f) => {
        f.tex.dispose();
        f.mat.dispose();
      });
      linenCache.forEach((m) => m.dispose());
      sashCache.forEach((s) => {
        s.tex.dispose();
        s.mat.dispose();
      });
    },
  };
}
