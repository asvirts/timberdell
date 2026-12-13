import * as THREE from "three";
import type { MonsterRuntimeState } from "@/shared/types";
import type { AlbionMaterialPack } from "./albionTextures";

// Crisp flat-shaded faceted material helper matching the desert low-poly art direction
export function facetedMat(
  hex: string | number,
  extra?: THREE.MeshStandardMaterialParameters
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness: 0.84,
    metalness: 0.02,
    flatShading: true,
    ...extra,
  });
}

export interface HumanoidRig {
  kind: "humanoid";
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  head: THREE.Group;
  leftThigh: THREE.Group;
  leftKnee: THREE.Group;
  rightThigh: THREE.Group;
  rightKnee: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  cloakSegments: THREE.Group[];
  sashTails?: THREE.Group[];
  travelStaff?: THREE.Object3D;
  beltTool?: THREE.Object3D;
  activeTool?: THREE.Object3D;
  weaponTip?: THREE.Object3D;
  prayerSigil?: THREE.Group;
  isGoliath?: boolean;
  isSpear?: boolean;
  isSling?: boolean;
  hasStaff?: boolean;
}

export interface QuadrupedRig {
  kind: "quadruped";
  root: THREE.Group;
  body: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  frontLeftUpper: THREE.Group;
  frontLeftLower: THREE.Group;
  frontRightUpper: THREE.Group;
  frontRightLower: THREE.Group;
  backLeftUpper: THREE.Group;
  backLeftLower: THREE.Group;
  backRightUpper: THREE.Group;
  backRightLower: THREE.Group;
  tailSegments: THREE.Group[];
  isLion: boolean;
}

export interface SheepRig {
  root: THREE.Group;
  head: THREE.Group;
  neck: THREE.Group;
  body: THREE.Group;
  baseYaw: number;
  seed: number;
}

export type CharacterRig = HumanoidRig | QuadrupedRig;

export interface DesertHumanoidOptions {
  robeColor: string;
  trimColor?: string;
  skinColor?: string;
  beardColor?: string;
  hasStaff?: boolean;
  weaponId?: string;
  shieldId?: string;
  headId?: string;
  bodyId?: string;
  isWarrior?: boolean;
  isGoliath?: boolean;
  isPlayer?: boolean;
  npcId?: string;
}

/**
 * Adds a soft grounded desert contact shadow decal under an object so nothing looks floating.
 */
export function addContactShadow(
  group: THREE.Group,
  mats: AlbionMaterialPack,
  radius = 0.85
) {
  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: mats.shadowDecalTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  decal.rotation.x = -Math.PI / 2;
  decal.position.y = 0.035;
  group.add(decal);
}

/**
 * Builds an anatomically sculpted, flat-shaded low-poly limb or torso lofted across custom
 * elliptical/angular cross-section rings (giving crisp faceted calves, knees, forearms & chests!).
 */
function createFacetedLoft(
  rings: Array<{ y: number; rx: number; rz: number; zOff?: number; xOff?: number; squashFront?: number }>,
  radialSegs = 7,
  capTop = true,
  capBottom = true
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const minY = rings[0].y;
  const maxY = rings[rings.length - 1].y;
  const spanY = Math.max(0.001, Math.abs(maxY - minY));

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const vCoord = Math.abs(ring.y - minY) / spanY;
    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const a = u * Math.PI * 2;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      let z = sinA * ring.rz;
      if (ring.squashFront && sinA > 0) {
        z *= ring.squashFront;
      }
      const x = cosA * ring.rx + (ring.xOff ?? 0);
      positions.push(x, ring.y, z + (ring.zOff ?? 0));
      uvs.push(u, vCoord);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = (r + 1) * stride + s;
      const c = (r + 1) * stride + (s + 1);
      const d = r * stride + (s + 1);
      // Ensure outward winding regardless of ring vertical direction
      if (rings[rings.length - 1].y >= rings[0].y) {
        indices.push(a, d, b);
        indices.push(b, d, c);
      } else {
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }
  }

  const ascending = rings[rings.length - 1].y >= rings[0].y;
  if (capBottom) {
    const baseRing = rings[0];
    const centerIdx = positions.length / 3;
    positions.push(baseRing.xOff ?? 0, baseRing.y, baseRing.zOff ?? 0);
    uvs.push(0.5, 0);
    for (let s = 0; s < radialSegs; s++) {
      if (ascending) {
        indices.push(centerIdx, s, s + 1);
      } else {
        indices.push(centerIdx, s + 1, s);
      }
    }
  }

  if (capTop) {
    const topRing = rings[rings.length - 1];
    const topStart = (rings.length - 1) * stride;
    const centerIdx = positions.length / 3;
    positions.push(topRing.xOff ?? 0, topRing.y, topRing.zOff ?? 0);
    uvs.push(0.5, 1);
    for (let s = 0; s < radialSegs; s++) {
      if (ascending) {
        indices.push(centerIdx, topStart + s + 1, topStart + s);
      } else {
        indices.push(centerIdx, topStart + s, topStart + s + 1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const nonIndexed = geo.toNonIndexed();
  geo.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

/**
 * Builds a crisp angular segmented polygonal tube along 3D polyline points
 * (for the faceted shepherd's crook staff, gnarled limbs, and altar horns).
 */
export function createFacetedPolylineTube(
  points: THREE.Vector3[],
  rBottom: number,
  rTop: number,
  radialSegments = 6
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.25);
  const tubularSegments = Math.max(4, points.length * 2 - 2);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const radius = rBottom * (1 - t) + rTop * t;

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      positions.push(
        center.x + radius * (cos * N.x + sin * B.x),
        center.y + radius * (cos * N.y + sin * B.y),
        center.z + radius * (cos * N.z + sin * B.z)
      );
      uvs.push(j / radialSegments, t * 3.0);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const nonIndexed = geo.toNonIndexed();
  geo.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

/**
 * Builds the iconic faceted wooden Shepherd's Crook Staff matching the reference image!
 * Tall 6-sided hardwood pole with an angular hooked top crook.
 */
function buildShepherdCrookStaff(mats: AlbionMaterialPack): THREE.Group {
  const grp = new THREE.Group();

  // Main faceted hardwood pole (positioned so hand grips mid-shaft and bottom reaches ground)
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.032, 1.82, 6),
    mats.crookWoodMat
  );
  pole.position.set(0, -0.02, 0.04);
  pole.castShadow = true;
  grp.add(pole);

  // Angular low-poly curved shepherd's hook at top of staff
  const hookPts = [
    new THREE.Vector3(0, 0.87, 0.04),
    new THREE.Vector3(0, 1.03, 0.06),
    new THREE.Vector3(0, 1.15, 0.14),
    new THREE.Vector3(0, 1.16, 0.27),
    new THREE.Vector3(0, 1.04, 0.34),
    new THREE.Vector3(0, 0.92, 0.28),
  ];
  const hook = new THREE.Mesh(
    createFacetedPolylineTube(hookPts, 0.029, 0.022, 6),
    mats.crookWoodMat
  );
  hook.castShadow = true;
  grp.add(hook);

  // Carved end-cap on hook tip
  const tipCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.018, 0.04, 6),
    mats.crookWoodMat
  );
  tipCap.position.set(0, 0.91, 0.275);
  tipCap.rotation.x = 0.45;
  grp.add(tipCap);

  // Subtle leather grip wrap where hand holds the staff
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.031, 0.031, 0.14, 6),
    mats.leatherMat
  );
  grip.position.set(0, 0.0, 0.04);
  grp.add(grip);

  return grp;
}

/**
 * Builds the iconic faceted concentric-ring hammered Bronze Round Shield matching the reference image!
 * Stepped 10-sided beveled bronze rim, recessed inner field, raised concentric ring, and faceted central boss.
 */
function buildFacetedBronzeShield(
  mats: AlbionMaterialPack,
  radius = 0.38,
  gilded = false
): THREE.Group {
  const grp = new THREE.Group();
  const bodyMat = gilded ? mats.goldMat : mats.shieldBronzeMat;
  const trimMat = gilded ? mats.bronzeMat : mats.bronzeMat;
  const segs = 10;

  // Heavy beveled outer shield body (low-poly decagonal plate with sloped front bevel)
  const outerRim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.93, radius, 0.055, segs),
    bodyMat
  );
  outerRim.castShadow = true;
  outerRim.receiveShadow = true;
  grp.add(outerRim);

  // Inner stepped raised plate
  const midPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.66, radius * 0.78, 0.055, segs),
    trimMat
  );
  midPlate.position.y = 0.035;
  midPlate.castShadow = true;
  grp.add(midPlate);

  // Concentric beveled ridge ring
  const ridgeRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.73, radius * 0.045, 4, segs),
    bodyMat
  );
  ridgeRing.rotation.x = Math.PI / 2;
  ridgeRing.position.y = 0.052;
  grp.add(ridgeRing);

  // Thick beveled outer lip ring
  const outerLip = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.95, radius * 0.052, 4, segs),
    bodyMat
  );
  outerLip.rotation.x = Math.PI / 2;
  outerLip.position.y = 0.015;
  grp.add(outerLip);

  // Protruding central faceted octagonal domed boss (umbo!)
  const boss = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.16, radius * 0.32, 0.11, 8),
    bodyMat
  );
  boss.position.y = 0.095;
  boss.castShadow = true;
  grp.add(boss);

  const bossCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, radius * 0.16, 0.04, 8),
    mats.goldMat
  );
  bossCap.position.y = 0.165;
  grp.add(bossCap);

  // Hardwood inner backing on rear
  const backWood = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.88, radius * 0.86, 0.025, segs),
    mats.crookWoodMat
  );
  backWood.position.y = -0.026;
  grp.add(backWood);

  return grp;
}

/**
 * Builds a faceted bronze or miraculous iron bearded hatchet.
 */
function buildFacetedHatchet(
  mats: AlbionMaterialPack,
  isIron = false
): { group: THREE.Group; tipAnchor: THREE.Object3D } {
  const grp = new THREE.Group();

  const haftPts = [
    new THREE.Vector3(0, -0.14, 0),
    new THREE.Vector3(0, 0.14, -0.02),
    new THREE.Vector3(0, 0.48, 0.015),
  ];
  const handle = new THREE.Mesh(
    createFacetedPolylineTube(haftPts, 0.024, 0.027, 6),
    mats.crookWoodMat
  );
  handle.castShadow = true;
  grp.add(handle);

  const headMat = isIron
    ? facetedMat("#cbe6f7", {
        emissive: "#38bdf8",
        emissiveIntensity: 0.35,
        metalness: 0.72,
        roughness: 0.24,
      })
    : mats.bronzeMat;

  const axeShape = new THREE.Shape();
  axeShape.moveTo(0, -0.055);
  axeShape.lineTo(0.08, -0.055);
  axeShape.lineTo(0.24, -0.16);
  axeShape.lineTo(0.29, 0.0);
  axeShape.lineTo(0.23, 0.13);
  axeShape.lineTo(0.07, 0.065);
  axeShape.lineTo(0, 0.065);
  axeShape.closePath();

  const axeGeo = new THREE.ExtrudeGeometry(axeShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 1,
  });
  axeGeo.translate(0, 0, -0.016);
  const axeHead = new THREE.Mesh(axeGeo, headMat);
  axeHead.rotation.y = -Math.PI / 2;
  axeHead.position.set(0, 0.42, 0.02);
  axeHead.castShadow = true;
  grp.add(axeHead);

  const tipAnchor = new THREE.Object3D();
  tipAnchor.position.set(0, 0.5, 0.24);
  grp.add(tipAnchor);

  return { group: grp, tipAnchor };
}

/**
 * Helper: Builds a 3-bone articulated faceted desert cloak / priestly mantle.
 */
function buildFacetedCloak(
  parent: THREE.Group,
  material: THREE.Material,
  trimMat: THREE.Material,
  widthArc = 1.0,
  segHeight = 0.28,
  topRadius = 0.29
): THREE.Group[] {
  const segments: THREE.Group[] = [];
  let prevParent: THREE.Group = parent;

  for (let i = 0; i < 3; i++) {
    const segGroup = new THREE.Group();
    if (i === 0) {
      segGroup.position.set(0, 0.47, -0.12);
      segGroup.rotation.x = 0.12;
    } else {
      segGroup.position.set(0, -segHeight + 0.02, -0.02);
      segGroup.rotation.x = 0.05;
    }

    const rTop = topRadius + i * 0.04;
    const rBot = rTop + 0.045;
    const clothGeo = new THREE.CylinderGeometry(
      rTop,
      rBot,
      segHeight,
      7,
      1,
      true,
      Math.PI - widthArc * 0.5,
      widthArc
    );
    clothGeo.translate(0, -segHeight * 0.5, 0.14);
    const clothMesh = new THREE.Mesh(clothGeo, material);
    clothMesh.castShadow = true;
    clothMesh.receiveShadow = true;
    segGroup.add(clothMesh);

    if (i === 2) {
      const trimGeo = new THREE.CylinderGeometry(
        rBot - 0.004,
        rBot + 0.006,
        0.05,
        7,
        1,
        true,
        Math.PI - widthArc * 0.5,
        widthArc
      );
      trimGeo.translate(0, -segHeight + 0.02, 0.14);
      segGroup.add(new THREE.Mesh(trimGeo, trimMat));
    }

    prevParent.add(segGroup);
    segments.push(segGroup);
    prevParent = segGroup;
  }

  return segments;
}

/**
 * Builds the signature heroic ~7-head-tall Faceted Low-Poly Desert Character directly inspired
 * by the user's reference artwork:
 * - Chiseled faceted head, angular brow/nose/beard, crisp draped keffiyeh & braided agal
 * - Woven cream linen short-sleeve fringed tunic
 * - Hammered hexagonal bronze scale armor cuirass with riveted leather shoulder straps & crossed X-harness
 * - Striped Levantine woven waist sash with knot & hanging fringed tails
 * - Woven burlap backpack & horizontal spiral-rolled bedroll
 * - Hip terracotta water canteen & faceted leather pouch
 * - Bare faceted athletic arms & calves with wrist bracer & ankle-wrapped desert leather sandals
 * - Tall faceted shepherd's crook staff, concentric-ring hammered bronze shield, & bespoke Old Testament gear!
 */
export function buildAlbionHumanoid(
  mats: AlbionMaterialPack,
  opts: DesertHumanoidOptions
): HumanoidRig {
  const root = new THREE.Group();
  addContactShadow(root, mats, opts.isGoliath ? 1.48 : 0.72);

  const skinHex = opts.skinColor || "#d49b72";
  const skinMat = facetedMat(skinHex, { roughness: 0.78 });

  // Determine character archetype so player, NPCs, Scouts, & Goliath each shine cleanly!
  const isWarrior = Boolean(opts.isWarrior || opts.isGoliath);
  const isGoliath = Boolean(opts.isGoliath);
  const isGoliathArmor = opts.bodyId === "goliath_greaves" || isWarrior;
  const isEphod = opts.bodyId === "linen_ephod" || opts.npcId === "npc_eli";
  const isShepherdTraveler =
    Boolean(opts.isPlayer) ||
    (!isWarrior && !isEphod && opts.npcId !== "npc_elisha" && opts.npcId !== "npc_david");

  const defaultBeard =
    opts.beardColor !== undefined
      ? opts.beardColor
      : opts.npcId === "npc_david"
        ? undefined
        : "#2b2019";

  const faceMat = mats.getFaceMaterial(skinHex, defaultBeard, isWarrior);

  // Tunic stays authentic off-white desert linen for the player & Eli/David/Bezalel;
  // earthy tinted linen for Jacob/Esau/Elisha/Warriors.
  const tunicHex = opts.isPlayer
    ? "#efe6d4"
    : isWarrior
      ? "#78281f"
      : opts.npcId === "npc_jacob"
        ? "#d9c6a3"
        : opts.npcId === "npc_esau"
          ? "#c9a882"
          : opts.npcId === "npc_elisha"
            ? "#cbbba0"
            : "#efe6d4";
  const tunicMat = mats.getWovenLinenMaterial(tunicHex);

  // Waist sash & accent weave uses player's chosen tribe color (defaulting to crimson!) or NPC accent
  const sashHex = opts.isPlayer
    ? opts.robeColor || "#8f3229"
    : opts.npcId === "npc_eli"
      ? "#385f8c"
      : opts.npcId === "npc_david"
        ? "#3d6a96"
        : opts.npcId === "npc_bezalel"
          ? "#365475"
          : opts.npcId === "npc_elisha"
            ? "#6e563f"
            : opts.npcId === "npc_esau"
              ? "#8f3425"
              : isWarrior
                ? "#8c241b"
                : "#8f3229";
  const sashMat = mats.getStripedSashMaterial(sashHex);
  const trimMat = opts.trimColor ? mats.getWovenLinenMaterial(opts.trimColor) : mats.goldMat;

  // === 1. HIPS / PELVIS (y = 0.96 -> grounded 2.02m realistic heroic stature!) ===
  const hips = new THREE.Group();
  hips.position.y = 0.96;
  root.add(hips);

  // Knee-length faceted pleated linen tunic skirt (y = 0.05 down to -0.40)
  const skirtGeo = createFacetedLoft(
    [
      { y: 0.06, rx: 0.195, rz: 0.145 },
      { y: -0.08, rx: 0.215, rz: 0.16 },
      { y: -0.24, rx: 0.245, rz: 0.18 },
      { y: -0.40, rx: 0.275, rz: 0.20 },
    ],
    10,
    false,
    false
  );
  // Subtle angular vertical folds in skirt facets
  const skPos = skirtGeo.attributes.position;
  for (let i = 0; i < skPos.count; i++) {
    const x = skPos.getX(i);
    const y = skPos.getY(i);
    const z = skPos.getZ(i);
    const ang = Math.atan2(z, x);
    const drop = Math.max(0, (0.04 - y) / 0.44);
    const pleat = 1 + Math.sin(ang * 5) * 0.045 * drop;
    skPos.setXYZ(i, x * pleat, y, z * pleat);
  }
  skirtGeo.computeVertexNormals();
  const skirtMesh = new THREE.Mesh(skirtGeo, isGoliath ? mats.crimsonTapestryMat : tunicMat);
  skirtMesh.castShadow = true;
  skirtMesh.receiveShadow = true;
  hips.add(skirtMesh);

  // Individual woven hem fringe tassels around the bottom edge of the tunic (exact match to reference!)
  const fringeCount = 22;
  const fringeGeo = new THREE.BoxGeometry(0.02, 0.068, 0.012);
  const fringeMat = isWarrior ? mats.goldMat : mats.getWovenLinenMaterial("#d9ccb2");
  for (let f = 0; f < fringeCount; f++) {
    const a = (f / fringeCount) * Math.PI * 2;
    const tassel = new THREE.Mesh(fringeGeo, fringeMat);
    const fx = Math.cos(a) * 0.274;
    const fz = Math.sin(a) * 0.20;
    tassel.position.set(fx, -0.43, fz);
    tassel.rotation.y = -a + Math.PI / 2;
    tassel.rotation.z = (f % 2 === 0 ? 1 : -1) * 0.06;
    hips.add(tassel);
  }

  // Striped Levantine Woven Waist Sash wrapped snugly at the waist
  const sashWrap = new THREE.Mesh(
    createFacetedLoft(
      [
        { y: -0.055, rx: 0.222, rz: 0.165 },
        { y: 0.01, rx: 0.232, rz: 0.175 },
        { y: 0.075, rx: 0.218, rz: 0.162 },
      ],
      10,
      true,
      true
    ),
    sashMat
  );
  sashWrap.castShadow = true;
  hips.add(sashWrap);

  // Faceted Sash Knot + Two Hanging Fringed Sash Tails at the front waist!
  const sashKnot = new THREE.Mesh(new THREE.DodecahedronGeometry(0.062, 0), sashMat);
  sashKnot.scale.set(1.15, 0.85, 0.78);
  sashKnot.position.set(0.045, -0.005, 0.175);
  sashKnot.castShadow = true;
  hips.add(sashKnot);

  const sashTails: THREE.Group[] = [];
  const tailSpecs = [
    { x: 0.02, len: 0.36, w: 0.078, z: 0.185, rotZ: 0.06 },
    { x: 0.088, len: 0.27, w: 0.068, z: 0.178, rotZ: -0.14 },
  ];
  for (const ts of tailSpecs) {
    const tGrp = new THREE.Group();
    tGrp.position.set(ts.x, -0.025, ts.z);
    tGrp.rotation.z = ts.rotZ;
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(ts.w, ts.len, 0.022), sashMat);
    cloth.position.y = -ts.len * 0.5;
    cloth.castShadow = true;
    tGrp.add(cloth);
    // Tiny tassels at bottom of sash tail
    for (let k = -1; k <= 1; k++) {
      const ft = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.048, 0.012), sashMat);
      ft.position.set(k * (ts.w * 0.3), -ts.len - 0.02, 0);
      tGrp.add(ft);
    }
    hips.add(tGrp);
    sashTails.push(tGrp);
  }

  // === HIP GEAR: Faceted Terracotta Water Canteen (left hip, +X) + Faceted Leather Pouch (right hip, -X) ===
  if (isShepherdTraveler || opts.isPlayer) {
    // Left hip (+X, viewer's right when facing +Z): faceted terracotta water canteen with cork stopper!
    const canteenGrp = new THREE.Group();
    canteenGrp.position.set(0.24, -0.105, 0.095);
    canteenGrp.rotation.z = 0.34;
    canteenGrp.rotation.x = 0.12;
    const flaskGeo = createFacetedLoft(
      [
        { y: -0.11, rx: 0.045, rz: 0.042 },
        { y: -0.04, rx: 0.095, rz: 0.082 },
        { y: 0.04, rx: 0.072, rz: 0.064 },
        { y: 0.10, rx: 0.026, rz: 0.026 },
        { y: 0.13, rx: 0.032, rz: 0.032 },
      ],
      8,
      true,
      true
    );
    const flask = new THREE.Mesh(flaskGeo, mats.terracottaClayMat);
    flask.castShadow = true;
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.018, 0.032, 6), mats.crookWoodMat);
    cork.position.y = 0.145;
    const collarCord = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 4, 8), mats.leatherMat);
    collarCord.rotation.x = Math.PI / 2;
    collarCord.position.y = 0.105;
    canteenGrp.add(flask, cork, collarCord);
    hips.add(canteenGrp);

    // Right hip (-X, viewer's left when facing +Z): faceted taupe-gray leather travel pouch!
    const pouchGrp = new THREE.Group();
    pouchGrp.position.set(-0.245, -0.105, 0.075);
    pouchGrp.rotation.z = -0.24;
    const bagGeo = createFacetedLoft(
      [
        { y: -0.105, rx: 0.048, rz: 0.038 },
        { y: -0.04, rx: 0.078, rz: 0.056 },
        { y: 0.045, rx: 0.062, rz: 0.044 },
        { y: 0.09, rx: 0.042, rz: 0.03 },
      ],
      6,
      true,
      true
    );
    const bag = new THREE.Mesh(bagGeo, mats.pouchMat);
    bag.castShadow = true;
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.075), mats.leatherMat);
    flap.position.set(0, 0.06, 0.01);
    pouchGrp.add(bag, flap);
    hips.add(pouchGrp);
  }

  // === 2. ARTICULATED 2-BONE FACETED LEGS & ANKLE-WRAPPED LEATHER SANDALS ===
  const useBronzeGreaves = isGoliathArmor;
  const buildLeg = (side: -1 | 1) => {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.122, -0.02, 0);

    // Sculpted faceted thigh (broad muscular upper -> crisp angular knee)
    const thighGeo = createFacetedLoft(
      [
        { y: 0.0, rx: 0.095, rz: 0.102 },
        { y: -0.22, rx: 0.084, rz: 0.09 },
        { y: -0.40, rx: 0.068, rz: 0.074 },
      ],
      7,
      true,
      true
    );
    const thighMesh = new THREE.Mesh(thighGeo, useBronzeGreaves ? mats.bronzeMat : skinMat);
    thighMesh.castShadow = true;
    thigh.add(thighMesh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);

    // Sculpted faceted knee cap + defined anatomical calf tapering to slim ankle!
    const shinGeo = createFacetedLoft(
      [
        { y: 0.02, rx: 0.066, rz: 0.074, zOff: 0.008 },
        { y: -0.08, rx: 0.072, rz: 0.082, zOff: -0.006 },
        { y: -0.17, rx: 0.076, rz: 0.088, zOff: -0.014 }, // Faceted calf muscle!
        { y: -0.32, rx: 0.052, rz: 0.06, zOff: -0.006 },
        { y: -0.43, rx: 0.045, rz: 0.052, zOff: 0.0 },
      ],
      7,
      true,
      true
    );
    const shinMesh = new THREE.Mesh(
      shinGeo,
      useBronzeGreaves ? (isGoliath ? mats.goldMat : mats.bronzeMat) : skinMat
    );
    shinMesh.castShadow = true;
    knee.add(shinMesh);

    if (useBronzeGreaves) {
      const kneePlate = new THREE.Mesh(new THREE.OctahedronGeometry(0.074, 0), mats.goldMat);
      kneePlate.scale.set(0.95, 1.05, 0.72);
      kneePlate.position.set(0, 0.0, 0.058);
      knee.add(kneePlate);
    } else {
      // Three wrapped saddle-leather ankle sandal straps rising up the lower shin (reference match!)
      for (let st = 0; st < 3; st++) {
        const strap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.052 - st * 0.002, 0.05 - st * 0.002, 0.017, 7),
          mats.leatherMat
        );
        strap.position.set(0, -0.345 - st * 0.036, -0.002);
        strap.rotation.z = (st % 2 === 0 ? 1 : -1) * 0.06;
        knee.add(strap);
      }
    }

    // Grounded Faceted Desert Leather Sandal + Bare Sculpted Foot (bottom flush at y = -0.52 -> world y = 0.0)
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.024, 0.242), mats.leatherMat);
    sole.position.set(0, -0.508, 0.058);
    sole.castShadow = true;
    knee.add(sole);

    const footGeo = createFacetedLoft(
      [
        { y: -0.494, rx: 0.048, rz: 0.112, zOff: 0.056 },
        { y: -0.456, rx: 0.045, rz: 0.096, zOff: 0.044 },
        { y: -0.425, rx: 0.044, rz: 0.058, zOff: 0.005 },
      ],
      6,
      true,
      true
    );
    const footMesh = new THREE.Mesh(footGeo, useBronzeGreaves ? mats.darkLeatherMat : skinMat);
    footMesh.castShadow = true;
    knee.add(footMesh);

    // Crossed leather sandal vamp straps over the instep & toes
    const frontStrap = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.018, 0.028), mats.leatherMat);
    frontStrap.position.set(0, -0.472, 0.106);
    const midStrap = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.018, 0.028), mats.leatherMat);
    midStrap.position.set(0, -0.458, 0.052);
    const bridgeStrap = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.018, 0.082), mats.leatherMat);
    bridgeStrap.position.set(0, -0.464, 0.078);
    knee.add(frontStrap, midStrap, bridgeStrap);

    thigh.add(knee);
    hips.add(thigh);
    return { thigh, knee };
  };

  // Anatomically right-handed when facing +Z: right leg is -X, left leg is +X
  const rightLeg = buildLeg(-1);
  const leftLeg = buildLeg(1);

  // === 3. ATHLETIC FACETED SPINE / TORSO + HEXAGONAL BRONZE SCALE CUIRASS & X-HARNESS ===
  const spine = new THREE.Group();
  spine.position.y = 0.05;
  hips.add(spine);

  // Sculpted heroic broad-shouldered tapered torso prism
  const torsoGeo = createFacetedLoft(
    [
      { y: 0.0, rx: 0.185, rz: 0.132 },
      { y: 0.16, rx: 0.205, rz: 0.145 },
      { y: 0.34, rx: 0.248, rz: 0.165, squashFront: 0.94 },
      { y: 0.48, rx: 0.268, rz: 0.162, squashFront: 0.9 },
      { y: 0.54, rx: 0.175, rz: 0.12 },
    ],
    10,
    true,
    true
  );

  // Choose torso armor/garment style:
  // Default traveler / player wears the iconic HEXAGONAL BRONZE SCALE ARMOR CUIRASS!
  const wearScaleCuirass =
    opts.isPlayer
      ? !isEphod
      : isWarrior || opts.npcId === "npc_bezalel" || opts.npcId === "npc_jacob";

  const torsoBaseMat = wearScaleCuirass
    ? isGoliathArmor
      ? mats.gildedScaleArmorMat
      : mats.scaleArmorMat
    : isEphod
      ? mats.linenMat
      : tunicMat;

  const torsoMesh = new THREE.Mesh(torsoGeo, torsoBaseMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  spine.add(torsoMesh);

  // Visible cream linen tunic neckline collar poking out above the bronze armor chest!
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.145, 0.06, 8),
    tunicMat
  );
  collar.position.y = 0.52;
  spine.add(collar);

  if (wearScaleCuirass) {
    // Riveted dark-leather vest shoulder frames & trim edging (matches the reference cuirass!)
    for (const sx of [-1, 1]) {
      const shStrap = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.055, 0.25), mats.leatherMat);
      shStrap.position.set(sx * 0.172, 0.505, 0.0);
      shStrap.rotation.z = -sx * 0.22;
      shStrap.castShadow = true;
      spine.add(shStrap);

      // Bronze rivets on the front shoulder leather tabs
      const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.022, 6), mats.goldMat);
      rivet.rotation.x = Math.PI / 2;
      rivet.position.set(sx * 0.165, 0.455, 0.135);
      spine.add(rivet);

      // Side leather cuirass trim border along the ribs
      const sideTrim = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.44, 0.19), mats.leatherMat);
      sideTrim.position.set(sx * 0.232, 0.25, 0);
      sideTrim.rotation.z = sx * 0.14;
      spine.add(sideTrim);
    }

    // Iconic Crossed Leather X-Harness Baldric Straps across front & back of scale armor!
    for (const dir of [-1, 1]) {
      const frontStrap = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.58, 0.024), mats.leatherMat);
      frontStrap.position.set(0, 0.25, 0.162);
      frontStrap.rotation.z = dir * 0.58;
      frontStrap.castShadow = true;
      spine.add(frontStrap);

      const backStrap = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.58, 0.024), mats.leatherMat);
      backStrap.position.set(0, 0.25, -0.158);
      backStrap.rotation.z = -dir * 0.58;
      spine.add(backStrap);
    }

    // Central brass harness stud where the X-straps cross
    const xStud = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.028, 6), mats.bronzeMat);
    xStud.rotation.x = Math.PI / 2;
    xStud.position.set(0, 0.25, 0.17);
    spine.add(xStud);
  } else if (isEphod) {
    // Embroidered Levitical Linen Ephod with Sapphire-Blue & Gold Breastplate (Urim/Thummim!)
    const ephodFront = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.05), mats.royalBlueTapestryMat);
    ephodFront.position.set(0, 0.26, 0.155);
    const ephodBack = ephodFront.clone();
    ephodBack.position.z = -0.155;
    const breastplate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.045), mats.goldMat);
    breastplate.position.set(0, 0.34, 0.178);
    spine.add(ephodFront, ephodBack, breastplate);
  } else {
    // Simple desert shepherd/hunter diagonal leather sling strap across linen tunic
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.58, 0.028), mats.leatherMat);
    strap.position.set(0, 0.26, 0.16);
    strap.rotation.z = 0.55;
    spine.add(strap);
  }

  // === BACKPACK & HORIZONTAL SPIRAL-ROLLED BEDROLL (Traveler/Player & Explorer NPCs!) ===
  let cloakSegments: THREE.Group[] = [];
  if (isGoliath || isWarrior || opts.npcId === "npc_eli" || opts.npcId === "npc_elisha") {
    const cloakMat = isWarrior
      ? mats.crimsonTapestryMat
      : opts.npcId === "npc_eli"
        ? mats.royalBlueTapestryMat
        : mats.bedouinTentMat;
    cloakSegments = buildFacetedCloak(spine, cloakMat, isWarrior ? mats.goldMat : trimMat, 1.1, 0.28, 0.28);
  } else if (opts.isPlayer || opts.npcId === "npc_jacob" || opts.npcId === "npc_esau") {
    // Faceted burlap & leather field pack on upper back
    const packGrp = new THREE.Group();
    packGrp.position.set(0, 0.27, -0.22);

    const packBody = new THREE.Mesh(
      createFacetedLoft(
        [
          { y: -0.19, rx: 0.155, rz: 0.088 },
          { y: 0.02, rx: 0.175, rz: 0.102 },
          { y: 0.17, rx: 0.158, rz: 0.092 },
        ],
        6,
        true,
        true
      ),
      mats.bedrollMat
    );
    packBody.castShadow = true;
    packGrp.add(packBody);

    // Pack leather binding straps
    for (const px of [-0.085, 0.085]) {
      const ps = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.36, 0.21), mats.leatherMat);
      ps.position.set(px, 0, 0);
      packGrp.add(ps);
    }

    // Iconic HORIZONTAL ROLLED WOVEN BEDROLL sitting proudly above both shoulders (reference match!)
    const bedrollGeo = new THREE.CylinderGeometry(0.112, 0.112, 0.68, 10);
    bedrollGeo.rotateZ(Math.PI / 2);
    const bedrollMesh = new THREE.Mesh(bedrollGeo, [
      mats.bedrollMat,
      mats.bedrollEndMat,
      mats.bedrollEndMat,
    ]);
    bedrollMesh.position.set(0, 0.29, 0.01);
    bedrollMesh.castShadow = true;
    packGrp.add(bedrollMesh);

    // Twin leather bedroll cinch loops
    for (const bx of [-0.17, 0.17]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.016, 4, 10), mats.leatherMat);
      loop.rotation.y = Math.PI / 2;
      loop.position.set(bx, 0.29, 0.01);
      packGrp.add(loop);
    }

    spine.add(packGrp);
  }

  // === 4. CHISELED FACETED HEAD + ANGULAR BEARD + DRAPED KEFFIYEH & BRAIDED AGAL ===
  const head = new THREE.Group();
  head.position.y = 0.55;
  spine.add(head);

  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.12, 7), skinMat);
  neckMesh.position.y = 0.04;
  head.add(neckMesh);

  // Chiseled angular low-poly human skull (NOT a smooth ball — sculpted brow, cheeks, jaw!)
  const skullGeo = new THREE.SphereGeometry(0.148, 10, 7);
  const sPos = skullGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    let x = sPos.getX(i);
    let y = sPos.getY(i);
    let z = sPos.getZ(i);
    // Heroic noble head proportions (elongated vertically, chiseled tapering jaw)
    y *= 1.18;
    x *= 0.92;
    if (y < -0.02) {
      const jawTaper = Math.max(0.64, 1 + y * 1.45);
      x *= jawTaper;
      z *= Math.max(0.76, jawTaper + 0.08);
    }
    // Slight angular brow prominence on +Z forehead
    if (z > 0.06 && y > 0.02 && y < 0.09) {
      z += 0.014;
    }
    sPos.setXYZ(i, x, y, z);
  }
  const facetedSkull = skullGeo.toNonIndexed();
  skullGeo.dispose();
  facetedSkull.computeVertexNormals();
  const skullMesh = new THREE.Mesh(facetedSkull, faceMat);
  skullMesh.position.y = 0.205;
  skullMesh.castShadow = true;
  head.add(skullMesh);

  // Crisp chiseled faceted nose bridge positioned cleanly between eyes & mustache
  const noseGeo = new THREE.ConeGeometry(0.023, 0.056, 4);
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.position.set(0, 0.194, 0.145);
  nose.rotation.x = 0.14;
  nose.scale.set(0.76, 1.0, 0.85);
  head.add(nose);

  // Chiseled angular 3D low-poly jawline beard framing cheeks & chin smoothly (reference match!)
  if (defaultBeard) {
    const beardMat = facetedMat(defaultBeard, { roughness: 0.9 });
    const beardGeo = createFacetedLoft(
      [
        { y: 0.032, rx: 0.075, rz: 0.072, zOff: 0.072 },
        { y: 0.088, rx: 0.125, rz: 0.098, zOff: 0.058 },
        { y: 0.148, rx: 0.138, rz: 0.094, zOff: 0.038 },
      ],
      7,
      true,
      true
    );
    const beard = new THREE.Mesh(beardGeo, beardMat);
    beard.castShadow = true;
    head.add(beard);
  }

  // Headgear: Philistine Crested Bronze War Helm OR Draped Faceted Keffiyeh + Braided Agal!
  if (isWarrior) {
    const helmGeo = createFacetedLoft(
      [
        { y: 0.17, rx: 0.168, rz: 0.175 },
        { y: 0.28, rx: 0.165, rz: 0.172 },
        { y: 0.36, rx: 0.118, rz: 0.124 },
        { y: 0.41, rx: 0.025, rz: 0.025 },
      ],
      8,
      true,
      false
    );
    const helm = new THREE.Mesh(helmGeo, isGoliath ? mats.goldMat : mats.bronzeMat);
    helm.castShadow = true;
    head.add(helm);

    // Swept faceted crimson war plume crest
    const plumePts = [
      new THREE.Vector3(0, 0.36, 0.1),
      new THREE.Vector3(0, 0.49, 0.0),
      new THREE.Vector3(0, 0.46, -0.15),
      new THREE.Vector3(0, 0.28, -0.24),
      new THREE.Vector3(0, 0.1, -0.25),
    ];
    const plume = new THREE.Mesh(
      createFacetedPolylineTube(plumePts, 0.042, 0.022, 5),
      facetedMat("#a8241b", { roughness: 0.8 })
    );
    plume.castShadow = true;
    head.add(plume);

    const browBand = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.018, 4, 8), mats.goldMat);
    browBand.rotation.x = Math.PI / 2;
    browBand.position.y = 0.23;
    head.add(browBand);
  } else {
    const keffiyehMat = opts.npcId === "npc_eli" ? mats.getWovenLinenMaterial("#f4ede0") : mats.linenMat;

    // Faceted crown cap of the Keffiyeh headscarf
    const crownGeo = createFacetedLoft(
      [
        { y: 0.245, rx: 0.164, rz: 0.172, zOff: -0.008 },
        { y: 0.32, rx: 0.154, rz: 0.162, zOff: -0.012 },
        { y: 0.375, rx: 0.105, rz: 0.11, zOff: -0.014 },
        { y: 0.402, rx: 0.02, rz: 0.02, zOff: -0.014 },
      ],
      9,
      true,
      false
    );
    const crown = new THREE.Mesh(crownGeo, keffiyehMat);
    crown.castShadow = true;
    head.add(crown);

    // Continuous sculpted faceted Keffiyeh drape sweeping cleanly from temples onto shoulders!
    const backDrapeGeo = new THREE.CylinderGeometry(
      0.16,
      0.228,
      0.32,
      9,
      2,
      true,
      Math.PI * 0.35,
      Math.PI * 1.3
    );
    const dPos = backDrapeGeo.attributes.position;
    for (let i = 0; i < dPos.count; i++) {
      const dy = dPos.getY(i);
      const dx = dPos.getX(i);
      const dz = dPos.getZ(i);
      const ang = Math.atan2(dx, dz);
      const drop = Math.max(0, (0.16 - dy) / 0.32);
      const fold = 1 + Math.sin(ang * 5) * 0.045 * drop;
      dPos.setXYZ(i, dx * fold, dy, dz * fold);
    }
    const facetedDrape = backDrapeGeo.toNonIndexed();
    backDrapeGeo.dispose();
    facetedDrape.computeVertexNormals();
    const backDrape = new THREE.Mesh(facetedDrape, keffiyehMat);
    backDrape.position.set(0, 0.135, -0.018);
    backDrape.castShadow = true;
    head.add(backDrape);

    // Double-cord dark brown braided Agal headband (or gleaming Ophir Gold Circlet with emerald!)
    const isCirclet = opts.headId === "ophir_circlet";
    const agalMat = isCirclet ? mats.goldMat : mats.darkLeatherMat;
    const agal1 = new THREE.Mesh(new THREE.TorusGeometry(0.165, isCirclet ? 0.022 : 0.017, 5, 12), agalMat);
    agal1.rotation.x = Math.PI / 2 + 0.1;
    agal1.position.set(0, 0.308, -0.01);
    head.add(agal1);

    if (!isCirclet) {
      const agal2 = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.015, 5, 12), agalMat);
      agal2.rotation.x = Math.PI / 2 + 0.1;
      agal2.position.set(0, 0.332, -0.012);
      head.add(agal2);
    } else {
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.042, 0),
        facetedMat("#2dd4bf", { emissive: "#0d9488", emissiveIntensity: 0.65, roughness: 0.18, metalness: 0.3 })
      );
      gem.position.set(0, 0.314, 0.165);
      head.add(gem);
    }
  }

  // === 5. ARTICULATED 2-BONE FACETED ARMS + SHORT LINEN SLEEVES + WRIST BRACER + HANDS ===
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.295, 0.455, 0);

    // Short flared faceted woven linen sleeve (or faceted bronze pauldron for heavy warriors!)
    if (isGoliathArmor) {
      const pauldron = new THREE.Mesh(
        createFacetedLoft(
          [
            { y: -0.14, rx: 0.115, rz: 0.115 },
            { y: -0.02, rx: 0.128, rz: 0.125 },
            { y: 0.06, rx: 0.085, rz: 0.088 },
          ],
          7,
          true,
          false
        ),
        isGoliath ? mats.goldMat : mats.bronzeMat
      );
      pauldron.rotation.z = -side * 0.22;
      pauldron.castShadow = true;
      shoulder.add(pauldron);
    } else {
      const sleeve = new THREE.Mesh(
        createFacetedLoft(
          [
            { y: -0.155, rx: 0.088, rz: 0.086 },
            { y: -0.045, rx: 0.084, rz: 0.084 },
            { y: 0.05, rx: 0.074, rz: 0.076 },
          ],
          7,
          true,
          false
        ),
        tunicMat
      );
      sleeve.rotation.z = -side * 0.1;
      sleeve.castShadow = true;
      shoulder.add(sleeve);
    }

    // Bare sculpted faceted deltoid & bicep
    const upperArmGeo = createFacetedLoft(
      [
        { y: -0.02, rx: 0.068, rz: 0.072 },
        { y: -0.14, rx: 0.064, rz: 0.068 },
        { y: -0.26, rx: 0.054, rz: 0.056 },
      ],
      6,
      true,
      true
    );
    const upperArm = new THREE.Mesh(upperArmGeo, skinMat);
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);

    // Sculpted faceted muscular forearm tapering cleanly to wrist
    const forearmGeo = createFacetedLoft(
      [
        { y: 0.01, rx: 0.055, rz: 0.058 },
        { y: -0.09, rx: 0.058, rz: 0.062 },
        { y: -0.24, rx: 0.042, rz: 0.046 },
      ],
      6,
      true,
      true
    );
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.castShadow = true;
    elbow.add(forearm);

    // Worn dark leather wrist bracer on right forearm (side === -1) and both forearms for warriors!
    if (side === -1 || isWarrior) {
      const bracer = new THREE.Mesh(
        new THREE.CylinderGeometry(0.056, 0.046, 0.105, 6),
        isGoliath ? mats.goldMat : mats.leatherMat
      );
      bracer.position.y = -0.185;
      bracer.castShadow = true;
      elbow.add(bracer);
    }

    // Chiseled faceted hand (angular palm + curled finger block + thumb)
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.076, 0.068), skinMat);
    palm.position.set(0, -0.275, 0.01);
    palm.castShadow = true;
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.042, 0.032), skinMat);
    thumb.position.set(-side * 0.028, -0.265, 0.042);
    thumb.rotation.x = 0.3;
    elbow.add(palm, thumb);

    shoulder.add(elbow);
    spine.add(shoulder);
    return { shoulder, elbow };
  };

  // True right-handed anatomy facing +Z: rightArm is -X (viewer's left), leftArm is +X (viewer's right)
  const rightArm = buildArm(-1);
  const leftArm = buildArm(1);

  // === 6. ICONIC FACETED WEAPONS, SHEPHERD'S CROOK STAFF & CONCENTRIC BRONZE SHIELD ===
  let weaponTip: THREE.Object3D | undefined;
  let travelStaff: THREE.Object3D | undefined;
  let beltTool: THREE.Object3D | undefined;
  let activeTool: THREE.Object3D | undefined;
  let isSpear = false;
  let isSling = false;
  let hasStaffPose = Boolean(opts.hasStaff);

  if (isWarrior) {
    isSpear = true;
    const spearGrp = new THREE.Group();
    spearGrp.position.set(0, -0.27, 0.04);
    spearGrp.rotation.x = Math.PI / 2 - 0.16;

    const shaftLen = isGoliath ? 2.85 : 2.25;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.036, shaftLen, 6),
      mats.crookWoodMat
    );
    shaft.position.y = shaftLen * 0.28;
    shaft.castShadow = true;
    spearGrp.add(shaft);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.13, 6), mats.goldMat);
    collar.position.y = shaftLen * 0.78;
    spearGrp.add(collar);

    const bladeGeo = new THREE.ConeGeometry(0.085, 0.48, 4);
    bladeGeo.scale(1.0, 1.0, 0.35);
    const spearTip = new THREE.Mesh(bladeGeo, isGoliath ? mats.ironMat : mats.bronzeMat);
    spearTip.position.y = shaftLen * 0.78 + 0.28;
    spearTip.castShadow = true;
    spearGrp.add(spearTip);

    const tipAnchor = new THREE.Object3D();
    tipAnchor.position.set(0, shaftLen * 0.78 + 0.48, 0);
    spearGrp.add(tipAnchor);
    weaponTip = tipAnchor;

    rightArm.elbow.add(spearGrp);
  } else if (opts.npcId === "npc_bezalel") {
    // Master artisan Bezalel's faceted bronze forging hammer
    const hammerGrp = new THREE.Group();
    hammerGrp.position.set(0, -0.27, 0.05);
    hammerGrp.rotation.x = Math.PI / 2.1;
    const hHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.54, 6), mats.crookWoodMat);
    hHandle.position.y = 0.18;
    const hHead = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.24), mats.bronzeMat);
    hHead.position.y = 0.42;
    hHead.castShadow = true;
    hammerGrp.add(hHandle, hHead);
    rightArm.elbow.add(hammerGrp);
  } else if (opts.hasStaff || (opts.isPlayer && !opts.weaponId)) {
    hasStaffPose = true;
    const staff = buildShepherdCrookStaff(mats);
    staff.position.set(-0.02, -0.26, 0.04);
    staff.rotation.y = -0.35;
    rightArm.elbow.add(staff);
  } else if (opts.weaponId === "bronze_hatchet" && opts.isPlayer) {
    // Starter Traveler Signature Look:
    // Carries the iconic Faceted Shepherd's Crook Staff while walking/idle (with Bronze Hatchet tucked at hip),
    // and smoothly swaps the Bronze Hatchet into the right hand when chopping/mining/fighting!
    hasStaffPose = true;
    const staff = buildShepherdCrookStaff(mats);
    staff.position.set(-0.02, -0.26, 0.04);
    staff.rotation.y = -0.35;
    rightArm.elbow.add(staff);
    travelStaff = staff;

    const handHatchet = buildFacetedHatchet(mats, false);
    handHatchet.group.position.set(0, -0.27, 0.06);
    handHatchet.group.rotation.x = Math.PI / 2.2;
    handHatchet.group.visible = false;
    rightArm.elbow.add(handHatchet.group);
    activeTool = handHatchet.group;
    weaponTip = handHatchet.tipAnchor;

    const hipHatchet = buildFacetedHatchet(mats, false);
    hipHatchet.group.scale.setScalar(0.76);
    hipHatchet.group.position.set(-0.08, 0.0, -0.175);
    hipHatchet.group.rotation.set(0.12, 0.0, 1.05);
    hips.add(hipHatchet.group);
    beltTool = hipHatchet.group;
  } else if (opts.weaponId) {
    const weaponGrp = new THREE.Group();
    weaponGrp.position.set(0, -0.27, 0.06);
    weaponGrp.rotation.x = Math.PI / 2.2;

    if (opts.weaponId === "shepherd_sling") {
      isSling = true;
      const slingPts = [
        new THREE.Vector3(-0.02, 0, 0),
        new THREE.Vector3(-0.09, 0.22, 0.03),
        new THREE.Vector3(0, 0.4, 0),
        new THREE.Vector3(0.09, 0.22, -0.03),
        new THREE.Vector3(0.02, 0, 0),
      ];
      const cord = new THREE.Mesh(createFacetedPolylineTube(slingPts, 0.014, 0.014, 5), mats.leatherMat);
      const cradle = new THREE.Mesh(new THREE.OctahedronGeometry(0.064, 0), mats.leatherMat);
      cradle.scale.set(1.25, 0.48, 0.85);
      cradle.position.set(0, 0.4, 0);
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.05, 0), mats.ironMat);
      stone.position.set(0, 0.42, 0);
      weaponGrp.add(cord, cradle, stone);

      const tipAnchor = new THREE.Object3D();
      tipAnchor.position.set(0, 0.44, 0);
      weaponGrp.add(tipAnchor);
      weaponTip = tipAnchor;
    } else if (opts.weaponId === "bronze_dagger") {
      // Faceted Canaanite Curved Khopesh / Bronze Shortblade
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.16, 6), mats.leatherMat);
      const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), mats.goldMat);
      pommel.position.y = -0.1;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.04), mats.goldMat);
      guard.position.y = 0.09;

      const bShape = new THREE.Shape();
      bShape.moveTo(-0.028, 0);
      bShape.lineTo(0.028, 0);
      bShape.lineTo(0.062, 0.26);
      bShape.lineTo(0.008, 0.54);
      bShape.lineTo(-0.036, 0.26);
      bShape.closePath();
      const bladeGeo = new THREE.ExtrudeGeometry(bShape, {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.008,
        bevelSegments: 1,
      });
      bladeGeo.center();
      const blade = new THREE.Mesh(bladeGeo, mats.bronzeMat);
      blade.position.y = 0.36;
      blade.castShadow = true;
      weaponGrp.add(hilt, pommel, guard, blade);

      const tipAnchor = new THREE.Object3D();
      tipAnchor.position.set(0, 0.6, 0);
      weaponGrp.add(tipAnchor);
      weaponTip = tipAnchor;
    } else {
      const built = buildFacetedHatchet(mats, opts.weaponId === "elisha_iron_hatchet");
      weaponGrp.add(built.group);
      weaponTip = built.tipAnchor;
    }
    rightArm.elbow.add(weaponGrp);
  }

  // Faceted Concentric-Ring Bronze Round Shield on Left Forearm (+X side, boss facing boldly outward +X/+Z!)
  // Player wears the iconic desert traveler bronze shield by default and upgrades to a larger gilded buckler when equipped!
  if (opts.shieldId || isWarrior || opts.isPlayer) {
    const isUpgradedBuckler = Boolean(opts.shieldId) || isGoliath;
    const shieldR = isGoliath ? 0.52 : opts.shieldId ? 0.41 : 0.37;
    const shieldGrp = buildFacetedBronzeShield(mats, shieldR, isUpgradedBuckler);
    // Rotate +Y boss normal to +X (outward) via Z = -PI/2, then turn toward +Z (front) via negative Y!
    shieldGrp.rotation.order = "YXZ";
    shieldGrp.position.set(0.085, -0.18, 0.075);
    shieldGrp.rotation.z = -Math.PI / 2 + 0.08;
    shieldGrp.rotation.y = -0.58;
    leftArm.elbow.add(shieldGrp);
  } else if (opts.npcId === "npc_eli") {
    // Scribe Eli carries a rolled sacred parchment scroll in his left hand
    const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.34, 7), mats.linenMat);
    scroll.rotation.x = Math.PI / 2;
    scroll.position.set(0, -0.27, 0.06);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.05, 7), mats.goldMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, -0.27, 0.06);
    leftArm.elbow.add(scroll, band);
  }

  // Radiant Faceted Overhead Living Prayer Sigil
  const prayerSigil = new THREE.Group();
  prayerSigil.position.y = 2.46;
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    new THREE.MeshBasicMaterial({ color: "#e5b83b" })
  );
  gem.name = "prayerGem";
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.26, 0.025, 4, 12),
    new THREE.MeshBasicMaterial({ color: "#e5b83b", transparent: true, opacity: 0.78 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.name = "prayerRing";
  prayerSigil.add(gem, ring);
  prayerSigil.visible = false;
  prayerSigil.name = "prayerSigil";
  root.add(prayerSigil);

  return {
    kind: "humanoid",
    root,
    hips,
    spine,
    head,
    leftThigh: leftLeg.thigh,
    leftKnee: leftLeg.knee,
    rightThigh: rightLeg.thigh,
    rightKnee: rightLeg.knee,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    cloakSegments,
    sashTails,
    travelStaff,
    beltTool,
    activeTool,
    weaponTip,
    prayerSigil,
    isGoliath,
    isSpear,
    isSling,
    hasStaff: hasStaffPose,
  };
}

/**
 * Builds crisp faceted low-poly desert monsters (Desert Jackals, Judean Hill Lions,
 * Philistine Scouts, and the towering Champion of Gath!).
 */
export function buildAlbionMonster(
  species: MonsterRuntimeState["species"],
  scale: number,
  mats: AlbionMaterialPack
): CharacterRig {
  if (species === "philistine_scout" || species === "goliath") {
    const isGoliath = species === "goliath";
    const rig = buildAlbionHumanoid(mats, {
      robeColor: isGoliath ? "#8f2119" : "#7d2c20",
      trimColor: "#e5b83b",
      skinColor: "#c99268",
      beardColor: isGoliath ? "#241914" : "#3a261b",
      isWarrior: true,
      isGoliath,
    });
    rig.root.scale.setScalar(scale);
    return rig;
  }

  // === FACETED ARTICULATED DESERT QUADRUPED (JACKAL OR JUDEAN LION) ===
  const isLion = species === "lion";
  const root = new THREE.Group();
  addContactShadow(root, mats, isLion ? 1.08 : 0.78);

  const coat = facetedMat(isLion ? "#cfa050" : "#bfa070", { roughness: 0.88 });
  const bellyCoat = facetedMat(isLion ? "#dfc28a" : "#d8c39b", { roughness: 0.9 });
  const darkCoat = facetedMat(isLion ? "#784822" : "#5e452b", { roughness: 0.92 });
  const noseMat = facetedMat("#261b14", { roughness: 0.45 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: isLion ? "#fbbf24" : "#fde047" });

  const body = new THREE.Group();
  body.position.y = 0.64;
  root.add(body);

  // Sculpted angular 7-sided quadruped torso (deep chest -> lean flank -> muscular hindquarters)
  const torsoGeo = createFacetedLoft(
    [
      { y: -0.58, rx: 0.14, rz: 0.16 },
      { y: -0.34, rx: 0.24, rz: 0.26 },
      { y: -0.02, rx: 0.2, rz: 0.22 },
      { y: 0.28, rx: 0.27, rz: 0.29 },
      { y: 0.52, rx: 0.2, rz: 0.22 },
    ],
    7,
    true,
    true
  );
  torsoGeo.rotateX(Math.PI / 2);
  const torsoMesh = new THREE.Mesh(torsoGeo, coat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  body.add(torsoMesh);

  // Lighter faceted underbelly plate
  const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.68, 6), bellyCoat);
  belly.rotation.x = Math.PI / 2;
  belly.position.set(0, -0.1, 0);
  body.add(belly);

  // Muscular Faceted Neck + Angular Head & Wedge Snout
  const neck = new THREE.Group();
  neck.position.set(0, 0.15, 0.45);
  body.add(neck);

  const neckMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(isLion ? 0.15 : 0.1, isLion ? 0.2 : 0.14, 0.34, 6),
    isLion ? darkCoat : coat
  );
  neckMesh.rotation.x = 0.62;
  neckMesh.position.set(0, 0.12, 0.1);
  neckMesh.castShadow = true;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.set(0, 0.24, 0.24);
  neck.add(head);

  const cranium = new THREE.Mesh(new THREE.DodecahedronGeometry(isLion ? 0.2 : 0.155, 0), coat);
  cranium.scale.set(0.95, 0.9, 1.08);
  cranium.castShadow = true;
  head.add(cranium);

  const snout = new THREE.Mesh(
    new THREE.CylinderGeometry(isLion ? 0.068 : 0.044, isLion ? 0.112 : 0.088, isLion ? 0.22 : 0.26, 5),
    isLion ? bellyCoat : coat
  );
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.04, isLion ? 0.19 : 0.21);
  snout.castShadow = true;
  head.add(snout);

  const noseTip = new THREE.Mesh(new THREE.OctahedronGeometry(isLion ? 0.042 : 0.032, 0), noseMat);
  noseTip.position.set(0, -0.015, isLion ? 0.3 : 0.34);
  head.add(noseTip);

  for (const ex of [-0.075, 0.075]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.022, 0.022), eyeMat);
    eye.position.set(ex, 0.04, isLion ? 0.15 : 0.12);
    head.add(eye);
  }

  if (isLion) {
    // Dramatic low-poly faceted lion mane collar (angular crystalline polyhedral spikes!)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 5), darkCoat);
      tuft.position.set(Math.cos(a) * 0.19, Math.sin(a) * 0.19, -0.05);
      tuft.rotation.z = a - Math.PI / 2;
      tuft.rotation.x = -0.35;
      tuft.castShadow = true;
      head.add(tuft);
    }
    for (const ex of [-0.13, 0.13]) {
      const ear = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), coat);
      ear.position.set(ex, 0.17, 0.02);
      head.add(ear);
    }
  } else {
    // Tall sharp triangular faceted Desert Jackal ears
    for (const ex of [-0.095, 0.095]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.23, 4), darkCoat);
      ear.position.set(ex, 0.2, -0.01);
      ear.rotation.z = -ex * 1.4;
      ear.castShadow = true;
      head.add(ear);
    }
  }

  // 3-Bone Articulated Faceted Swishing Tail
  const tailSegments: THREE.Group[] = [];
  let tailParent: THREE.Group = body;
  for (let i = 0; i < 3; i++) {
    const seg = new THREE.Group();
    if (i === 0) {
      seg.position.set(0, 0.08, -0.54);
      seg.rotation.x = isLion ? -0.45 : -0.75;
    } else {
      seg.position.set(0, 0, -0.22);
    }
    const r = isLion ? 0.038 : 0.052 - i * 0.008;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r, 0.22, 5), i === 2 ? darkCoat : coat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.z = -0.11;
    seg.add(mesh);
    if (i === 2 && isLion) {
      const tuft = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), darkCoat);
      tuft.scale.set(0.85, 0.85, 1.4);
      tuft.position.z = -0.23;
      seg.add(tuft);
    }
    tailParent.add(seg);
    tailSegments.push(seg);
    tailParent = seg;
  }

  // 4 Articulated 2-Bone Faceted Legs + Angular Paws
  const buildQuadLeg = (lx: number, lz: number) => {
    const upper = new THREE.Group();
    upper.position.set(lx, -0.06, lz);
    const uMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(isLion ? 0.068 : 0.052, isLion ? 0.092 : 0.072, 0.3, 6),
      coat
    );
    uMesh.position.y = -0.14;
    uMesh.castShadow = true;
    upper.add(uMesh);

    const lower = new THREE.Group();
    lower.position.set(0, -0.28, 0);
    const lMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(isLion ? 0.048 : 0.036, isLion ? 0.065 : 0.048, 0.26, 6),
      coat
    );
    lMesh.position.y = -0.13;
    lMesh.castShadow = true;
    const paw = new THREE.Mesh(new THREE.BoxGeometry(isLion ? 0.13 : 0.095, 0.07, isLion ? 0.16 : 0.12), darkCoat);
    paw.position.set(0, -0.265, 0.035);
    lower.add(lMesh, paw);

    upper.add(lower);
    body.add(upper);
    return { upper, lower };
  };

  const fl = buildQuadLeg(-0.2, 0.34);
  const fr = buildQuadLeg(0.2, 0.34);
  const bl = buildQuadLeg(-0.19, -0.34);
  const br = buildQuadLeg(0.19, -0.34);

  root.scale.setScalar(scale);

  return {
    kind: "quadruped",
    root,
    body,
    neck,
    head,
    frontLeftUpper: fl.upper,
    frontLeftLower: fl.lower,
    frontRightUpper: fr.upper,
    frontRightLower: fr.lower,
    backLeftUpper: bl.upper,
    backLeftLower: bl.lower,
    backRightUpper: br.upper,
    backRightLower: br.lower,
    tailSegments,
    isLion,
  };
}

/**
 * Builds a crisp faceted low-poly Levantine Awassi desert sheep for Jacob's pasture!
 */
export function buildDesertSheep(mats: AlbionMaterialPack, yaw = 0, seed = 0): SheepRig {
  const root = new THREE.Group();
  root.rotation.y = yaw;
  addContactShadow(root, mats, 0.62);

  const woolMat = mats.getWovenLinenMaterial("#f2e9d6");
  const faceMat = facetedMat("#4a3829", { roughness: 0.88 });

  const body = new THREE.Group();
  body.position.y = 0.52;
  root.add(body);

  // Faceted boxy-polygonal woolly body
  const woolGeo = createFacetedLoft(
    [
      { y: -0.4, rx: 0.24, rz: 0.22 },
      { y: -0.15, rx: 0.34, rz: 0.31 },
      { y: 0.18, rx: 0.33, rz: 0.3 },
      { y: 0.38, rx: 0.22, rz: 0.21 },
    ],
    7,
    true,
    true
  );
  woolGeo.rotateX(Math.PI / 2);
  const wool = new THREE.Mesh(woolGeo, woolMat);
  wool.castShadow = true;
  wool.receiveShadow = true;
  body.add(wool);

  // Fat desert sheep tail
  const tail = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), woolMat);
  tail.position.set(0, -0.02, -0.42);
  body.add(tail);

  const neck = new THREE.Group();
  neck.position.set(0, 0.08, 0.34);
  body.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.06, 0.14);
  neck.add(head);

  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.115, 0.26, 6), faceMat);
  snout.rotation.x = Math.PI / 2.25;
  snout.castShadow = true;
  head.add(snout);

  const woolCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.115, 0), woolMat);
  woolCrown.position.set(0, 0.09, -0.04);
  head.add(woolCrown);

  // Drooping faceted Awassi sheep ears
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.14, 0.065), faceMat);
    ear.position.set(sx * 0.115, 0.01, -0.02);
    ear.rotation.z = sx * 0.45;
    head.add(ear);
  }

  for (const lx of [-0.15, 0.15]) {
    for (const lz of [-0.22, 0.2]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.44, 5), faceMat);
      leg.position.set(lx, -0.29, lz);
      leg.castShadow = true;
      body.add(leg);
    }
  }

  return { root, head, neck, body, baseYaw: yaw, seed };
}
