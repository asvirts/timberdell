import * as THREE from "three";
import type { MonumentDef, WorldResourceDef } from "@/shared/types";
import { getRiverCenterX, getTerrainAt, getTerrainHeight, WORLD_SIZE } from "@/shared/worldData";
import type { AlbionMaterialPack } from "./albionTextures";
import { addContactShadow, createFacetedPolylineTube, facetedMat } from "./desertCharacters";

function seededRand(seed: number): number {
  const x = Math.sin(seed * 91.3458) * 47453.5453;
  return x - Math.floor(x);
}

/**
 * Sharp angular low-poly desert grass tuft geometry (4 faceted tapered blades per tuft)
 * matching the desert oasis tufts tucked around palm trunks, rocks, and ruins in the reference art!
 */
export function createCurvedGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const blades = [
    { angle: 0.15, lean: 0.22, h: 0.42, w: 0.068 },
    { angle: 1.72, lean: 0.26, h: 0.34, w: 0.058 },
    { angle: 3.35, lean: 0.2, h: 0.48, w: 0.064 },
    { angle: 4.95, lean: 0.24, h: 0.38, w: 0.056 },
  ];

  for (const b of blades) {
    const cx = Math.cos(b.angle);
    const cz = Math.sin(b.angle);
    const px = -cz;
    const pz = cx;

    // 3 angular segments -> sharp folded silhouette
    const p0x = 0, p0y = 0, p0z = 0;
    const p1x = cx * b.lean * 0.35, p1y = b.h * 0.52, p1z = cz * b.lean * 0.35;
    const p2x = cx * b.lean, p2y = b.h, p2z = cz * b.lean;

    positions.push(
      p0x - px * b.w, p0y, p0z - pz * b.w,
      p0x + px * b.w, p0y, p0z + pz * b.w,
      p1x - px * (b.w * 0.55), p1y, p1z - pz * (b.w * 0.55),
      p1x + px * (b.w * 0.55), p1y, p1z + pz * (b.w * 0.55),
      p2x, p2y, p2z
    );

    const a = vertOffset;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a + 2, a + 3, a + 4);
    vertOffset += 5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const nonIndexed = geo.toNonIndexed();
  geo.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

/**
 * Creates a crisp faceted angular low-poly foliage polyhedron (warm sunlit top -> olive shadow base)
 * for desert Acacia and Lebanon Cedar canopies.
 */
function createFacetedFoliageMesh(
  radius: number,
  topHex: string,
  midHex: string,
  bottomHex: string,
  squashY = 0.55,
  seed = 1
): THREE.Mesh {
  const baseGeo = new THREE.IcosahedronGeometry(radius, 1);
  const pos = baseGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    const wave =
      1 +
      Math.sin(angle * 3 + seed) * 0.12 +
      Math.cos(x * 2.4 - z * 2.2 + seed) * 0.09;
    x *= wave;
    y *= wave * squashY;
    z *= wave;
    pos.setXYZ(i, x, y, z);
  }
  const geo = baseGeo.toNonIndexed();
  baseGeo.dispose();

  const fPos = geo.attributes.position;
  const colors: number[] = [];
  const cTop = new THREE.Color(topHex);
  const cMid = new THREE.Color(midHex);
  const cBot = new THREE.Color(bottomHex);
  const tmp = new THREE.Color();

  for (let i = 0; i < fPos.count; i += 3) {
    const avgY = (fPos.getY(i) + fPos.getY(i + 1) + fPos.getY(i + 2)) / 3;
    const avgX = (fPos.getX(i) + fPos.getX(i + 1) + fPos.getX(i + 2)) / 3;
    const t = Math.max(0, Math.min(1, (avgY / (radius * squashY) + 1) * 0.5));
    const sunBias = Math.max(0, Math.min(1, t * 0.8 + (avgX / radius) * 0.14 + 0.1));
    if (sunBias > 0.5) {
      tmp.copy(cMid).lerp(cTop, (sunBias - 0.5) * 2);
    } else {
      tmp.copy(cBot).lerp(cMid, sunBias * 2);
    }
    for (let k = 0; k < 3; k++) colors.push(tmp.r, tmp.g, tmp.b);
  }

  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.02,
      flatShading: true,
    })
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a single folded, V-creased, angular low-poly Date Palm frond geometry
 * arching upward from the crown and drooping cleanly at the pointed tip!
 */
let cachedPalmFrondGeo: THREE.BufferGeometry | null = null;
function getPalmFrondGeometry(): THREE.BufferGeometry {
  if (cachedPalmFrondGeo) return cachedPalmFrondGeo;

  // Cross-sections along Z (0 -> 2.15m): center spine ridge raised slightly above left/right blade edges!
  const slices = [
    { z: 0.0, y: 0.0, w: 0.08, drop: 0.02 },
    { z: 0.42, y: 0.24, w: 0.26, drop: 0.09 },
    { z: 0.92, y: 0.32, w: 0.34, drop: 0.13 },
    { z: 1.42, y: 0.16, w: 0.27, drop: 0.12 },
    { z: 1.84, y: -0.16, w: 0.15, drop: 0.07 },
    { z: 2.18, y: -0.52, w: 0.01, drop: 0.01 },
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < slices.length; i++) {
    const s = slices[i];
    const v = i / (slices.length - 1);
    // Left edge, center raised V-spine, right edge
    positions.push(
      -s.w, s.y - s.drop, s.z,
      0, s.y, s.z,
      s.w, s.y - s.drop, s.z
    );
    uvs.push(0, v, 0.5, v, 1, v);
  }

  for (let i = 0; i < slices.length - 1; i++) {
    const r0 = i * 3;
    const r1 = (i + 1) * 3;
    // Left blade facet
    indices.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
    // Right blade facet
    indices.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const nonIndexed = geo.toNonIndexed();
  geo.dispose();
  nonIndexed.computeVertexNormals();
  cachedPalmFrondGeo = nonIndexed;
  return nonIndexed;
}

/**
 * Builds the signature low-poly Faceted Desert Date Palm Tree directly matching the reference artwork:
 * gracefully curved stacked octagonal bark-ring segments + lush layered V-folded angular palm fronds!
 */
export function buildDesertPalm(
  mats: AlbionMaterialPack,
  height = 4.6,
  seed = 1
): { group: THREE.Group; swayRoot: THREE.Group } {
  const group = new THREE.Group();
  addContactShadow(group, mats, 1.55);

  const swayRoot = new THREE.Group();
  group.add(swayRoot);

  const segCount = 9;
  const segH = (height * 0.84) / segCount;
  const leanDir = seededRand(seed * 7.1) * Math.PI * 2;
  const leanMag = 0.35 + seededRand(seed * 3.9) * 0.45;
  const dx = Math.cos(leanDir) * leanMag;
  const dz = Math.sin(leanDir) * leanMag;

  let topX = 0;
  let topY = 0;
  let topZ = 0;

  // Stacked slightly flared octagonal bark segments creating the iconic stepped ringed palm trunk!
  for (let i = 0; i < segCount; i++) {
    const t0 = i / segCount;
    const t1 = (i + 1) / segCount;
    const curve0 = Math.pow(t0, 1.45);
    const curve1 = Math.pow(t1, 1.45);

    const p0 = new THREE.Vector3(dx * curve0, t0 * height * 0.84, dz * curve0);
    const p1 = new THREE.Vector3(dx * curve1, t1 * height * 0.84, dz * curve1);
    const mid = p0.clone().add(p1).multiplyScalar(0.5);

    const rBot = (0.31 - t0 * 0.14) * (height / 4.6);
    const rTop = (0.34 - t1 * 0.14) * (height / 4.6); // Slight flare at top of each bark ring!
    const segGeo = new THREE.CylinderGeometry(rTop, rBot, segH * 1.08, 7);
    const segMesh = new THREE.Mesh(segGeo, mats.palmTrunkMat);
    segMesh.position.copy(mid);
    segMesh.rotation.y = i * 0.42 + seed;

    const dir = p1.clone().sub(p0).normalize();
    segMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    segMesh.castShadow = true;
    segMesh.receiveShadow = true;
    swayRoot.add(segMesh);

    if (i === segCount - 1) {
      topX = p1.x;
      topY = p1.y;
      topZ = p1.z;
    }
  }

  // Crown heart + date clusters + 2 tiers of folded angular palm fronds!
  const crown = new THREE.Group();
  crown.position.set(topX, topY, topZ);
  swayRoot.add(crown);

  const heart = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 * (height / 4.6), 0), mats.palmTrunkMat);
  crown.add(heart);

  // Small clusters of desert dates tucked under the fronds
  const dateMat = facetedMat("#a86e2e", { roughness: 0.78 });
  for (let d = 0; d < 3; d++) {
    const da = (d / 3) * Math.PI * 2 + seed;
    const cluster = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), dateMat);
    cluster.scale.set(0.8, 1.25, 0.8);
    cluster.position.set(Math.cos(da) * 0.24, -0.18, Math.sin(da) * 0.24);
    crown.add(cluster);
  }

  const frondGeo = getPalmFrondGeometry();
  const crownScale = height / 4.5;

  // Lower tier: 7 broad drooping fronds
  for (let f = 0; f < 7; f++) {
    const ang = (f / 7) * Math.PI * 2 + seededRand(seed + f * 2.1) * 0.25;
    const frond = new THREE.Mesh(frondGeo, f % 2 === 0 ? mats.palmFrondMat : mats.palmFrondDarkMat);
    frond.rotation.order = "YXZ";
    frond.rotation.y = ang;
    frond.rotation.x = 0.2 + seededRand(seed + f * 5.3) * 0.16;
    const sc = (0.94 + seededRand(seed + f * 8.1) * 0.22) * crownScale;
    frond.scale.set(sc, sc, sc);
    frond.castShadow = true;
    frond.receiveShadow = true;
    crown.add(frond);
  }

  // Upper tier: 5 sunlit arching upright fronds
  for (let f = 0; f < 5; f++) {
    const ang = (f / 5) * Math.PI * 2 + 0.35 + seededRand(seed + f * 4.7) * 0.2;
    const frond = new THREE.Mesh(frondGeo, mats.palmFrondMat);
    frond.rotation.order = "YXZ";
    frond.rotation.y = ang;
    frond.rotation.x = -0.34 + seededRand(seed + f * 6.2) * 0.14;
    frond.position.y = 0.12;
    const sc = (0.76 + seededRand(seed + f * 3.3) * 0.16) * crownScale;
    frond.scale.set(sc, sc, sc);
    frond.castShadow = true;
    crown.add(frond);
  }

  // Sparse angular desert grass tufts clustered around the palm base (exact reference touch!)
  const tuftGeo = createCurvedGrassTuftGeometry();
  const tuftMat = facetedMat("#738742", { roughness: 0.88, side: THREE.DoubleSide });
  for (let g = 0; g < 3; g++) {
    const ga = (g / 3) * Math.PI * 2 + seed * 1.9;
    const tuft = new THREE.Mesh(tuftGeo, tuftMat);
    tuft.position.set(Math.cos(ga) * 0.42, 0, Math.sin(ga) * 0.42);
    tuft.rotation.y = ga;
    tuft.scale.setScalar(0.85 + (g % 2) * 0.3);
    group.add(tuft);
  }

  return { group, swayRoot };
}

/**
 * Builds the authentic Desert Stone Well with rustic open timber crossbeam & hanging pulley
 * matching the right background of the reference image!
 */
export function buildDesertWell(mats: AlbionMaterialPack): THREE.Group {
  const well = new THREE.Group();
  addContactShadow(well, mats, 1.38);

  // Circular faceted coursed-stone masonry well wall (10-sided)
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.06, 0.86, 10), mats.wellStoneMat);
  wall.position.y = 0.43;
  wall.castShadow = true;
  wall.receiveShadow = true;
  well.add(wall);

  // Stepped pale sandstone coping rim ring (10-sided beveled blocks!)
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.02, 0.14, 10), mats.flagstoneMat);
  rim.position.y = 0.9;
  rim.castShadow = true;
  rim.receiveShadow = true;
  well.add(rim);

  // Inner dark stone shaft & cool oasis water
  const innerRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.76, 0.76, 0.16, 10),
    facetedMat("#3b352c", { roughness: 0.95 })
  );
  innerRim.position.y = 0.89;
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(0.74, 10),
    facetedMat("#3b7c85", { roughness: 0.25, metalness: 0.18 })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.76;
  well.add(innerRim, water);

  // Open rustic desert timber support posts, diagonal braces & crossbeam (NO European roof!)
  for (const sx of [-0.88, 0.88]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.95, 0.13), mats.crookWoodMat);
    post.position.set(sx, 1.48, 0);
    post.castShadow = true;
    well.add(post);

    // Angled brace strut
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.62, 0.09), mats.crookWoodMat);
    brace.position.set(sx * 0.72, 2.08, 0);
    brace.rotation.z = sx > 0 ? 0.65 : -0.65;
    brace.castShadow = true;
    well.add(brace);
  }

  // Horizontal top timber crossbeam overhanging slightly past both posts
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 0.14), mats.crookWoodMat);
  beam.position.set(0, 2.38, 0);
  beam.castShadow = true;
  well.add(beam);

  // Hanging iron pulley bracket + wooden wheel + taut vertical rope into the well!
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.12), mats.ironMat);
  bracket.position.set(0, 2.22, 0);
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 8), mats.crookWoodMat);
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(0, 2.08, 0);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.35, 5), mats.bedrollMat);
  rope.position.set(0, 1.38, 0);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 4, 8, Math.PI * 1.4), mats.ironMat);
  hook.position.set(0, 1.42, 0);
  well.add(bracket, wheel, rope, hook);

  // Small faceted wooden water bucket resting on the stone rim!
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.26, 7), mats.crookWoodMat);
  bucket.position.set(0.68, 1.09, 0.42);
  bucket.castShadow = true;
  const bucketBand = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.17, 0.04, 7), mats.ironMat);
  bucketBand.position.set(0.68, 1.15, 0.42);
  well.add(bucket, bucketBand);

  return well;
}

/**
 * Builds a flat-roofed sun-baked desert mudbrick adobe building with exposed wooden roof vigas,
 * recessed dark plank doorway, and weathered parapet (exact match to left background of reference!).
 */
function buildAdobeDwelling(
  mats: AlbionMaterialPack,
  width: number,
  height: number,
  depth: number
): THREE.Group {
  const grp = new THREE.Group();
  addContactShadow(grp, mats, Math.max(width, depth) * 0.72);

  // Main sun-baked adobe block
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mats.adobeMat);
  body.position.y = height * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  grp.add(body);

  // Slight stepped parapet rim around flat roof
  const parapetH = 0.28;
  const pThick = 0.24;
  const pFront = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, parapetH, pThick), mats.adobeMat);
  pFront.position.set(0, height + parapetH * 0.5, depth * 0.5 - pThick * 0.5);
  const pBack = pFront.clone();
  pBack.position.z = -depth * 0.5 + pThick * 0.5;
  const pLeft = new THREE.Mesh(new THREE.BoxGeometry(pThick, parapetH, depth), mats.adobeMat);
  pLeft.position.set(-width * 0.5 + pThick * 0.5, height + parapetH * 0.5, 0);
  const pRight = pLeft.clone();
  pRight.position.x = width * 0.5 - pThick * 0.5;
  grp.add(pFront, pBack, pLeft, pRight);

  // Protruding rustic wooden roof beam ends (vigas) along front facade
  const vigaCount = Math.max(3, Math.floor(width / 1.1));
  for (let i = 0; i < vigaCount; i++) {
    const vx = -width * 0.38 + (i / Math.max(1, vigaCount - 1)) * (width * 0.76);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, depth + 0.42, 6), mats.crookWoodMat);
    beam.rotation.x = Math.PI / 2;
    beam.position.set(vx, height - 0.16, 0);
    beam.castShadow = true;
    grp.add(beam);
  }

  // Recessed dark timber doorway + stone lintel on front (+Z) face
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.98, 0.22), mats.ruinStoneMat);
  doorFrame.position.set(0, 0.99, depth * 0.5 - 0.02);
  const doorWood = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 1.82, 0.12),
    facetedMat("#4a3423", { roughness: 0.9 })
  );
  doorWood.position.set(0, 0.91, depth * 0.5 + 0.04);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.18, 0.26), mats.crookWoodMat);
  lintel.position.set(0, 2.02, depth * 0.5 + 0.02);
  grp.add(doorFrame, doorWood, lintel);

  // Small recessed desert windows flanking doorway
  for (const wx of [-width * 0.3, width * 0.3]) {
    if (Math.abs(wx) < 0.95) continue;
    const win = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.62, 0.14),
      facetedMat("#3a2b1f", { roughness: 0.95 })
    );
    win.position.set(wx, height * 0.58, depth * 0.5 - 0.01);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.22), mats.flagstoneMat);
    sill.position.set(wx, height * 0.58 - 0.34, depth * 0.5 + 0.03);
    grp.add(win, sill);
  }

  return grp;
}

/**
 * Builds weathered crumbling low-poly sandstone ruin walls with jagged broken stepped tops
 * and fallen blocks at the base (exact match to the background ruins in the reference image!).
 */
function buildCrumblingRuinWall(
  mats: AlbionMaterialPack,
  length: number,
  maxHeight: number,
  seed: number
): THREE.Group {
  const grp = new THREE.Group();
  const cols = Math.max(3, Math.round(length / 0.85));
  const colW = length / cols;

  for (let i = 0; i < cols; i++) {
    // Taper down unevenly toward ends for organic ruined silhouette
    const edgeFactor = 1 - Math.abs((i + 0.5) / cols - 0.5) * 1.45;
    const h = Math.max(0.42, maxHeight * (0.45 + edgeFactor * 0.55) * (0.75 + seededRand(seed + i * 3.7) * 0.4));
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(colW * 1.02, h, 0.52 + (seededRand(seed + i * 9.1) - 0.5) * 0.08),
      i % 3 === 0 ? mats.adobeMat : mats.ruinStoneMat
    );
    block.position.set(-length * 0.5 + (i + 0.5) * colW, h * 0.5, 0);
    block.castShadow = true;
    block.receiveShadow = true;
    grp.add(block);
  }

  // Scattered fallen faceted sandstone blocks beside the ruin
  for (let r = 0; r < 3; r++) {
    const rubble = new THREE.Mesh(
      new THREE.BoxGeometry(0.45 + seededRand(seed + r * 5) * 0.25, 0.28, 0.36),
      mats.ruinStoneMat
    );
    rubble.position.set(
      (seededRand(seed + r * 7.3) - 0.5) * length * 0.9,
      0.13,
      (r % 2 === 0 ? 1 : -1) * (0.45 + seededRand(seed + r * 2.1) * 0.45)
    );
    rubble.rotation.y = seededRand(seed + r * 11.4) * Math.PI;
    rubble.castShadow = true;
    rubble.receiveShadow = true;
    grp.add(rubble);
  }

  return grp;
}

/**
 * Builds an angular beveled/chamfered sandstone paving slab geometry (for Shiloh Courtyard
 * flagstones & desert stepping-stone paths — matching the exact slabs under the hero's sandals!).
 */
function createChamferedSlabGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const w = 0.5;
  const d = 0.5;
  const ch = 0.08;
  shape.moveTo(-w + ch, -d);
  shape.lineTo(w - ch, -d);
  shape.lineTo(w, -d + ch);
  shape.lineTo(w, d - ch);
  shape.lineTo(w - ch, d);
  shape.lineTo(-w + ch, d);
  shape.lineTo(-w, d - ch);
  shape.lineTo(-w, -d + ch);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.04,
    bevelSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -0.02, 0);
  const nonIndexed = geo.toNonIndexed();
  geo.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

/**
 * Builds crisp faceted low-poly desert boulders!
 */
function createFacetedBoulderGeometry(radius: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(radius, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 0.86 + Math.sin(x * 3.8 + seed) * 0.14 + Math.cos(z * 3.1 - seed) * 0.12;
    pos.setXYZ(i, x * n, y * n * 0.72, z * n);
  }
  const nonIndexed = geo.toNonIndexed();
  geo.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

/**
 * Builds faceted low-poly gathering nodes (Desert Acacia Trees, Lebanon Cedars,
 * Timna Copper/Iron/Ophir Gold faceted ore boulders, Jordan Fishing eddies,
 * Lentil & Herb oasis beds, and Elah Brook smooth stones).
 */
export function buildAlbionResource(
  res: WorldResourceDef,
  mats: AlbionMaterialPack
): { group: THREE.Group; activePart: THREE.Object3D; depletedPart: THREE.Object3D; swayRoot?: THREE.Object3D } {
  const group = new THREE.Group();
  const y = getTerrainHeight(res.x, res.z);
  group.position.set(res.x, y, res.z);

  const activePart = new THREE.Group();
  const depletedPart = new THREE.Group();
  let swayRoot: THREE.Object3D | undefined;

  if (res.kind === "acacia_tree" || res.kind === "cedar_tree") {
    const isCedar = res.kind === "cedar_tree";
    const isRiversidePalm = !isCedar && Math.abs(res.x - getRiverCenterX(res.z)) < 9.5;
    addContactShadow(group, mats, isCedar ? 1.95 : 1.75);

    if (isRiversidePalm) {
      // Harvestable Oasis Date Palm right by the Jordan!
      const palm = buildDesertPalm(mats, 4.5, res.x * 3.1 + res.z);
      swayRoot = palm.swayRoot;
      activePart.add(palm.group);
    } else {
      const sway = new THREE.Group();
      swayRoot = sway;
      activePart.add(sway);

      const leanX = Math.sin(res.x * 1.7 + res.z) * 0.24;
      const leanZ = Math.cos(res.z * 1.3 + res.x) * 0.2;
      const bark = isCedar ? mats.cedarBarkMat : mats.barkMat;

      // Gnarled faceted polygonal trunk!
      const trunkPts = isCedar
        ? [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(leanX * 0.4, 1.1, leanZ * 0.4),
            new THREE.Vector3(leanX * 0.8, 2.3, leanZ * 0.7),
            new THREE.Vector3(leanX * 0.5, 3.3, leanZ * 0.5),
          ]
        : [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(leanX * 0.7, 0.8, leanZ * 0.6),
            new THREE.Vector3(leanX * 1.2, 1.6, leanZ * 0.9),
            new THREE.Vector3(leanX * 0.95, 2.15, leanZ * 0.65),
          ];
      const trunk = new THREE.Mesh(
        createFacetedPolylineTube(trunkPts, isCedar ? 0.4 : 0.3, isCedar ? 0.14 : 0.12, 6),
        bark
      );
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      sway.add(trunk);

      // Angular flared surface roots
      for (let r = 0; r < 4; r++) {
        const ang = (r / 4) * Math.PI * 2 + res.x * 0.8;
        const rootPts = [
          new THREE.Vector3(0, 0.42, 0),
          new THREE.Vector3(Math.cos(ang) * 0.34, 0.16, Math.sin(ang) * 0.34),
          new THREE.Vector3(Math.cos(ang) * 0.64, -0.04, Math.sin(ang) * 0.64),
        ];
        const rootMesh = new THREE.Mesh(createFacetedPolylineTube(rootPts, 0.14, 0.045, 5), bark);
        rootMesh.castShadow = true;
        sway.add(rootMesh);
      }

      if (isCedar) {
        // Multi-tiered crisp faceted Lebanon Cedar in warm sunlit desert sage-emerald tones!
        const tiers = [
          { y: 2.25, r: 1.72, sy: 0.38, ox: 0.1, oz: -0.08 },
          { y: 3.05, r: 1.38, sy: 0.42, ox: -0.1, oz: 0.1 },
          { y: 3.78, r: 1.0, sy: 0.48, ox: 0.06, oz: -0.05 },
          { y: 4.42, r: 0.62, sy: 0.56, ox: 0, oz: 0 },
        ];
        for (let ti = 0; ti < tiers.length; ti++) {
          const t = tiers[ti];
          const puff = createFacetedFoliageMesh(t.r, "#6f8f45", "#4c6b32", "#314820", t.sy, res.x + ti * 3.1);
          puff.position.set(leanX * 0.5 + t.ox, t.y, leanZ * 0.5 + t.oz);
          sway.add(puff);
        }
      } else {
        // Iconic flat-topped desert Acacia forked branches + faceted warm-olive umbrella canopies!
        const b1 = new THREE.Mesh(
          createFacetedPolylineTube(
            [
              new THREE.Vector3(leanX, 1.38, leanZ),
              new THREE.Vector3(leanX - 0.56, 1.88, leanZ + 0.18),
              new THREE.Vector3(leanX - 1.12, 2.2, leanZ + 0.34),
            ],
            0.12,
            0.055,
            5
          ),
          bark
        );
        b1.castShadow = true;
        const b2 = new THREE.Mesh(
          createFacetedPolylineTube(
            [
              new THREE.Vector3(leanX, 1.48, leanZ),
              new THREE.Vector3(leanX + 0.58, 1.94, leanZ - 0.18),
              new THREE.Vector3(leanX + 1.04, 2.26, leanZ - 0.36),
            ],
            0.11,
            0.05,
            5
          ),
          bark
        );
        b2.castShadow = true;
        sway.add(b1, b2);

        const mainCanopy = createFacetedFoliageMesh(1.48, "#93a84f", "#6a8238", "#445922", 0.32, res.x * 2.1);
        mainCanopy.position.set(leanX * 0.85, 2.42, leanZ * 0.65);
        const puffL = createFacetedFoliageMesh(1.02, "#9eb356", "#748c3c", "#4b6126", 0.34, res.z * 3.4);
        puffL.position.set(leanX - 0.98, 2.22, leanZ + 0.32);
        const puffR = createFacetedFoliageMesh(0.96, "#8fa349", "#657d34", "#3f5420", 0.34, res.x + res.z);
        puffR.position.set(leanX + 0.96, 2.28, leanZ - 0.34);
        sway.add(mainCanopy, puffL, puffR);
      }
    }

    // Faceted Tree Stump + Fresh Cut Wood Top
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.4, 0.46, 7), isCedar ? mats.cedarBarkMat : mats.barkMat);
    stump.position.y = 0.23;
    stump.castShadow = true;
    const cutTop = new THREE.Mesh(new THREE.CircleGeometry(0.25, 7), facetedMat("#dfc496"));
    cutTop.rotation.x = -Math.PI / 2;
    cutTop.position.y = 0.47;
    depletedPart.add(stump, cutTop);
  } else if (res.kind === "copper_rock" || res.kind === "iron_rock" || res.kind === "gold_rock") {
    addContactShadow(group, mats, 1.3);

    const boulderMat = res.kind === "copper_rock" ? mats.mesaRockMat : mats.ruinStoneMat;
    const mainBoulder = new THREE.Mesh(createFacetedBoulderGeometry(0.96, res.x + res.z), boulderMat);
    mainBoulder.position.y = 0.48;
    mainBoulder.scale.set(1.16, 0.92, 1.05);
    mainBoulder.castShadow = true;
    mainBoulder.receiveShadow = true;
    activePart.add(mainBoulder);

    const sideBoulder = new THREE.Mesh(createFacetedBoulderGeometry(0.58, res.x * 2.7), boulderMat);
    sideBoulder.position.set(0.64, 0.28, 0.34);
    sideBoulder.castShadow = true;
    activePart.add(sideBoulder);

    const oreMat =
      res.kind === "gold_rock"
        ? mats.goldMat
        : res.kind === "iron_rock"
          ? mats.ironMat
          : facetedMat("#44b89c", { emissive: "#1c5e4e", emissiveIntensity: 0.24, metalness: 0.56, roughness: 0.26 });

    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + 0.4;
      const crystal = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.16, 0.54, 5), oreMat);
      crystal.position.set(Math.cos(ang) * 0.56, 0.68 + (k % 2) * 0.18, Math.sin(ang) * 0.5);
      crystal.rotation.z = -Math.cos(ang) * 0.48;
      crystal.rotation.x = Math.sin(ang) * 0.48;
      crystal.castShadow = true;
      activePart.add(crystal);
    }

    const rubble = new THREE.Mesh(createFacetedBoulderGeometry(0.74, res.z * 3.1), facetedMat("#8f7e65"));
    rubble.position.y = 0.22;
    rubble.scale.set(1.2, 0.48, 1.1);
    depletedPart.add(rubble);
  } else if (res.kind === "fishing_spot") {
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(0.54, 0.78, 12),
      new THREE.MeshBasicMaterial({ color: "#d4f2ee", side: THREE.DoubleSide, transparent: true, opacity: 0.76 })
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = 0.14;
    const inner = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.36, 10),
      new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.16;
    const fishArc = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      facetedMat("#b8e4e8", { metalness: 0.42, roughness: 0.24 })
    );
    fishArc.scale.set(0.65, 1.4, 0.55);
    fishArc.rotation.z = Math.PI / 2.6;
    fishArc.position.y = 0.34;
    swayRoot = fishArc;
    activePart.add(outer, inner, fishArc);

    const quiet = outer.clone();
    quiet.scale.setScalar(0.5);
    depletedPart.add(quiet);
  } else if (res.kind === "lentil_patch" || res.kind === "herb_tuft") {
    addContactShadow(group, mats, 0.92);
    const isLentil = res.kind === "lentil_patch";
    const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.96, 0.14, 8), facetedMat("#8a6842"));
    bed.position.y = 0.07;
    bed.receiveShadow = true;
    activePart.add(bed);
    depletedPart.add(bed.clone());

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const dist = i === 0 ? 0 : 0.44;
      const bush = createFacetedFoliageMesh(
        0.31,
        isLentil ? "#d96b45" : "#87a852",
        isLentil ? "#b24c2e" : "#5e7d34",
        isLentil ? "#75301d" : "#3a5220",
        0.72,
        i * 2.3 + res.x
      );
      bush.position.set(Math.cos(ang) * dist, 0.28, Math.sin(ang) * dist);
      activePart.add(bush);
    }
  } else {
    // Faceted desert Elah Brook stones
    addContactShadow(group, mats, 0.8);
    for (let s = 0; s < 6; s++) {
      const ang = (s / 6) * Math.PI * 2;
      const pebble = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.18 + (s % 2) * 0.05, 0),
        facetedMat(s % 2 === 0 ? "#c4ba9f" : "#9c9380", { roughness: 0.56, metalness: 0.08 })
      );
      pebble.scale.set(1.25, 0.52, 1.0);
      pebble.position.set(Math.cos(ang) * 0.34, 0.12, Math.sin(ang) * 0.34);
      pebble.rotation.y = s * 1.1;
      pebble.castShadow = true;
      activePart.add(pebble);
    }
    const emptySand = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 8), facetedMat("#ccb484"));
    emptySand.position.y = 0.03;
    depletedPart.add(emptySand);
  }

  depletedPart.visible = false;
  group.add(activePart, depletedPart);
  return { group, activePart, depletedPart, swayRoot };
}

/**
 * Builds crisp faceted Old Testament monuments in warm desert sandstone, hammered bronze & gold.
 */
export function buildAlbionMonument(
  mon: MonumentDef,
  mats: AlbionMaterialPack
): { group: THREE.Group; animTargets: Array<{ kind: "flame" | "pillar" | "float"; mesh: THREE.Object3D }> } {
  const group = new THREE.Group();
  const y = getTerrainHeight(mon.x, mon.z);
  group.position.set(mon.x, y, mon.z);
  const animTargets: Array<{ kind: "flame" | "pillar" | "float"; mesh: THREE.Object3D }> = [];

  if (mon.kind === "altar") {
    addContactShadow(group, mats, 1.85);
    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 2.08, 0.24, 8), mats.flagstoneMat);
    step1.rotation.y = Math.PI / 8;
    step1.position.y = 0.12;
    step1.receiveShadow = true;
    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.72, 0.24, 8), mats.adobeMat);
    step2.rotation.y = Math.PI / 8;
    step2.position.y = 0.36;
    step2.receiveShadow = true;
    group.add(step1, step2);

    const altar = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.96, 1.82), mats.bronzeMat);
    altar.position.y = 0.96;
    altar.castShadow = true;
    group.add(altar);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.14, 1.98), mats.goldMat);
    trim.position.y = 1.42;
    group.add(trim);

    for (const cx of [-0.88, 0.88]) {
      for (const cz of [-0.88, 0.88]) {
        const hornPts = [
          new THREE.Vector3(cx * 0.92, 1.44, cz * 0.92),
          new THREE.Vector3(cx * 1.06, 1.66, cz * 1.06),
          new THREE.Vector3(cx * 1.0, 1.92, cz * 1.0),
        ];
        const horn = new THREE.Mesh(createFacetedPolylineTube(hornPts, 0.12, 0.03, 5), mats.goldMat);
        horn.castShadow = true;
        group.add(horn);
      }
    }

    const coals = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.84, 0.14, 8),
      new THREE.MeshBasicMaterial({ color: "#f55a1c" })
    );
    coals.position.y = 1.48;
    group.add(coals);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.48, 1.1, 6),
      new THREE.MeshBasicMaterial({ color: "#ffab2e", transparent: true, opacity: 0.9 })
    );
    flame.position.y = 1.9;
    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.68, 5),
      new THREE.MeshBasicMaterial({ color: "#fff4b3" })
    );
    innerFlame.position.y = 1.75;
    group.add(flame, innerFlame);

    const light = new THREE.PointLight("#ff9f38", 2.8, 11);
    light.position.y = 2.45;
    group.add(light);
    animTargets.push({ kind: "flame", mesh: flame }, { kind: "flame", mesh: innerFlame });
  } else if (mon.kind === "manna_pillar") {
    addContactShadow(group, mats, 1.7);
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.48, 0.34, 8), mats.flagstoneMat);
    dais.position.y = 0.17;
    dais.receiveShadow = true;
    const goldRim = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.075, 5, 8), mats.goldMat);
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = 0.35;
    group.add(dais, goldRim);

    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.56, 5.4, 8),
      new THREE.MeshStandardMaterial({
        color: "#fffbe6",
        emissive: "#f5d76e",
        emissiveIntensity: 0.72,
        transparent: true,
        opacity: 0.82,
        roughness: 0.4,
        flatShading: true,
      })
    );
    core.position.y = 3.0;
    group.add(core);

    for (let i = 0; i < 4; i++) {
      const cloudRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.75 + (i % 2) * 0.25, 0.16, 5, 8),
        new THREE.MeshStandardMaterial({
          color: "#fff5d6",
          emissive: "#ffd56b",
          emissiveIntensity: 0.4,
          transparent: true,
          opacity: 0.64,
          roughness: 0.65,
          flatShading: true,
        })
      );
      cloudRing.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.18 : -0.18);
      cloudRing.position.y = 1.2 + i * 1.15;
      group.add(cloudRing);
      animTargets.push({ kind: "pillar", mesh: cloudRing });
    }

    const light = new THREE.PointLight("#ffe894", 3.0, 12);
    light.position.y = 3.2;
    group.add(light);
  } else if (mon.kind === "sanctuary_lectern") {
    addContactShadow(group, mats, 1.15);
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.22, 8), mats.flagstoneMat);
    dais.position.y = 0.11;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.0, 7), mats.crookWoodMat);
    ped.position.y = 0.7;
    ped.castShadow = true;
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.12, 0.72), mats.bronzeMat);
    desk.position.y = 1.26;
    desk.rotation.x = 0.35;
    group.add(dais, ped, desk);

    const scrollGrp = new THREE.Group();
    scrollGrp.position.y = 1.5;
    const parchment = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.06, 0.56),
      facetedMat("#fbf0d4", { emissive: "#d9a938", emissiveIntensity: 0.42 })
    );
    parchment.rotation.x = 0.32;
    const rollerL = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.68, 6), mats.goldMat);
    rollerL.rotation.x = Math.PI / 2 + 0.32;
    rollerL.position.x = -0.44;
    const rollerR = rollerL.clone();
    rollerR.position.x = 0.44;
    scrollGrp.add(parchment, rollerL, rollerR);
    group.add(scrollGrp);

    const light = new THREE.PointLight("#ffd66b", 1.6, 7);
    light.position.y = 1.9;
    group.add(light);
    animTargets.push({ kind: "float", mesh: scrollGrp });
  } else if (mon.kind === "hearth") {
    addContactShadow(group, mats, 1.38);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), mats.wellStoneMat);
      stone.scale.set(1.1, 0.72, 1.0);
      stone.position.set(Math.cos(a) * 0.84, 0.16, Math.sin(a) * 0.84);
      stone.castShadow = true;
      group.add(stone);
    }
    for (let p = 0; p < 3; p++) {
      const a = (p / 3) * Math.PI * 2;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.058, 1.95, 6), mats.crookWoodMat);
      pole.position.set(Math.cos(a) * 0.55, 0.92, Math.sin(a) * 0.55);
      pole.rotation.z = Math.cos(a) * 0.32;
      pole.rotation.x = -Math.sin(a) * 0.32;
      pole.castShadow = true;
      group.add(pole);
    }
    const pot = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), mats.bronzeMat);
    pot.position.y = 0.72;
    pot.castShadow = true;
    const stew = new THREE.Mesh(
      new THREE.CircleGeometry(0.4, 8),
      new THREE.MeshBasicMaterial({ color: "#cf4625" })
    );
    stew.rotation.x = -Math.PI / 2;
    stew.position.y = 1.05;
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.66, 6), new THREE.MeshBasicMaterial({ color: "#ff801f" }));
    fire.position.y = 0.34;
    const light = new THREE.PointLight("#ff8b33", 2.4, 9);
    light.position.y = 1.15;
    group.add(pot, stew, fire, light);
    animTargets.push({ kind: "flame", mesh: fire });
  } else if (mon.kind === "furnace") {
    addContactShadow(group, mats, 1.95);
    const domePts = [
      new THREE.Vector2(1.38, 0),
      new THREE.Vector2(1.32, 0.72),
      new THREE.Vector2(1.06, 1.48),
      new THREE.Vector2(0.72, 2.08),
      new THREE.Vector2(0.56, 2.75),
      new THREE.Vector2(0.46, 2.82),
    ];
    const kiln = new THREE.Mesh(new THREE.LatheGeometry(domePts, 8), mats.adobeMat);
    kiln.castShadow = true;
    kiln.receiveShadow = true;
    const mouth = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.44, 0),
      new THREE.MeshBasicMaterial({ color: "#ff9224" })
    );
    mouth.scale.set(1.0, 0.85, 0.55);
    mouth.position.set(0, 0.55, 1.12);
    const anvilStump = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.55, 7), mats.barkMat);
    anvilStump.position.set(1.65, 0.28, 0.45);
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.32, 0.42), mats.ironMat);
    anvil.position.set(1.65, 0.68, 0.45);
    anvil.castShadow = true;
    const light = new THREE.PointLight("#ff8c29", 2.6, 10);
    light.position.set(0, 0.9, 1.5);
    group.add(kiln, mouth, anvilStump, anvil, light);
  } else if (mon.kind === "jordan_axe_spot") {
    const swirl = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.9, 12),
      new THREE.MeshBasicMaterial({ color: "#8ae8f2", side: THREE.DoubleSide, transparent: true, opacity: 0.86 })
    );
    swirl.rotation.x = -Math.PI / 2;
    swirl.position.y = 0.16;
    const shimmer = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      facetedMat("#b6f4ff", { emissive: "#38bdf8", emissiveIntensity: 0.78 })
    );
    shimmer.position.y = 0.45;
    group.add(swirl, shimmer);
    animTargets.push({ kind: "pillar", mesh: swirl }, { kind: "float", mesh: shimmer });
  } else {
    // Beveled Faceted Sandstone Memorial Stele
    addContactShadow(group, mats, 1.05);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.92, 0.26, 8), mats.flagstoneMat);
    plinth.position.y = 0.13;
    const steleShape = new THREE.Shape();
    steleShape.moveTo(-0.54, 0);
    steleShape.lineTo(0.54, 0);
    steleShape.lineTo(0.54, 1.65);
    steleShape.lineTo(0.32, 2.05);
    steleShape.lineTo(-0.32, 2.05);
    steleShape.lineTo(-0.54, 1.65);
    steleShape.closePath();
    const steleGeo = new THREE.ExtrudeGeometry(steleShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.045,
      bevelSegments: 1,
    });
    steleGeo.translate(0, 0.24, -0.17);
    const body = new THREE.Mesh(steleGeo, mats.adobeMat);
    body.castShadow = true;
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 1.15, 0.44),
      facetedMat("#544530", { emissive: "#c99c38", emissiveIntensity: 0.28 })
    );
    plaque.position.y = 1.24;
    group.add(plinth, body, plaque);
  }

  return { group, animTargets };
}

/**
 * Faceted catenary desert tent roof geometry (crisp low-poly planes with graceful desert sag!).
 */
function createFacetedTentRoof(
  width: number,
  depth: number,
  ridgeHeight: number,
  sagAmount: number,
  mat: THREE.Material
): THREE.Mesh {
  const baseGeo = new THREE.PlaneGeometry(width, depth, 8, 6);
  baseGeo.rotateX(-Math.PI / 2);
  const pos = baseGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = Math.abs(x) / (width * 0.5);
    const nz = Math.abs(z) / (depth * 0.5);
    const tentSlope = ridgeHeight * Math.pow(1 - Math.max(nx * 0.65, nz), 1.25);
    const sag = -sagAmount * (1 - nx * nx) * (1 - nz * nz);
    pos.setY(i, Math.max(0, tentSlope + sag));
  }
  const geo = baseGeo.toNonIndexed();
  baseGeo.dispose();
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Faceted terracotta amphora jar.
 */
function createFacetedAmphora(mat: THREE.Material): THREE.Mesh {
  const pts = [
    new THREE.Vector2(0.06, 0),
    new THREE.Vector2(0.18, 0.14),
    new THREE.Vector2(0.21, 0.28),
    new THREE.Vector2(0.11, 0.4),
    new THREE.Vector2(0.095, 0.48),
    new THREE.Vector2(0.135, 0.53),
  ];
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(pts, 7), mat);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Faceted wooden desert merchant cart + oak barrels for Shiloh Market.
 */
function buildFacetedCart(mats: AlbionMaterialPack): THREE.Group {
  const cart = new THREE.Group();
  addContactShadow(cart, mats, 1.35);

  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.16, 1.15), mats.crookWoodMat);
  bed.position.y = 0.62;
  bed.castShadow = true;
  cart.add(bed);

  for (const sz of [-0.54, 0.54]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.52, 0.08), mats.crookWoodMat);
    side.position.set(0, 0.92, sz);
    side.castShadow = true;
    cart.add(side);
  }
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 1.15), mats.crookWoodMat);
  front.position.set(-0.9, 0.92, 0);
  cart.add(front);

  // Pull shafts
  for (const sz of [-0.36, 0.36]) {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.08), mats.crookWoodMat);
    shaft.position.set(1.38, 0.54, sz);
    shaft.rotation.z = -0.14;
    cart.add(shaft);
  }

  // Faceted octagonal timber wheels
  for (const sz of [-0.66, 0.66]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.1, 8), mats.darkWoodMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(0, 0.46, sz);
    wheel.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.15, 6), mats.ironMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(0, 0.46, sz);
    cart.add(wheel, hub);
  }

  // Cargo burlap sacks & terracotta jars inside cart
  const sack = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), mats.bedrollMat);
  sack.scale.set(1.2, 0.85, 0.95);
  sack.position.set(-0.32, 0.95, 0.08);
  sack.castShadow = true;
  const jar = createFacetedAmphora(mats.terracottaClayMat);
  jar.position.set(0.38, 0.7, -0.15);
  cart.add(sack, jar);

  return cart;
}

function buildFacetedBarrel(mats: AlbionMaterialPack): THREE.Group {
  const grp = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.76, 8), mats.crookWoodMat);
  body.position.y = 0.38;
  body.castShadow = true;
  body.receiveShadow = true;
  grp.add(body);
  for (const by of [0.18, 0.58]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.325, 0.315, 0.06, 8), mats.ironMat);
    band.position.y = by;
    grp.add(band);
  }
  return grp;
}

/**
 * Populates the entire Old Testament Desert Oasis world matching the reference artwork:
 * - 3D chamfered sandstone paving slabs (Shiloh Courtyard + desert stepping stones along paths!)
 * - Scattered faceted desert pebbles & angular sandstone boulders
 * - 24+ segmented faceted Date Palms with folded fronds framing Shiloh, the well, and the Jordan
 * - Sun-baked Adobe Dwellings & weathered crumbling sandstone ruin walls
 * - Authentic Desert Stone Wells with open timber crossbeam & hanging pulley
 * - Faceted Shiloh Tabernacle, Stone Archway, Market Stalls, Cart, Barrels, Bridge, Bedouin Tents
 * - Sweeping layered faceted desert dunes & sandstone ridges ringing the horizon!
 */
export function buildAlbionLandmarks(mats: AlbionMaterialPack): {
  root: THREE.Group;
  animatedFlags: THREE.Object3D[];
  swayingPalms: Array<{ mesh: THREE.Object3D; phase: number; amp: number }>;
} {
  const root = new THREE.Group();
  const animatedFlags: THREE.Object3D[] = [];
  const swayingPalms: Array<{ mesh: THREE.Object3D; phase: number; amp: number }> = [];

  // === 1. 3D CHAMFERED SANDSTONE PAVING SLABS & DESERT STEPPING STONES (InstancedMesh!) ===
  const slabGeo = createChamferedSlabGeometry();
  const slabTransforms: Array<{ x: number; y: number; z: number; sx: number; sz: number; rotY: number; tiltX: number; tiltZ: number }> = [];

  // 1a. Shiloh Courtyard Flagstone Plaza (x: 26..38, z: 23..35) — tight desert stone slabs!
  for (let gx = 26.4; gx <= 37.6; gx += 1.28) {
    for (let gz = 23.4; gz <= 34.6; gz += 1.28) {
      // Leave small organic desert sand drift pockets near edges
      const seed = gx * 13.1 + gz * 7.7;
      const distFromEdge = Math.min(gx - 26, 38 - gx, gz - 23, 35 - gz);
      if (distFromEdge < 1.2 && seededRand(seed) > 0.65) continue;
      // Leave clean space right under the well
      if (Math.hypot(gx - 27.5, gz - 27.8) < 1.35) continue;
      const jx = (seededRand(seed + 1.1) - 0.5) * 0.14;
      const jz = (seededRand(seed + 2.2) - 0.5) * 0.14;
      const wx = gx + jx;
      const wz = gz + jz;
      slabTransforms.push({
        x: wx,
        y: getTerrainHeight(wx, wz) + 0.01 + (seededRand(seed + 3.3) - 0.5) * 0.02,
        z: wz,
        sx: 1.02 + seededRand(seed + 4.4) * 0.18,
        sz: 1.02 + seededRand(seed + 5.5) * 0.18,
        rotY: (seededRand(seed + 6.6) - 0.5) * 0.16,
        tiltX: (seededRand(seed + 7.7) - 0.5) * 0.03,
        tiltZ: (seededRand(seed + 8.8) - 0.5) * 0.03,
      });
    }
  }

  // 1b. Scattered Desert Stepping-Stone Slabs meandering along all caravan paths (exact reference touch!)
  const addSteppingPath = (x0: number, z0: number, x1: number, z1: number, spacing: number, seedBase: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.floor(len / spacing);
    for (let i = 0; i <= steps; i++) {
      const t = i / Math.max(1, steps);
      const bx = x0 + (x1 - x0) * t;
      const bz = z0 + (z1 - z0) * t;
      if (getTerrainAt(bx, bz) === "water") continue;
      // Place 1–2 offset stepping stones per stride
      const count = i % 2 === 0 ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const s = seedBase + i * 11.3 + k * 5.9;
        const wx = bx + (seededRand(s) - 0.5) * 1.45;
        const wz = bz + (seededRand(s + 1.4) - 0.5) * 1.15;
        if (getTerrainAt(wx, wz) === "water") continue;
        slabTransforms.push({
          x: wx,
          y: getTerrainHeight(wx, wz) + 0.008,
          z: wz,
          sx: 0.78 + seededRand(s + 2.8) * 0.42,
          sz: 0.65 + seededRand(s + 4.2) * 0.36,
          rotY: (seededRand(s + 5.6) - 0.5) * 0.45,
          tiltX: (seededRand(s + 7.0) - 0.5) * 0.05,
          tiltZ: (seededRand(s + 8.4) - 0.5) * 0.05,
        });
      }
    }
  };

  addSteppingPath(32, 35.5, 32, 46, 1.55, 101); // South road toward David & Valley of Elah
  addSteppingPath(25.5, 30, 16.5, 30, 1.6, 202); // West road to Jacob's Hearth
  addSteppingPath(38.5, 30, 44.5, 30, 1.5, 303); // East road to Jordan Bridge
  addSteppingPath(20, 29, 20, 16, 1.75, 404); // NW road to Acacia Groves
  addSteppingPath(33, 16, 48, 16, 1.75, 505); // NE road to Timna Quarry

  const slabInst = new THREE.InstancedMesh(slabGeo, mats.flagstoneMat, slabTransforms.length);
  const dummy = new THREE.Object3D();
  slabTransforms.forEach((sl, idx) => {
    dummy.position.set(sl.x, sl.y, sl.z);
    dummy.rotation.set(sl.tiltX, sl.rotY, sl.tiltZ);
    dummy.scale.set(sl.sx, 1, sl.sz);
    dummy.updateMatrix();
    slabInst.setMatrixAt(idx, dummy.matrix);
  });
  slabInst.receiveShadow = true;
  slabInst.castShadow = false;
  slabInst.instanceMatrix.needsUpdate = true;
  root.add(slabInst);

  // 1c. Tiny Faceted Scattered Desert Pebbles & Sandstone Chips (InstancedMesh!)
  const pebbleGeo = new THREE.DodecahedronGeometry(0.11, 0);
  pebbleGeo.scale(1.2, 0.52, 0.95);
  const pebblePos: Array<[number, number, number, number, number]> = [];
  for (let i = 0; i < 240; i++) {
    const px = 6 + seededRand(i * 19.3 + 2) * (WORLD_SIZE - 12);
    const pz = 6 + seededRand(i * 23.7 + 5) * (WORLD_SIZE - 12);
    if (getTerrainAt(px, pz) === "water") continue;
    pebblePos.push([
      px,
      getTerrainHeight(px, pz) + 0.03,
      pz,
      0.55 + seededRand(i * 4.1) * 1.25,
      seededRand(i * 8.9) * Math.PI * 2,
    ]);
  }
  const pebbleInst = new THREE.InstancedMesh(pebbleGeo, mats.ruinStoneMat, pebblePos.length);
  pebblePos.forEach(([px, py, pz, sc, ry], idx) => {
    dummy.position.set(px, py, pz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    pebbleInst.setMatrixAt(idx, dummy.matrix);
  });
  pebbleInst.castShadow = true;
  pebbleInst.receiveShadow = true;
  pebbleInst.instanceMatrix.needsUpdate = true;
  root.add(pebbleInst);

  // === 2. SHILOH TABERNACLE SANCTUARY (x: 32, z: 20) ===
  const tab = new THREE.Group();
  tab.position.set(32, getTerrainHeight(32, 20), 20);
  addContactShadow(tab, mats, 5.2);

  const plat1 = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.26, 5.8), mats.flagstoneMat);
  plat1.position.y = 0.13;
  plat1.receiveShadow = true;
  const plat2 = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.24, 5.0), mats.adobeMat);
  plat2.position.y = 0.36;
  plat2.receiveShadow = true;
  tab.add(plat1, plat2);

  const walls = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.55, 4.1), mats.linenMat);
  walls.position.y = 1.72;
  walls.castShadow = true;
  walls.receiveShadow = true;
  tab.add(walls);

  const drapedRoof = createFacetedTentRoof(8.2, 5.4, 2.05, 0.32, mats.crimsonTapestryMat);
  drapedRoof.position.y = 2.94;
  tab.add(drapedRoof);

  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 5.2, 6), mats.goldMat);
  ridge.rotation.z = Math.PI / 2;
  ridge.position.y = 4.95;
  tab.add(ridge);
  for (const fx of [-2.75, 2.75]) {
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), mats.goldMat);
    finial.position.set(fx, 4.95, 0);
    tab.add(finial);
  }

  const veilGeo = new THREE.PlaneGeometry(2.2, 2.38, 6, 3);
  const vPos = veilGeo.attributes.position;
  for (let i = 0; i < vPos.count; i++) {
    vPos.setZ(i, Math.sin(vPos.getX(i) * 6.5) * 0.08);
  }
  const fVeilGeo = veilGeo.toNonIndexed();
  veilGeo.dispose();
  fVeilGeo.computeVertexNormals();
  const veil = new THREE.Mesh(fVeilGeo, mats.royalBlueTapestryMat);
  veil.position.set(0, 1.66, 2.1);
  tab.add(veil);

  for (let i = -2; i <= 2; i++) {
    const x = i * 1.55;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 2.7, 7), mats.goldMat);
    col.position.set(x, 1.82, 2.28);
    col.castShadow = true;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.16, 7), mats.bronzeMat);
    base.position.set(x, 0.54, 2.28);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.16, 0.18, 7), mats.goldMat);
    cap.position.set(x, 3.12, 2.28);
    tab.add(col, base, cap);
  }

  for (const sx of [-4.2, 4.2]) {
    for (const sz of [-2.4, 2.4]) {
      const rope = new THREE.Mesh(
        createFacetedPolylineTube(
          [
            new THREE.Vector3(sx * 0.94, 2.98, sz),
            new THREE.Vector3(sx * 1.15, 1.5, sz * 1.15),
            new THREE.Vector3(sx * 1.38, 0.1, sz * 1.25),
          ],
          0.025,
          0.022,
          5
        ),
        mats.darkWoodMat
      );
      tab.add(rope);
    }
  }

  // Courtyard bronze-posted sandstone perimeter walls
  for (let px = -6; px <= 6; px += 2) {
    if (Math.abs(px) < 1.9) continue;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.125, 1.65, 6), mats.bronzeMat);
    post.position.set(px, 0.85, 8.2);
    post.castShadow = true;
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), mats.goldMat);
    finial.position.set(px, 1.72, 8.2);
    tab.add(post, finial);
  }
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.05, 0.46), mats.adobeMat);
  wallL.position.set(-4.1, 0.52, 8.2);
  wallL.castShadow = true;
  wallL.receiveShadow = true;
  const wallR = wallL.clone();
  wallR.position.x = 4.1;
  tab.add(wallL, wallR);
  root.add(tab);

  // === 3. FACETED SHILOH SANDSTONE ARCHWAY (x: 32, z: 35.5) ===
  const archGroup = new THREE.Group();
  archGroup.position.set(32, getTerrainHeight(32, 35.5), 35.5);

  const archShape = new THREE.Shape();
  archShape.moveTo(-2.85, 0);
  archShape.lineTo(-1.85, 0);
  archShape.lineTo(-1.85, 2.15);
  archShape.lineTo(-1.32, 3.45);
  archShape.lineTo(0, 3.92);
  archShape.lineTo(1.32, 3.45);
  archShape.lineTo(1.85, 2.15);
  archShape.lineTo(1.85, 0);
  archShape.lineTo(2.85, 0);
  archShape.lineTo(2.85, 4.35);
  archShape.lineTo(0, 4.68);
  archShape.lineTo(-2.85, 4.35);
  archShape.closePath();

  const archGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 0.88,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 1,
  });
  archGeo.translate(0, 0, -0.44);
  const archMesh = new THREE.Mesh(archGeo, mats.adobeMat);
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  archGroup.add(archMesh);

  const keystone = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 0.58, 6), mats.goldMat);
  keystone.position.set(0, 4.02, 0);
  archGroup.add(keystone);
  for (const bx of [-2.35, 2.35]) {
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.85), mats.royalBlueTapestryMat);
    banner.position.set(bx, 2.4, 0.56);
    archGroup.add(banner);
    animatedFlags.push(banner);
  }
  root.add(archGroup);

  // === 4. SUN-BAKED ADOBE DWELLINGS & CRUMBLING SANDSTONE RUIN WALLS (Reference Background Match!) ===
  const adobeSpots: Array<[number, number, number, number, number, number]> = [
    // [x, z, w, h, d, rotY] — framing Shiloh village without blocking walkways or NPCs
    [22.2, 26.2, 4.4, 3.2, 3.4, 0.35],
    [40.6, 26.8, 4.2, 3.0, 3.2, -0.48],
    [24.5, 38.6, 3.8, 2.8, 3.0, 0.18],
    [39.8, 38.8, 4.0, 3.1, 3.2, -0.32],
    [13.8, 25.4, 3.6, 2.7, 3.0, 0.45],
  ];
  for (const [ax, az, aw, ah, ad, rot] of adobeSpots) {
    const house = buildAdobeDwelling(mats, aw, ah, ad);
    house.position.set(ax, getTerrainHeight(ax, az), az);
    house.rotation.y = rot;
    root.add(house);
  }

  // Crumbling weathered sandstone ruins scattered near Shiloh, the wells, and Valley of Elah
  const ruinSpots: Array<[number, number, number, number, number]> = [
    [24.8, 23.6, 3.8, 1.85, 0.15],
    [38.6, 23.2, 3.6, 1.75, -0.25],
    [26.5, 41.2, 4.2, 1.65, 0.4],
    [37.4, 42.4, 4.0, 1.8, -0.35],
    [43.2, 20.5, 3.5, 1.6, 0.85],
    [18.5, 45.2, 4.4, 1.7, 0.2],
    [42.2, 48.2, 3.8, 1.65, -0.6],
  ];
  ruinSpots.forEach(([rx, rz, len, mh, rot], idx) => {
    const ruin = buildCrumblingRuinWall(mats, len, mh, idx * 17.3 + 4);
    ruin.position.set(rx, getTerrainHeight(rx, rz), rz);
    ruin.rotation.y = rot;
    root.add(ruin);
  });

  // === 5. AUTHENTIC DESERT STONE WELLS WITH RUSTIC TIMBER CROSSBEAM & PULLEY ===
  const shilohWell = buildDesertWell(mats);
  shilohWell.position.set(27.5, getTerrainHeight(27.5, 27.8), 27.8);
  shilohWell.rotation.y = 0.35;
  root.add(shilohWell);

  const oasisWell = buildDesertWell(mats);
  oasisWell.position.set(37.2, getTerrainHeight(37.2, 27.2), 27.2);
  oasisWell.rotation.y = -0.45;
  root.add(oasisWell);

  // === 6. SHILOH MARKET STALLS, MERCHANT CART & BANDED BARRELS ===
  const buildMarketStall = (x: number, z: number, rotY: number, roofMat: THREE.Material) => {
    const stall = new THREE.Group();
    stall.position.set(x, getTerrainHeight(x, z), z);
    stall.rotation.y = rotY;
    addContactShadow(stall, mats, 1.75);

    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.86, 1.08), mats.crookWoodMat);
    counter.position.y = 0.43;
    counter.castShadow = true;
    stall.add(counter);

    for (const px of [-1.1, 1.1]) {
      for (const pz of [-0.48, 0.48]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.066, 2.35, 6), mats.crookWoodMat);
        post.position.set(px, 1.18, pz);
        post.castShadow = true;
        stall.add(post);
      }
    }
    const awning = createFacetedTentRoof(2.95, 1.9, 0.52, 0.14, roofMat);
    awning.position.set(0, 2.28, 0.05);
    awning.rotation.x = 0.14;
    stall.add(awning);

    for (let j = -0.72; j <= 0.72; j += 0.72) {
      const jar = createFacetedAmphora(mats.terracottaClayMat);
      jar.position.set(j, 0.86, 0.08);
      stall.add(jar);
    }
    return stall;
  };
  root.add(buildMarketStall(26.2, 31.5, Math.PI / 2, mats.royalBlueTapestryMat));
  root.add(buildMarketStall(37.8, 31.2, -Math.PI / 2, mats.crimsonTapestryMat));

  const cart = buildFacetedCart(mats);
  cart.position.set(24.2, getTerrainHeight(24.2, 34.4), 34.4);
  cart.rotation.y = 0.65;
  root.add(cart);

  const barrelSpots: Array<[number, number]> = [
    [26.2, 29.5],
    [26.9, 29.8],
    [37.8, 29.2],
    [38.3, 29.8],
    [15.8, 31.2],
  ];
  for (const [bx, bz] of barrelSpots) {
    const barrel = buildFacetedBarrel(mats);
    barrel.position.set(bx, getTerrainHeight(bx, bz), bz);
    root.add(barrel);
  }

  // === 7. FACETED DESERT DATE PALMS FRAMING SHILOH, OASIS & JORDAN RIVER (Reference Signature!) ===
  const palmSpecs: Array<[number, number, number]> = [
    // Right around Shiloh Courtyard & Wells so player spawns surrounded by desert palms!
    [25.2, 28.4, 4.8],
    [38.8, 28.6, 5.1],
    [27.8, 35.8, 4.6],
    [36.4, 35.6, 4.9],
    [25.4, 21.8, 4.5],
    [38.6, 21.6, 4.8],
    // Jordan River Oasis Banks
    [41.5, 22.5, 4.9],
    [40.4, 34.5, 4.5],
    [46.5, 25.0, 5.2],
    [45.8, 37.5, 4.7],
    [43.2, 42.0, 4.6],
    [51.4, 28.4, 4.8],
    [51.8, 35.2, 5.0],
    // Jacob's Oasis Camp & Southern Valley of Elah
    [12.2, 28.5, 4.6],
    [19.2, 37.6, 4.4],
    [23.5, 44.0, 4.8],
    [38.8, 45.2, 5.0],
    [28.5, 16.5, 4.7],
    [35.2, 16.5, 4.5],
    [15.4, 45.8, 4.3],
    [48.2, 44.5, 4.9],
  ];
  palmSpecs.forEach(([px, pz, h], idx) => {
    const palm = buildDesertPalm(mats, h, idx * 13.7 + px + pz);
    palm.group.position.set(px, getTerrainHeight(px, pz), pz);
    palm.group.rotation.y = seededRand(px * 4.2 + pz) * Math.PI * 2;
    root.add(palm.group);
    swayingPalms.push({ mesh: palm.swayRoot, phase: px + pz, amp: 0.022 });
  });

  // === 8. SCATTERED ANGULAR FACETED SANDSTONE BOULDERS ===
  for (let i = 0; i < 40; i++) {
    const rx = 5 + seededRand(i * 13.7 + 4) * (WORLD_SIZE - 10);
    const rz = 5 + seededRand(i * 17.9 + 9) * (WORLD_SIZE - 10);
    const t = getTerrainAt(rx, rz);
    if (t === "water" || t === "road") continue;
    if (rx > 24.5 && rx < 39.5 && rz > 21 && rz < 36.5) continue;
    const rad = 0.42 + seededRand(i * 5.2) * 0.68;
    const boulder = new THREE.Mesh(
      createFacetedBoulderGeometry(rad, i * 9.3),
      t === "quarry" ? mats.mesaRockMat : mats.ruinStoneMat
    );
    boulder.position.set(rx, getTerrainHeight(rx, rz) + rad * 0.28, rz);
    boulder.rotation.set(0, seededRand(i * 8.1) * Math.PI * 2, 0);
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    root.add(boulder);
  }

  // === 9. FACETED ARCHED TIMBER BRIDGE OVER THE JORDAN FORD (z: 29.5) ===
  const fordX = getRiverCenterX(29.5);
  const bridge = new THREE.Group();
  bridge.position.set(fordX, 0.08, 29.5);

  const plankCount = 15;
  for (let i = 0; i < plankCount; i++) {
    const u = i / (plankCount - 1) - 0.5;
    const x = u * 6.8;
    const archY = Math.cos(u * Math.PI) * 0.42;
    const tilt = -Math.sin(u * Math.PI) * 0.18;
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.16, 3.05),
      i % 2 === 0 ? mats.crookWoodMat : mats.darkWoodMat
    );
    plank.position.set(x, archY + 0.08, 0);
    plank.rotation.z = tilt;
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridge.add(plank);
  }
  for (const bz of [-1.46, 1.46]) {
    const railPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 6; i++) {
      const u = i / 6 - 0.5;
      const x = u * 6.6;
      const archY = Math.cos(u * Math.PI) * 0.42;
      railPts.push(new THREE.Vector3(x, archY + 0.96, bz));
      if (i % 2 === 0) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.08, 6), mats.crookWoodMat);
        post.position.set(x, archY + 0.52, bz);
        post.castShadow = true;
        bridge.add(post);
      }
    }
    const rail = new THREE.Mesh(createFacetedPolylineTube(railPts, 0.062, 0.062, 5), mats.crookWoodMat);
    rail.castShadow = true;
    bridge.add(rail);
  }
  root.add(bridge);

  // === 10. JACOB'S BEDOUIN PAVILION & PHILISTINE WAR PAVILIONS ===
  const buildBedouinTent = (x: number, z: number, scale: number, mat: THREE.Material) => {
    const tentGrp = new THREE.Group();
    tentGrp.position.set(x, getTerrainHeight(x, z), z);
    addContactShadow(tentGrp, mats, 2.7 * scale);

    const pts = [
      new THREE.Vector2(2.85 * scale, 0),
      new THREE.Vector2(2.05 * scale, 0.58 * scale),
      new THREE.Vector2(1.18 * scale, 1.38 * scale),
      new THREE.Vector2(0.45 * scale, 2.15 * scale),
      new THREE.Vector2(0.02, 2.62 * scale),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 8), mat);
    body.scale.set(1.22, 1, 0.95);
    body.castShadow = true;
    body.receiveShadow = true;
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.14 * scale, 0), mats.goldMat);
    finial.position.y = 2.66 * scale;
    tentGrp.add(body, finial);
    return tentGrp;
  };

  const jTent = buildBedouinTent(14, 30, 1.0, mats.bedouinTentMat);
  const rug = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.04, 1.45), mats.crimsonTapestryMat);
  rug.position.set(0.4, 0.04, 2.3);
  jTent.add(rug);
  root.add(jTent);

  for (const bx of [25, 32, 39]) {
    const camp = buildBedouinTent(
      bx,
      60,
      bx === 32 ? 1.05 : 0.84,
      bx === 32 ? mats.crimsonTapestryMat : mats.bedouinTentMat
    );
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.072, 4.1, 6), mats.crookWoodMat);
    pole.position.set(1.75, 2.05, -1.1);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.72, 4, 2), mats.crimsonTapestryMat);
    flag.position.set(2.38, 3.65, -1.1);
    camp.add(pole, flag);
    animatedFlags.push(flag);
    root.add(camp);
  }

  // === 11. SWEEPING LAYERED FACETED DESERT DUNES & SANDSTONE RIDGES (Horizon Backdrop!) ===
  const placeDesertRidge = (
    x: number,
    z: number,
    rx: number,
    rz: number,
    h: number,
    rotY: number,
    seed: number,
    useWarmSand = true
  ) => {
    const geo = new THREE.ConeGeometry(1, h, 7, 2);
    geo.translate(0, h * 0.5, 0);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let vx = pos.getX(i) * rx;
      let vy = pos.getY(i);
      let vz = pos.getZ(i) * rz;
      // Flatten top gently into eroded desert plateau/dune ridge
      if (vy > h * 0.74) {
        vy = h * 0.74 + (vy - h * 0.74) * 0.35;
      }
      const jitter = 0.88 + Math.sin(vx * 0.7 + vz * 0.6 + seed) * 0.16;
      pos.setXYZ(i, vx * jitter, vy, vz * jitter);
    }
    const nonIndexed = geo.toNonIndexed();
    geo.dispose();
    nonIndexed.computeVertexNormals();

    const mesh = new THREE.Mesh(nonIndexed, useWarmSand ? mats.duneMat : mats.mesaRockMat);
    mesh.position.set(x, getTerrainHeight(Math.max(2, Math.min(WORLD_SIZE - 2, x)), Math.max(2, Math.min(WORLD_SIZE - 2, z))) - 0.6, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  };

  // Inner perimeter low-poly desert ridges & dunes framing all four sides
  for (let i = 3; i <= WORLD_SIZE - 3; i += 6.2) {
    const isQuarrySide = i > 36;
    placeDesertRidge(i, 1.4, 5.2 + (i % 3) * 0.9, 3.6, 3.8 + (i % 4) * 0.9, 0.15, i * 0.7, !isQuarrySide);
    placeDesertRidge(i, WORLD_SIZE - 1.4, 5.0 + (i % 2) * 1.1, 3.5, 3.4 + (i % 3) * 0.8, -0.12, i * 1.1, true);
    placeDesertRidge(1.4, i, 3.6, 5.2 + (i % 3) * 0.8, 3.6 + (i % 4) * 0.8, 0.1, i * 1.7, true);
    placeDesertRidge(WORLD_SIZE - 1.4, i, 3.8, 5.4 + (i % 3) * 0.9, 3.8 + (i % 3) * 0.9, -0.1, i * 2.3, i > 26);
  }

  // Far outer horizon sweeping desert mountains & dunes fading smoothly into warm desert haze!
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    const dist = 46 + (k % 3) * 8;
    const hx = WORLD_SIZE * 0.5 + Math.cos(a) * dist;
    const hz = WORLD_SIZE * 0.5 + Math.sin(a) * dist;
    placeDesertRidge(
      hx,
      hz,
      11.5 + (k % 4) * 2.5,
      8.5 + (k % 3) * 2.0,
      9.5 + (k % 5) * 2.4,
      a + 0.5,
      k * 4.3,
      true
    );
  }

  return { root, animatedFlags, swayingPalms };
}
