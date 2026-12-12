import * as THREE from "three";
import {
  getRiverCenterX,
  getTerrainAt,
  WORLD_SIZE,
} from "@/shared/worldData";

// Deterministic fast hash for rich painterly brushwork & stone tiling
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

function configureTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, isColor = true): THREE.CanvasTexture {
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
  shadowDecalTex: THREE.CanvasTexture;
  glowRingTex: THREE.CanvasTexture;
  particleTex: THREE.CanvasTexture;
  dustPuffTex: THREE.CanvasTexture;
  slashArcTex: THREE.CanvasTexture;
  getFaceMaterial: (skinHex: string, beardHex?: string, fierce?: boolean) => THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Generates a rich 1024x1024 hand-painted Albion-style world terrain texture:
 * painterly biome feathering, Shiloh limestone flagstones, cobbled caravan roads,
 * furrowed Jacob lentil fields, river shoreline foam, sunlit sand, and meadow blossoms.
 */
function createPaintedTerrainTexture(): THREE.CanvasTexture {
  const size = 1024;
  const [canvas, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const PALETTE: Record<string, [number, number, number]> = {
    grass: [148, 168, 84],
    grassLush: [118, 146, 68],
    grassDry: [184, 174, 102],
    sand: [222, 196, 138],
    wetSand: [172, 148, 98],
    foam: [224, 245, 248],
    road: [192, 168, 126],
    stone: [196, 184, 158],
    water: [52, 128, 148],
    quarry: [196, 126, 80],
    quarryDark: [152, 88, 54],
    farmland: [146, 110, 66],
  };

  for (let py = 0; py < size; py++) {
    const wz = (py / size) * WORLD_SIZE;
    for (let px = 0; px < size; px++) {
      const wx = (px / size) * WORLD_SIZE;

      const warpX = (fbm(wx * 0.28, wz * 0.28, 2) - 0.5) * 1.65;
      const warpZ = (fbm(wx * 0.28 + 17.3, wz * 0.28 + 9.1, 2) - 0.5) * 1.65;
      const kind = getTerrainAt(wx + warpX * 0.5, wz + warpZ * 0.5);
      const exactKind = getTerrainAt(wx, wz);

      const macroNoise = fbm(wx * 0.3, wz * 0.3, 3);
      const brush = fbm(wx * 2.2, wz * 2.2, 2);
      const fine = valueNoise(wx * 5.5, wz * 5.5);

      let r = 148;
      let g = 168;
      let b = 84;

      if (exactKind === "water") {
        const riverDist = Math.abs(wx - getRiverCenterX(wz));
        const edgeFoam = riverDist > 1.75 ? Math.min(1, (riverDist - 1.75) / 0.45) : 0;
        r = PALETTE.water[0] * (1 - edgeFoam * 0.4) + PALETTE.foam[0] * edgeFoam * 0.4;
        g = PALETTE.water[1] * (1 - edgeFoam * 0.4) + PALETTE.foam[1] * edgeFoam * 0.4;
        b = PALETTE.water[2] * (1 - edgeFoam * 0.4) + PALETTE.foam[2] * edgeFoam * 0.4;
      } else if (exactKind === "stone" && wx > 24 && wx < 40 && wz > 21 && wz < 37) {
        // Shiloh Courtyard warm dressed limestone flagstones with soft worn edges
        const tileU = wx * 1.3;
        const tileV = wz * 1.3;
        const row = Math.floor(tileV);
        const col = Math.floor(tileU + (row % 2) * 0.5);
        const fu = (tileU + (row % 2) * 0.5) - col;
        const fv = tileV - row;
        const edgeDist = Math.min(fu, 1 - fu, fv, 1 - fv);
        const seam = Math.max(0, 1 - edgeDist / 0.085);
        const tileTint = (hash2(col, row) - 0.5) * 20;
        [r, g, b] = PALETTE.stone;
        r += tileTint + (brush - 0.5) * 14 - seam * 38;
        g += tileTint * 0.94 + (brush - 0.5) * 12 - seam * 36;
        b += tileTint * 0.82 + (brush - 0.5) * 10 - seam * 31;

        const nearBorder =
          Math.abs(wx - 26.3) < 0.34 ||
          Math.abs(wx - 37.7) < 0.34 ||
          Math.abs(wz - 23.3) < 0.34 ||
          Math.abs(wz - 34.7) < 0.34;
        if (nearBorder) {
          r = 176 + (fine - 0.5) * 14;
          g = 148 + (fine - 0.5) * 12;
          b = 98 + (fine - 0.5) * 10;
        }
      } else if (exactKind === "road") {
        // Soft sun-worn Levant cobblestone path blended into sandy shoulders
        const cobU = wx * 1.85;
        const cobV = wz * 1.85;
        const cr = Math.floor(cobV);
        const cc = Math.floor(cobU + (cr % 2) * 0.45);
        const fx = (cobU + (cr % 2) * 0.45) - cc - 0.5;
        const fz = cobV - cr - 0.5;
        const d = Math.hypot(fx, fz);
        const stoneMask = Math.max(0, Math.min(1, (0.44 - d) / 0.1));
        const vary = (hash2(cc, cr) - 0.5) * 24;
        const mortarR = 152 + (brush - 0.5) * 14;
        const mortarG = 130 + (brush - 0.5) * 12;
        const mortarB = 94 + (brush - 0.5) * 10;
        r = mortarR * (1 - stoneMask) + (PALETTE.road[0] + vary) * stoneMask;
        g = mortarG * (1 - stoneMask) + (PALETTE.road[1] + vary * 0.9) * stoneMask;
        b = mortarB * (1 - stoneMask) + (PALETTE.road[2] + vary * 0.8) * stoneMask;
      } else if (kind === "farmland") {
        const furrow = Math.sin(wz * 5.2 + Math.sin(wx * 0.8) * 0.7) * 0.5 + 0.5;
        r = PALETTE.farmland[0] - 18 + furrow * 28 + (brush - 0.5) * 16;
        g = PALETTE.farmland[1] - 15 + furrow * 22 + (brush - 0.5) * 14;
        b = PALETTE.farmland[2] - 10 + furrow * 15 + (brush - 0.5) * 10;
      } else if (kind === "quarry") {
        const strata = Math.sin(wx * 0.9 + wz * 1.2 + macroNoise * 4.5) * 0.5 + 0.5;
        r = PALETTE.quarryDark[0] + (PALETTE.quarry[0] - PALETTE.quarryDark[0]) * strata + (brush - 0.5) * 20;
        g = PALETTE.quarryDark[1] + (PALETTE.quarry[1] - PALETTE.quarryDark[1]) * strata + (brush - 0.5) * 16;
        b = PALETTE.quarryDark[2] + (PALETTE.quarry[2] - PALETTE.quarryDark[2]) * strata + (brush - 0.5) * 12;
      } else if (kind === "sand" || exactKind === "stone") {
        const ripple = Math.sin((wx + wz * 0.7) * 2.8 + macroNoise * 3) * 6.5;
        const riverDist = Math.abs(wx - getRiverCenterX(wz));
        const wet = riverDist < 3.6 ? Math.max(0, 1 - (riverDist - 2.0) / 1.6) : 0;
        r = PALETTE.sand[0] * (1 - wet) + PALETTE.wetSand[0] * wet + ripple + (brush - 0.5) * 16;
        g = PALETTE.sand[1] * (1 - wet) + PALETTE.wetSand[1] * wet + ripple * 0.85 + (brush - 0.5) * 14;
        b = PALETTE.sand[2] * (1 - wet) + PALETTE.wetSand[2] * wet + ripple * 0.6 + (brush - 0.5) * 12;
      } else {
        // Multi-tone Albion savanna & olive meadow with painterly brush strokes
        const dryBlend = Math.max(0, Math.min(1, (macroNoise - 0.42) * 2.1));
        const lushBlend = Math.max(0, Math.min(1, (0.42 - macroNoise) * 2.0));
        r = PALETTE.grass[0] * (1 - dryBlend - lushBlend) + PALETTE.grassDry[0] * dryBlend + PALETTE.grassLush[0] * lushBlend + (brush - 0.5) * 20;
        g = PALETTE.grass[1] * (1 - dryBlend - lushBlend) + PALETTE.grassDry[1] * dryBlend + PALETTE.grassLush[1] * lushBlend + (brush - 0.5) * 18;
        b = PALETTE.grass[2] * (1 - dryBlend - lushBlend) + PALETTE.grassDry[2] * dryBlend + PALETTE.grassLush[2] * lushBlend + (brush - 0.5) * 12;

        // Subtle sunlit wildflower flecks
        if (fine > 0.965 && macroNoise < 0.52) {
          r += 42;
          g += 32;
          b -= 8;
        }
      }

      // Soft warm ambient occlusion around perimeter canyon rim
      const edgeFade = Math.min(wx, WORLD_SIZE - wx, wz, WORLD_SIZE - wz);
      if (edgeFade < 5.2) {
        const ao = 0.68 + 0.32 * Math.max(0, edgeFade / 5.2);
        r *= ao;
        g *= ao * 0.98;
        b *= ao * 0.94;
      }

      const idx = (py * size + px) * 4;
      data[idx] = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, g));
      data[idx + 2] = Math.max(0, Math.min(255, b));
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  // Hand-painted decorative Shiloh Courtyard sunburst mosaic (32, 29)
  const cx = (32 / WORLD_SIZE) * size;
  const cy = (29 / WORLD_SIZE) * size;
  ctx.save();
  ctx.translate(cx, cy);
  const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 44);
  grad.addColorStop(0, "rgba(232, 198, 120, 0.38)");
  grad.addColorStop(1, "rgba(232, 198, 120, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(181, 137, 56, 0.62)";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, 35, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(92, 70, 42, 0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = i % 2 === 0 ? "rgba(198, 152, 58, 0.48)" : "rgba(72, 114, 166, 0.38)";
    ctx.beginPath();
    ctx.moveTo(0, -33);
    ctx.lineTo(5, -14);
    ctx.lineTo(-5, -14);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tileable organic painterly micro-bump texture so close-up ground has rich brushwork & soil grain.
 */
function createTerrainBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Seamless toroidal noise via sin/cos wrapping
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const n =
        Math.sin(u * 3 + Math.cos(v * 2) * 1.4) * 0.25 +
        Math.cos(v * 4 + Math.sin(u * 3) * 1.2) * 0.25 +
        (valueNoise(x * 0.14, y * 0.14) - 0.5) * 0.6;
      const val = Math.max(0, Math.min(255, Math.round(128 + n * 75)));
      const idx = (y * size + x) * 4;
      img.data[idx] = val;
      img.data[idx + 1] = val;
      img.data[idx + 2] = val;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(c, 22, 22, false);
}

function createWaterCausticsTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = "#2b89a8";
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 48; i++) {
    const x = hash2(i, 1.3) * 256;
    const y = hash2(i, 4.7) * 256;
    const rx = 18 + hash2(i, 8.2) * 34;
    const ry = 6 + hash2(i, 2.9) * 14;
    ctx.strokeStyle = i % 3 === 0 ? "rgba(205, 248, 255, 0.36)" : "rgba(104, 206, 232, 0.26)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (let y = 0; y < 256; y += 12) {
    ctx.strokeStyle = "rgba(225, 252, 255, 0.18)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const wy = y + Math.sin((x / 256) * Math.PI * 4 + y) * 3.5;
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
    ctx.fillRect(0, y + 8, 256, 3);
  }
  ctx.fillStyle = "rgba(255,255,255,0.08)";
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
  grad.addColorStop(0, "rgba(28, 18, 10, 0.48)");
  grad.addColorStop(0.62, "rgba(28, 18, 10, 0.22)");
  grad.addColorStop(1, "rgba(28, 18, 10, 0)");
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
  grad.addColorStop(0, "rgba(246, 232, 200, 0.85)");
  grad.addColorStop(0.55, "rgba(222, 198, 152, 0.45)");
  grad.addColorStop(1, "rgba(222, 198, 152, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Stylized Albion/MOBA glowing crescent weapon slash arc texture.
 */
function createSlashArcTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.save();
  ctx.translate(128, 128);

  // Outer soft energy trail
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
 * Generates a smooth hand-painted character face texture mapped onto the front (+Z) of a SphereGeometry.
 * SphereGeometry maps U=0.25 to +Z (front face when standard rotation is used).
 */
function createPaintedFaceTexture(skinHex: string, beardHex?: string, fierce = false): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  const base = new THREE.Color(skinHex);
  const shadow = base.clone().multiplyScalar(0.8);
  const highlight = base.clone().lerp(new THREE.Color("#fff3df"), 0.22);

  // Smooth warm skin gradient (forehead sunlit -> jaw softly shaded)
  const bg = ctx.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, `#${highlight.getHexString()}`);
  bg.addColorStop(0.65, `#${base.getHexString()}`);
  bg.addColorStop(1, `#${shadow.getHexString()}`);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);

  // Front face center on Three.js SphereGeometry is at u = 0.25 -> x = 64
  const fx = 64;
  const fy = 62;

  // Soft warm rosy cheek shading (Albion painted skin vitality!)
  for (const sx of [-16, 16]) {
    const cg = ctx.createRadialGradient(fx + sx, fy + 10, 1, fx + sx, fy + 10, 11);
    cg.addColorStop(0, "rgba(196, 98, 72, 0.28)");
    cg.addColorStop(1, "rgba(196, 98, 72, 0)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(fx + sx, fy + 10, 11, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft brow ridge & nose bridge paint strokes
  ctx.fillStyle = "rgba(94, 54, 34, 0.22)";
  ctx.beginPath();
  ctx.ellipse(fx, fy + 4, 4, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive painted eyes (sclera, warm dark iris, catchlight sparkle!)
  for (const dir of [-1, 1]) {
    const ex = fx + dir * 11;
    const ey = fy - 2;

    // Upper eyelid shadow
    ctx.fillStyle = "rgba(56, 30, 18, 0.35)";
    ctx.beginPath();
    ctx.ellipse(ex, ey - 1, 6.2, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sclera
    ctx.fillStyle = "#faf3e6";
    ctx.beginPath();
    ctx.ellipse(ex, ey, 4.8, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris
    ctx.fillStyle = fierce ? "#5e2214" : "#3a2516";
    ctx.beginPath();
    ctx.arc(ex, ey + 0.3, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Pupil + crisp golden-hour catchlight
    ctx.fillStyle = "#140c08";
    ctx.beginPath();
    ctx.arc(ex, ey + 0.4, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ex + 1.1, ey - 0.8, 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Painted sculpted eyebrow
    ctx.strokeStyle = beardHex || "#382417";
    ctx.lineWidth = fierce ? 3.2 : 2.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (fierce) {
      ctx.moveTo(ex - dir * 5.5, ey - 5);
      ctx.lineTo(ex + dir * 5.5, ey - 8.5);
    } else {
      ctx.moveTo(ex - dir * 5, ey - 6.5);
      ctx.quadraticCurveTo(ex, ey - 9, ex + dir * 5.5, ey - 6);
    }
    ctx.stroke();
  }

  // Gentle nose tip highlight & subtle nostril shadow
  ctx.fillStyle = "rgba(255, 240, 215, 0.32)";
  ctx.beginPath();
  ctx.arc(fx, fy + 6, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(84, 48, 28, 0.35)";
  ctx.beginPath();
  ctx.ellipse(fx, fy + 9.2, 4.2, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Warm beard paint / mouth expression
  if (beardHex) {
    ctx.fillStyle = beardHex;
    ctx.beginPath();
    ctx.arc(fx, fy + 22, 22, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.lineTo(fx - 20, fy + 16);
    ctx.quadraticCurveTo(fx, fy + 12, fx + 20, fy + 16);
    ctx.closePath();
    ctx.fill();

    // Mustache
    ctx.strokeStyle = beardHex;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(fx - 10, fy + 17);
    ctx.quadraticCurveTo(fx, fy + 12.5, fx + 10, fy + 17);
    ctx.stroke();
  }

  // Mouth line
  ctx.strokeStyle = fierce ? "#4a1f16" : "#804334";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (fierce) {
    ctx.moveTo(fx - 7, fy + 19);
    ctx.quadraticCurveTo(fx, fy + 16, fx + 7, fy + 19);
  } else {
    ctx.moveTo(fx - 6, fy + 17.5);
    ctx.quadraticCurveTo(fx, fy + 20.5, fx + 6, fy + 17.5);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds an atmospheric golden-hour Albion Sky Dome with warm sunlit horizon gradient,
 * glowing sun halo, and soft slowly-drifting painted Levant clouds.
 */
export function createAlbionSkyDome(): {
  skyGroup: THREE.Group;
  update: (t: number, centerX: number, centerZ: number) => void;
  dispose: () => void;
} {
  const skyGroup = new THREE.Group();

  // Painted gradient sky sphere
  const [c, ctx] = makeCanvas(64, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, "#3b7ec2"); // Deep Mediterranean zenith
  grad.addColorStop(0.32, "#7ab8e3"); // Bright clear azure
  grad.addColorStop(0.50, "#e5e3cf"); // Soft sun-warmed haze
  grad.addColorStop(0.56, "#ffe8b8"); // Golden-hour Levant horizon glow
  grad.addColorStop(0.65, "#dfc99b"); // Desert horizon bounce
  grad.addColorStop(1.0, "#b89b6a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  const skyTex = new THREE.CanvasTexture(c);
  skyTex.colorSpace = THREE.SRGBColorSpace;

  const domeGeo = new THREE.SphereGeometry(125, 24, 16);
  const domeMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  skyGroup.add(dome);

  // Soft painted drifting clouds ring
  const [cc, cctx] = makeCanvas(128, 64);
  cctx.clearRect(0, 0, 128, 64);
  const puffs = [
    [40, 36, 22],
    [62, 28, 26],
    [86, 36, 20],
    [54, 40, 18],
    [76, 40, 18],
  ];
  for (const [px, py, pr] of puffs) {
    const cg = cctx.createRadialGradient(px, py - 4, 2, px, py, pr);
    cg.addColorStop(0, "rgba(255, 251, 240, 0.85)");
    cg.addColorStop(0.65, "rgba(255, 238, 204, 0.45)");
    cg.addColorStop(1, "rgba(255, 238, 204, 0)");
    cctx.fillStyle = cg;
    cctx.beginPath();
    cctx.arc(px, py, pr, 0, Math.PI * 2);
    cctx.fill();
  }
  const cloudTex = new THREE.CanvasTexture(cc);
  cloudTex.colorSpace = THREE.SRGBColorSpace;

  const cloudRing = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    map: cloudTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  const cloudGeo = new THREE.PlaneGeometry(24, 11);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const dist = 78 + (i % 3) * 10;
    const cloud = new THREE.Mesh(cloudGeo, cloudMat);
    cloud.position.set(Math.cos(a) * dist, 24 + (i % 4) * 5, Math.sin(a) * dist);
    cloud.lookAt(0, 20, 0);
    const s = 0.85 + (i % 3) * 0.35;
    cloud.scale.set(s, s, 1);
    cloudRing.add(cloud);
  }
  skyGroup.add(cloudRing);

  return {
    skyGroup,
    update: (t: number, centerX: number, centerZ: number) => {
      skyGroup.position.set(centerX, 0, centerZ);
      cloudRing.rotation.y = t * 0.008;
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
  const terrainTexture = createPaintedTerrainTexture();
  const terrainBumpTexture = createTerrainBumpTexture();
  const waterTexture = createWaterCausticsTexture();
  const shadowDecalTex = createSoftShadowDecalTexture();
  const glowRingTex = createGlowRingTexture();
  const particleTex = createParticleTexture();
  const dustPuffTex = createDustPuffTexture();
  const slashArcTex = createSlashArcTexture();

  // Load Nano Banana hand-painted Albion Online 512x512 seamless textures!
  const loader = new THREE.TextureLoader();
  const loadPainted = (url: string, repX = 1, repY = 1) => {
    const tex = loader.load(url);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX, repY);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  };

  const sandstoneTex = loadPainted("/art/textures/sandstone.jpg", 2, 2);
  const sandstoneWallTex = loadPainted("/art/textures/sandstone.jpg", 2, 1);
  const tapestryTex = loadPainted("/art/textures/tapestry.jpg", 1, 1);
  const canyonTex = loadPainted("/art/textures/canyon.jpg", 2, 2);
  const barkTex = loadPainted("/art/textures/bark.jpg", 1, 2);
  const bronzeTex = loadPainted("/art/textures/bronze.jpg", 1, 1);
  const tunicTex = loadPainted("/art/textures/tunic.jpg", 1, 1);
  const bedouinTex = createTapestryTexture("#5e4431", "#a36336", "#3d2a1c");
  const ironTex = createMetalTexture("#99a7b3", "#d4e0eb", "#56616b");

  const textures: THREE.Texture[] = [
    terrainTexture,
    terrainBumpTexture,
    waterTexture,
    sandstoneTex,
    sandstoneWallTex,
    tapestryTex,
    canyonTex,
    barkTex,
    bronzeTex,
    tunicTex,
    bedouinTex,
    ironTex,
    shadowDecalTex,
    glowRingTex,
    particleTex,
    dustPuffTex,
    slashArcTex,
  ];

  // Smooth sculpted materials with bumpMap surface relief (NO harsh flatShading!)
  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    bumpMap: barkTex,
    bumpScale: 0.06,
    roughness: 0.88,
    metalness: 0.02,
  });
  const cedarBarkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    bumpMap: barkTex,
    bumpScale: 0.055,
    color: "#c98b6b",
    roughness: 0.86,
    metalness: 0.02,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: sandstoneTex,
    bumpMap: sandstoneTex,
    bumpScale: 0.055,
    roughness: 0.86,
    metalness: 0.03,
  });
  const sandstoneWallMat = new THREE.MeshStandardMaterial({
    map: sandstoneWallTex,
    bumpMap: sandstoneWallTex,
    bumpScale: 0.06,
    color: "#f7eedb",
    roughness: 0.84,
    metalness: 0.03,
  });
  const mesaRockMat = new THREE.MeshStandardMaterial({
    map: canyonTex,
    bumpMap: canyonTex,
    bumpScale: 0.09,
    roughness: 0.9,
    metalness: 0.03,
  });
  const linenMat = new THREE.MeshStandardMaterial({
    map: tunicTex,
    bumpMap: tunicTex,
    bumpScale: 0.025,
    color: "#faf2e1",
    roughness: 0.84,
    metalness: 0.02,
  });
  const crimsonTapestryMat = new THREE.MeshStandardMaterial({
    map: tapestryTex,
    bumpMap: tapestryTex,
    bumpScale: 0.03,
    color: "#f2dad0",
    roughness: 0.78,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const royalBlueTapestryMat = new THREE.MeshStandardMaterial({
    map: tapestryTex,
    bumpMap: tapestryTex,
    bumpScale: 0.03,
    color: "#8eb5e8",
    roughness: 0.78,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const bedouinTentMat = new THREE.MeshStandardMaterial({
    map: bedouinTex,
    bumpMap: tunicTex,
    bumpScale: 0.03,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    map: bronzeTex,
    bumpMap: bronzeTex,
    bumpScale: 0.035,
    roughness: 0.34,
    metalness: 0.58,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    map: bronzeTex,
    bumpMap: bronzeTex,
    bumpScale: 0.025,
    color: "#ffe178",
    roughness: 0.24,
    metalness: 0.74,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    map: ironTex,
    bumpMap: ironTex,
    bumpScale: 0.03,
    roughness: 0.34,
    metalness: 0.64,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    bumpMap: barkTex,
    bumpScale: 0.04,
    color: "#8a6242",
    roughness: 0.86,
    metalness: 0.02,
  });
  const terracottaClayMat = new THREE.MeshStandardMaterial({
    color: "#c77045",
    bumpMap: sandstoneTex,
    bumpScale: 0.015,
    roughness: 0.72,
    metalness: 0.05,
  });

  const faceCache = new Map<string, { mat: THREE.MeshStandardMaterial; tex: THREE.CanvasTexture }>();
  const getFaceMaterial = (skinHex: string, beardHex?: string, fierce = false) => {
    const key = `${skinHex}|${beardHex || ""}|${fierce ? 1 : 0}`;
    const cached = faceCache.get(key);
    if (cached) return cached.mat;
    const tex = createPaintedFaceTexture(skinHex, beardHex, fierce);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.74,
      metalness: 0.02,
    });
    faceCache.set(key, { mat, tex });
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
  ];

  return {
    terrainTexture,
    terrainBumpTexture,
    waterTexture,
    tunicTex,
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
    shadowDecalTex,
    glowRingTex,
    particleTex,
    dustPuffTex,
    slashArcTex,
    getFaceMaterial,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
      faceCache.forEach((f) => {
        f.tex.dispose();
        f.mat.dispose();
      });
    },
  };
}
