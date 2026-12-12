import * as THREE from "three";
import type { MonsterRuntimeState, MonumentDef, WorldResourceDef } from "@/shared/types";
import { getRiverCenterX, getTerrainHeight, WORLD_SIZE } from "@/shared/worldData";
import type { AlbionMaterialPack } from "./albionTextures";

// Smooth painterly material helper (NO harsh flatShading!)
function smoothMat(hex: string | number, extra?: THREE.MeshStandardMaterialParameters) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness: 0.8,
    metalness: 0.04,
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

export type CharacterRig = HumanoidRig | QuadrupedRig;

/**
 * Adds a soft Albion-style ground contact shadow decal under an object so nothing looks floating.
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
      opacity: 0.8,
    })
  );
  decal.rotation.x = -Math.PI / 2;
  decal.position.y = 0.04;
  group.add(decal);
}

/**
 * Creates a smooth, lush hand-painted Albion foliage canopy puff (warm golden top -> rich olive/emerald shadow base)
 * with smooth organic normals instead of jagged low-poly icosahedron facets.
 */
function createPaintedFoliageMesh(
  radius: number,
  topHex: string,
  midHex: string,
  bottomHex: string,
  squashY = 0.68
): THREE.Mesh {
  const geo = new THREE.SphereGeometry(radius, 16, 12);
  const pos = geo.attributes.position;
  const colors: number[] = [];
  const cTop = new THREE.Color(topHex);
  const cMid = new THREE.Color(midHex);
  const cBot = new THREE.Color(bottomHex);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Soft organic billowy cloud-like foliage lobes
    const angle = Math.atan2(z, x);
    const wave =
      1 +
      Math.sin(angle * 3 + y * 2.2) * 0.1 +
      Math.cos(x * 2.6 - z * 2.4) * 0.08 +
      Math.sin(y * 3.5) * 0.05;
    x *= wave;
    y *= wave * squashY;
    z *= wave;
    pos.setXYZ(i, x, y, z);

    const t = Math.max(0, Math.min(1, (y / (radius * squashY) + 1) * 0.5));
    const sunBias = Math.max(0, Math.min(1, t * 0.82 + (x / radius) * 0.12 + 0.1));
    if (sunBias > 0.5) {
      tmp.copy(cMid).lerp(cTop, (sunBias - 0.5) * 2);
    } else {
      tmp.copy(cBot).lerp(cMid, sunBias * 2);
    }
    colors.push(tmp.r, tmp.g, tmp.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Creates a smooth tapered tube along a 3D spline (for curved tree trunks, gnarled branches, & crook staffs).
 */
function createTaperedSplineTube(
  points: THREE.Vector3[],
  rBottom: number,
  rTop: number,
  tubularSegments = 14,
  radialSegments = 10
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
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
      const px = center.x + radius * (cos * N.x + sin * B.x);
      const py = center.y + radius * (cos * N.y + sin * B.y);
      const pz = center.z + radius * (cos * N.z + sin * B.z);
      positions.push(px, py, pz);
      uvs.push(j / radialSegments, t * 2.5);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved multi-blade Albion meadow grass tuft geometry (3 curved tapering blades per tuft).
 */
export function createCurvedGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const blades = [
    { angle: 0.2, lean: 0.16, h: 0.44, w: 0.065 },
    { angle: 2.35, lean: 0.2, h: 0.36, w: 0.055 },
    { angle: 4.4, lean: 0.14, h: 0.48, w: 0.06 },
  ];

  for (const b of blades) {
    const cx = Math.cos(b.angle);
    const cz = Math.sin(b.angle);
    const px = -cz;
    const pz = cx;
    const segs = 3;

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const width = b.w * (1 - t * 0.92);
      const curveOut = t * t * b.lean;
      const y = t * b.h;
      const ox = cx * curveOut;
      const oz = cz * curveOut;

      positions.push(ox - px * width, y, oz - pz * width);
      positions.push(ox + px * width, y, oz + pz * width);
      normals.push(0, 1, 0, 0, 1, 0);
    }

    for (let s = 0; s < segs; s++) {
      const a = vertOffset + s * 2;
      const bIdx = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, bIdx, c, bIdx, d, c);
    }
    vertOffset += (segs + 1) * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to create a curved 3-bone flowing cloth cloak attached to the upper back.
 */
function buildArticulatedCloak(
  parent: THREE.Group,
  material: THREE.Material,
  trimMat: THREE.Material,
  widthArc = 1.05,
  segHeight = 0.27,
  topRadius = 0.33
): THREE.Group[] {
  const segments: THREE.Group[] = [];
  let prevParent: THREE.Group = parent;

  for (let i = 0; i < 3; i++) {
    const segGroup = new THREE.Group();
    if (i === 0) {
      segGroup.position.set(0, 0.42, -0.14);
      segGroup.rotation.x = 0.14;
    } else {
      segGroup.position.set(0, -segHeight + 0.02, -0.025);
      segGroup.rotation.x = 0.05;
    }

    const rTop = topRadius + i * 0.045;
    const rBot = rTop + 0.05;
    const clothGeo = new THREE.CylinderGeometry(
      rTop,
      rBot,
      segHeight,
      12,
      2,
      true,
      Math.PI - widthArc * 0.5,
      widthArc
    );
    clothGeo.translate(0, -segHeight * 0.5, 0.16);
    const clothMesh = new THREE.Mesh(clothGeo, material);
    clothMesh.castShadow = true;
    clothMesh.receiveShadow = true;
    segGroup.add(clothMesh);

    if (i === 2) {
      const trimGeo = new THREE.CylinderGeometry(
        rBot - 0.005,
        rBot + 0.008,
        0.055,
        12,
        1,
        true,
        Math.PI - widthArc * 0.5,
        widthArc
      );
      trimGeo.translate(0, -segHeight + 0.025, 0.16);
      segGroup.add(new THREE.Mesh(trimGeo, trimMat));
    }

    prevParent.add(segGroup);
    segments.push(segGroup);
    prevParent = segGroup;
  }

  return segments;
}

/**
 * Smooth, heroically proportioned Albion Online-style sculpted humanoid with expressive painted face,
 * smooth LatheGeometry pleated tunic, 2-bone knees & elbows, and 3-bone flowing cloak!
 */
export function buildAlbionHumanoid(
  mats: AlbionMaterialPack,
  opts: {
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
  }
): HumanoidRig {
  const root = new THREE.Group();
  addContactShadow(root, mats, opts.isGoliath ? 1.45 : 0.72);

  const skinHex = opts.skinColor || "#d9a77e";
  const skinMat = smoothMat(skinHex, { roughness: 0.76 });
  const faceMat = mats.getFaceMaterial(skinHex, opts.beardColor, Boolean(opts.isWarrior || opts.isGoliath));

  const robeMat = new THREE.MeshStandardMaterial({
    map: mats.tunicTex,
    bumpMap: mats.tunicTex,
    bumpScale: 0.025,
    color: opts.robeColor,
    roughness: 0.84,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    map: mats.tunicTex,
    bumpMap: mats.tunicTex,
    bumpScale: 0.02,
    color: opts.trimColor || "#e5bc54",
    roughness: 0.72,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const leatherMat = smoothMat("#5c3d24", { roughness: 0.82 });
  const bootMat = smoothMat("#422a18", { roughness: 0.8 });
  const isBronzeArmor = opts.bodyId === "goliath_greaves" || Boolean(opts.isGoliath || opts.isWarrior);

  // === HIPS (Pelvis root for natural walk bounce, hip sway & twist) ===
  const hips = new THREE.Group();
  hips.position.y = 0.78;
  root.add(hips);

  // Smooth LatheGeometry Flared Tunic Skirt (with subtle vertical fabric pleats!)
  const skirtPoints = [
    new THREE.Vector2(0.24, 0.04),
    new THREE.Vector2(0.27, -0.14),
    new THREE.Vector2(0.32, -0.34),
    new THREE.Vector2(0.36, -0.52),
  ];
  const skirtGeo = new THREE.LatheGeometry(skirtPoints, 20);
  const sPos = skirtGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i);
    const y = sPos.getY(i);
    const z = sPos.getZ(i);
    const ang = Math.atan2(z, x);
    const pleat = 1 + Math.sin(ang * 7) * 0.045 * Math.max(0, -y / 0.52);
    sPos.setXYZ(i, x * pleat, y, z * pleat * 0.88);
  }
  skirtGeo.computeVertexNormals();
  const skirtMat = opts.isWarrior || opts.isGoliath ? smoothMat("#6e221b", { roughness: 0.82, side: THREE.DoubleSide }) : isBronzeArmor ? mats.bronzeMat : robeMat;
  const skirt = new THREE.Mesh(skirtGeo, skirtMat);
  skirt.castShadow = true;
  skirt.receiveShadow = true;
  hips.add(skirt);

  // Embroidered golden trim hem ring
  const hemRing = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.028, 8, 22), isBronzeArmor ? mats.goldMat : trimMat);
  hemRing.rotation.x = Math.PI / 2;
  hemRing.scale.set(1, 0.88, 1);
  hemRing.position.y = -0.5;
  hips.add(hemRing);

  // Sculpted Leather Waist Belt + Golden Buckle + Rounded Hip Satchel
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.048, 10, 20), leatherMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.84, 1);
  belt.position.y = 0.02;
  hips.add(belt);

  const buckle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 8, 12), mats.goldMat);
  buckle.position.set(0, 0.02, 0.235);
  hips.add(buckle);

  const pouch = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), smoothMat("#78502e"));
  pouch.scale.set(0.85, 1.15, 0.72);
  pouch.position.set(-0.25, -0.05, 0.05);
  pouch.castShadow = true;
  hips.add(pouch);

  // === ARTICULATED 2-SEGMENT LEGS (Thigh -> Knee -> Shin + Sculpted Rounded Boot) ===
  const buildLeg = (side: -1 | 1) => {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.135, -0.06, 0);

    const thighMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.088, 0.22, 6, 12),
      isBronzeArmor ? mats.bronzeMat : leatherMat
    );
    thighMesh.position.y = -0.16;
    thighMesh.castShadow = true;
    thigh.add(thighMesh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.34, 0);

    const shinMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.072, 0.22, 6, 12),
      isBronzeArmor ? mats.bronzeMat : leatherMat
    );
    shinMesh.position.y = -0.15;
    shinMesh.castShadow = true;
    knee.add(shinMesh);

    if (isBronzeArmor) {
      const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), mats.goldMat);
      kneeCap.position.set(0, 0.0, 0.045);
      knee.add(kneeCap);
    }

    // Smooth sculpted leather boot/sandal (Capsule + rounded sole, NO box brick!)
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.12, 6, 10), bootMat);
    boot.rotation.x = Math.PI / 2;
    boot.scale.set(1.05, 1, 0.75);
    boot.position.set(0, -0.33, 0.055);
    boot.castShadow = true;
    knee.add(boot);

    thigh.add(knee);
    hips.add(thigh);
    return { thigh, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // === SPINE / TORSO (Breathing, forward lean, combat counter-twist) ===
  const spine = new THREE.Group();
  spine.position.y = 0.05;
  hips.add(spine);

  // Smooth Sculpted Heroic Chest via LatheGeometry (tapered waist -> broad chest -> tapered collarbone)
  const torsoProfile = [
    new THREE.Vector2(0.21, 0.0),
    new THREE.Vector2(0.23, 0.14),
    new THREE.Vector2(0.295, 0.34),
    new THREE.Vector2(0.315, 0.46),
    new THREE.Vector2(0.24, 0.56),
    new THREE.Vector2(0.11, 0.6),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 20);
  const torsoMesh = new THREE.Mesh(torsoGeo, isBronzeArmor ? mats.bronzeMat : robeMat);
  torsoMesh.scale.set(1.08, 1, 0.8);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  spine.add(torsoMesh);

  // Diagonal Woven Sash or Bronze Pectoral Crest
  if (isBronzeArmor) {
    const chestPlate = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), mats.goldMat);
    chestPlate.scale.set(1.12, 0.65, 0.58);
    chestPlate.position.set(0, 0.38, 0.1);
    spine.add(chestPlate);
  } else {
    const sashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.24, 0.5, 0.12),
      new THREE.Vector3(-0.04, 0.34, 0.25),
      new THREE.Vector3(0.2, 0.12, 0.18),
      new THREE.Vector3(0.22, 0.05, -0.14),
      new THREE.Vector3(-0.18, 0.48, -0.18),
    ]);
    const sash = new THREE.Mesh(new THREE.TubeGeometry(sashCurve, 18, 0.042, 8, false), trimMat);
    spine.add(sash);
  }

  // Draped Layered Shoulder Mantle (smooth flared capelet)
  const mantleProfile = [
    new THREE.Vector2(0.14, 0.57),
    new THREE.Vector2(0.31, 0.52),
    new THREE.Vector2(0.39, 0.39),
    new THREE.Vector2(0.36, 0.33),
  ];
  const mantle = new THREE.Mesh(
    new THREE.LatheGeometry(mantleProfile, 20),
    isBronzeArmor ? mats.bronzeMat : trimMat
  );
  mantle.scale.set(1.06, 1, 0.82);
  mantle.castShadow = true;
  spine.add(mantle);

  // 3-Bone Flowing Curved Articulated Cloak!
  const cloakMat = opts.isGoliath || opts.isWarrior ? mats.crimsonTapestryMat : robeMat;
  const cloakSegments = buildArticulatedCloak(spine, cloakMat, isBronzeArmor ? mats.goldMat : trimMat, 1.15, 0.27, 0.31);

  // === NECK & SCULPTED EXPRESSIVE HEAD ===
  const head = new THREE.Group();
  head.position.y = 0.61;
  spine.add(head);

  const neckMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.08, 6, 12), skinMat);
  neckMesh.position.y = 0.02;
  head.add(neckMesh);

  // Smooth anatomically sculpted oval head with painted expressive eyes/brows/mouth!
  const skullGeo = new THREE.SphereGeometry(0.21, 22, 18);
  const skullPos = skullGeo.attributes.position;
  for (let i = 0; i < skullPos.count; i++) {
    let x = skullPos.getX(i);
    let y = skullPos.getY(i);
    let z = skullPos.getZ(i);
    // Gentle jaw taper below midline & noble slight forehead elongation
    if (y < 0) {
      const chinFactor = 1 + y * 0.65;
      x *= Math.max(0.74, chinFactor);
      z *= Math.max(0.82, chinFactor);
    }
    y *= 1.1;
    z *= 0.98;
    skullPos.setXYZ(i, x, y, z);
  }
  skullGeo.computeVertexNormals();
  const skullMesh = new THREE.Mesh(skullGeo, faceMat);
  skullMesh.position.y = 0.19;
  skullMesh.castShadow = true;
  head.add(skullMesh);

  // Subtle sculpted 3D nose bridge + ears
  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.04, 4, 8), skinMat);
  nose.position.set(0, 0.175, 0.2);
  nose.rotation.x = -0.22;
  head.add(nose);

  for (const ex of [-0.195, 0.195]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
    ear.scale.set(0.55, 1.15, 0.75);
    ear.position.set(ex, 0.18, 0.0);
    head.add(ear);
  }

  // Sculpted full layered beard (smooth tapered LatheGeometry!)
  if (opts.beardColor) {
    const beardGeo = new THREE.SphereGeometry(0.155, 14, 12);
    const bPos = beardGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      let x = bPos.getX(i);
      let y = bPos.getY(i);
      let z = bPos.getZ(i);
      if (y < 0) {
        const taper = Math.max(0.28, 1 + y * 3.8);
        x *= taper;
        z *= taper;
        y *= 1.45;
      }
      bPos.setXYZ(i, x, y, z);
    }
    beardGeo.computeVertexNormals();
    const beard = new THREE.Mesh(beardGeo, smoothMat(opts.beardColor, { roughness: 0.9 }));
    beard.position.set(0, 0.06, 0.1);
    beard.scale.set(0.95, 1.0, 0.78);
    beard.castShadow = true;
    head.add(beard);
  }

  // Headgear: Philistine Crested Bronze Helm OR Smooth Draped Levantine Keffiyeh + Circlet
  if (opts.isWarrior || opts.isGoliath) {
    const helmProfile = [
      new THREE.Vector2(0.23, 0.15),
      new THREE.Vector2(0.235, 0.26),
      new THREE.Vector2(0.20, 0.37),
      new THREE.Vector2(0.11, 0.45),
      new THREE.Vector2(0.0, 0.48),
    ];
    const helm = new THREE.Mesh(new THREE.LatheGeometry(helmProfile, 20), mats.bronzeMat);
    helm.castShadow = true;
    head.add(helm);

    // Sweeping sculpted crimson horsehair war crest (TubeGeometry!)
    const plumeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.37, 0.14),
      new THREE.Vector3(0, 0.54, 0.02),
      new THREE.Vector3(0, 0.52, -0.18),
      new THREE.Vector3(0, 0.32, -0.32),
      new THREE.Vector3(0, 0.1, -0.34),
    ]);
    const plume = new THREE.Mesh(
      createTaperedSplineTube(plumeCurve.getPoints(10), 0.055, 0.028, 14, 10),
      smoothMat("#c9241c", { roughness: 0.76 })
    );
    plume.castShadow = true;
    head.add(plume);

    // Bronze brow rim
    const browRim = new THREE.Mesh(new THREE.TorusGeometry(0.228, 0.024, 8, 20), mats.goldMat);
    browRim.rotation.x = Math.PI / 2;
    browRim.position.y = 0.22;
    head.add(browRim);
  } else {
    // Draped smooth Levantine Keffiyeh cap + curved back cloth drape!
    const capGeo = new THREE.SphereGeometry(0.224, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
    const capMesh = new THREE.Mesh(capGeo, mats.linenMat);
    capMesh.position.y = 0.2;
    capMesh.scale.set(1.0, 1.08, 1.04);
    capMesh.castShadow = true;
    head.add(capMesh);

    // Curved flowing back & side keffiyeh scarf drape (NOT a flat box!)
    const drapeGeo = new THREE.CylinderGeometry(0.215, 0.255, 0.34, 16, 2, true, Math.PI * 0.48, Math.PI * 1.04);
    const drapeMesh = new THREE.Mesh(drapeGeo, mats.linenMat);
    drapeMesh.position.set(0, 0.11, -0.02);
    drapeMesh.castShadow = true;
    head.add(drapeMesh);

    // Braided Agal Headband or Ophir Gold Circlet with Emerald Gem!
    const isCirclet = opts.headId === "ophir_circlet";
    const agal = new THREE.Mesh(
      new THREE.TorusGeometry(0.218, isCirclet ? 0.032 : 0.035, 10, 22),
      isCirclet ? mats.goldMat : leatherMat
    );
    agal.rotation.x = Math.PI / 2 + 0.08;
    agal.position.set(0, 0.31, -0.01);
    head.add(agal);

    if (isCirclet) {
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.055, 1),
        smoothMat("#2dd4bf", { emissive: "#0d9488", emissiveIntensity: 0.65, roughness: 0.15, metalness: 0.3 })
      );
      gem.position.set(0, 0.32, 0.22);
      head.add(gem);
    }
  }

  // === ARTICULATED 2-SEGMENT ARMS (Shoulder + Pauldron -> Upper Arm -> Elbow -> Forearm + Hand) ===
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.355, 0.48, 0);

    // Sculpted rounded Albion shoulder pauldron!
    const pauldronGeo = new THREE.SphereGeometry(opts.isGoliath ? 0.19 : 0.135, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.68);
    const pauldron = new THREE.Mesh(
      pauldronGeo,
      isBronzeArmor ? mats.goldMat : trimMat
    );
    pauldron.rotation.z = -side * 0.35;
    pauldron.position.set(side * 0.02, 0.02, 0);
    pauldron.castShadow = true;
    shoulder.add(pauldron);

    const upperArm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.078, 0.18, 6, 12),
      isBronzeArmor ? mats.bronzeMat : robeMat
    );
    upperArm.position.y = -0.14;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);

    const forearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.066, 0.18, 6, 12),
      isBronzeArmor ? mats.bronzeMat : robeMat
    );
    forearm.position.y = -0.13;
    forearm.castShadow = true;
    elbow.add(forearm);

    // Leather bracer cuff
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.068, 0.065, 12), isBronzeArmor ? mats.goldMat : leatherMat);
    cuff.position.y = -0.22;
    elbow.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), skinMat);
    hand.scale.set(0.9, 1.05, 0.85);
    hand.position.y = -0.28;
    elbow.add(hand);

    shoulder.add(elbow);
    spine.add(shoulder);
    return { shoulder, elbow };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // === SCULPTED WEAPONS, STAFFS, SPEARS & SHIELDS ===
  let weaponTip: THREE.Object3D | undefined;
  let isSpear = false;
  let isSling = false;

  if (opts.isWarrior || opts.isGoliath) {
    isSpear = true;
    const spearGrp = new THREE.Group();
    spearGrp.position.set(0, -0.27, 0.04);
    spearGrp.rotation.x = Math.PI / 2 - 0.18;

    const shaftLen = opts.isGoliath ? 2.75 : 2.15;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.044, shaftLen, 10),
      mats.darkWoodMat
    );
    shaft.position.y = shaftLen * 0.28;
    shaft.castShadow = true;
    spearGrp.add(shaft);

    // Bronze collar ring + sculpted beveled leaf spearhead!
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.14, 10), mats.goldMat);
    collar.position.y = shaftLen * 0.78;
    spearGrp.add(collar);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.quadraticCurveTo(0.12, 0.14, 0, 0.48);
    bladeShape.quadraticCurveTo(-0.12, 0.14, 0, 0);
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    bladeGeo.center();
    const spearTip = new THREE.Mesh(bladeGeo, mats.ironMat);
    spearTip.position.y = shaftLen * 0.78 + 0.26;
    spearTip.castShadow = true;
    spearGrp.add(spearTip);

    const tipAnchor = new THREE.Object3D();
    tipAnchor.position.set(0, shaftLen * 0.78 + 0.45, 0);
    spearGrp.add(tipAnchor);
    weaponTip = tipAnchor;

    rightArm.elbow.add(spearGrp);
  } else if (opts.hasStaff) {
    // Organic curved Shepherd / Scribe Crook Staff
    const staffCurve = [
      new THREE.Vector3(0.04, -0.82, 0.08),
      new THREE.Vector3(0.03, -0.1, 0.1),
      new THREE.Vector3(0.02, 0.58, 0.11),
      new THREE.Vector3(0.02, 0.88, 0.15),
      new THREE.Vector3(0.02, 0.98, 0.27),
      new THREE.Vector3(0.02, 0.86, 0.34),
    ];
    const staffMesh = new THREE.Mesh(
      createTaperedSplineTube(staffCurve, 0.038, 0.026, 20, 10),
      mats.darkWoodMat
    );
    staffMesh.castShadow = true;
    rightArm.elbow.add(staffMesh);
  } else if (opts.weaponId) {
    const weaponGrp = new THREE.Group();
    weaponGrp.position.set(0, -0.28, 0.06);
    weaponGrp.rotation.x = Math.PI / 2.2;

    if (opts.weaponId === "shepherd_sling") {
      isSling = true;
      const slingCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.02, 0, 0),
        new THREE.Vector3(-0.1, 0.24, 0.04),
        new THREE.Vector3(0, 0.42, 0),
        new THREE.Vector3(0.1, 0.24, -0.04),
        new THREE.Vector3(0.02, 0, 0),
      ]);
      const cord = new THREE.Mesh(new THREE.TubeGeometry(slingCurve, 18, 0.018, 6, false), leatherMat);
      const cradle = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), smoothMat("#a6713c"));
      cradle.scale.set(1.2, 0.55, 0.9);
      cradle.position.set(0, 0.42, 0);
      const stone = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), mats.ironMat);
      stone.position.set(0, 0.44, 0);
      weaponGrp.add(cord, cradle, stone);

      const tipAnchor = new THREE.Object3D();
      tipAnchor.position.set(0, 0.45, 0);
      weaponGrp.add(tipAnchor);
      weaponTip = tipAnchor;
    } else if (opts.weaponId === "bronze_dagger") {
      // Sculpted Canaanite Curved Khopesh / Bronze Shortblade
      const hilt = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.16, 4, 8), leatherMat);
      const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), mats.goldMat);
      pommel.position.y = -0.11;
      const guard = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.14, 4, 8), mats.goldMat);
      guard.rotation.z = Math.PI / 2;
      guard.position.y = 0.1;

      const bShape = new THREE.Shape();
      bShape.moveTo(-0.032, 0);
      bShape.lineTo(0.032, 0);
      bShape.quadraticCurveTo(0.09, 0.28, 0.01, 0.56);
      bShape.quadraticCurveTo(-0.05, 0.28, -0.032, 0);
      const bladeGeo = new THREE.ExtrudeGeometry(bShape, {
        depth: 0.02,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 2,
      });
      bladeGeo.center();
      const blade = new THREE.Mesh(bladeGeo, mats.bronzeMat);
      blade.position.y = 0.37;
      blade.castShadow = true;
      weaponGrp.add(hilt, pommel, guard, blade);

      const tipAnchor = new THREE.Object3D();
      tipAnchor.position.set(0, 0.62, 0);
      weaponGrp.add(tipAnchor);
      weaponTip = tipAnchor;
    } else {
      // Curved Ergonomic Hardwood Hatchet with Beveled Bearded Bronze / Miraculous Iron Blade!
      const haftCurve = [
        new THREE.Vector3(0, -0.14, 0),
        new THREE.Vector3(0, 0.18, -0.025),
        new THREE.Vector3(0, 0.56, 0.015),
      ];
      const handle = new THREE.Mesh(createTaperedSplineTube(haftCurve, 0.028, 0.032, 10, 8), mats.darkWoodMat);
      handle.castShadow = true;

      const isIron = opts.weaponId === "elisha_iron_hatchet";
      const headMat = isIron
        ? smoothMat("#cbe4f5", { emissive: "#38bdf8", emissiveIntensity: 0.35, metalness: 0.72, roughness: 0.22 })
        : mats.bronzeMat;

      const axeShape = new THREE.Shape();
      axeShape.moveTo(0, -0.06);
      axeShape.lineTo(0.08, -0.06);
      axeShape.quadraticCurveTo(0.22, -0.15, 0.28, -0.18);
      axeShape.quadraticCurveTo(0.32, 0.0, 0.25, 0.14);
      axeShape.quadraticCurveTo(0.16, 0.08, 0.06, 0.07);
      axeShape.lineTo(0, 0.07);
      axeShape.closePath();

      const axeGeo = new THREE.ExtrudeGeometry(axeShape, {
        depth: 0.036,
        bevelEnabled: true,
        bevelThickness: 0.014,
        bevelSize: 0.012,
        bevelSegments: 2,
      });
      axeGeo.translate(0, 0, -0.018);
      const axeHead = new THREE.Mesh(axeGeo, headMat);
      axeHead.rotation.y = -Math.PI / 2;
      axeHead.position.set(0, 0.46, 0.02);
      axeHead.castShadow = true;
      weaponGrp.add(handle, axeHead);

      const tipAnchor = new THREE.Object3D();
      tipAnchor.position.set(0, 0.56, 0.26);
      weaponGrp.add(tipAnchor);
      weaponTip = tipAnchor;
    }
    rightArm.elbow.add(weaponGrp);
  }

  // Smooth Domed Hammered Bronze Buckler on Left Forearm
  if (opts.shieldId || opts.isWarrior || opts.isGoliath) {
    const shieldGrp = new THREE.Group();
    const shieldR = opts.isGoliath ? 0.48 : 0.34;
    shieldGrp.position.set(-0.08, -0.2, 0.14);
    shieldGrp.rotation.x = Math.PI / 2;
    shieldGrp.rotation.z = 0.22;

    const domeGeo = new THREE.SphereGeometry(shieldR * 1.35, 18, 10, 0, Math.PI * 2, 0, 0.65);
    domeGeo.translate(0, -shieldR * 1.08, 0);
    const disc = new THREE.Mesh(domeGeo, mats.bronzeMat);
    disc.castShadow = true;

    const rim = new THREE.Mesh(new THREE.TorusGeometry(shieldR * 0.82, 0.032, 8, 22), mats.goldMat);
    rim.rotation.x = Math.PI / 2;
    const boss = new THREE.Mesh(new THREE.SphereGeometry(shieldR * 0.28, 12, 8), mats.goldMat);
    boss.position.y = 0.06;
    shieldGrp.add(disc, rim, boss);
    leftArm.elbow.add(shieldGrp);
  }

  // Radiant Overhead Living Prayer Sigil
  const prayerSigil = new THREE.Group();
  prayerSigil.position.y = 2.42;
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 1),
    new THREE.MeshBasicMaterial({ color: "#e5b83b" })
  );
  gem.name = "prayerGem";
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.028, 8, 24),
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
    weaponTip,
    prayerSigil,
    isGoliath: opts.isGoliath,
    isSpear,
    isSling,
    hasStaff: opts.hasStaff,
  };
}

/**
 * Builds sculpted, smooth, fully articulated monsters (4-legged Jackals & Lions,
 * or full articulated Philistine Warriors & towering Champion of Gath!).
 */
export function buildAlbionMonster(
  species: MonsterRuntimeState["species"],
  scale: number,
  mats: AlbionMaterialPack
): CharacterRig {
  if (species === "philistine_scout" || species === "goliath") {
    const isGoliath = species === "goliath";
    const rig = buildAlbionHumanoid(mats, {
      robeColor: isGoliath ? "#8f2119" : "#782b1e",
      trimColor: "#e5b83b",
      skinColor: "#cc966e",
      beardColor: isGoliath ? "#241914" : "#3d291c",
      isWarrior: true,
      isGoliath,
    });
    rig.root.scale.setScalar(scale);
    return rig;
  }

  // === SCULPTED ARTICULATED QUADRUPED (JACKAL OR JUDEAN LION) ===
  const isLion = species === "lion";
  const root = new THREE.Group();
  addContactShadow(root, mats, isLion ? 1.05 : 0.78);

  const coat = smoothMat(isLion ? "#d69c42" : "#b0895a", { roughness: 0.85 });
  const bellyCoat = smoothMat(isLion ? "#ebd096" : "#d4b78a", { roughness: 0.88 });
  const darkCoat = smoothMat(isLion ? "#7a411a" : "#5e4328", { roughness: 0.9 });
  const noseMat = smoothMat("#241914", { roughness: 0.35 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: isLion ? "#fbbf24" : "#fde047" });

  const body = new THREE.Group();
  body.position.y = 0.62;
  root.add(body);

  // Smooth sculpted LatheGeometry organic quadruped torso (deep chest -> sleek flank -> powerful rump!)
  const torsoPts = [
    new THREE.Vector2(0.01, -0.62),
    new THREE.Vector2(0.22, -0.52),
    new THREE.Vector2(0.27, -0.32),
    new THREE.Vector2(0.23, -0.02),
    new THREE.Vector2(0.30, 0.28),
    new THREE.Vector2(0.26, 0.50),
    new THREE.Vector2(0.01, 0.58),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 18);
  torsoGeo.rotateX(Math.PI / 2);
  const torsoMesh = new THREE.Mesh(torsoGeo, coat);
  torsoMesh.scale.set(0.95, 1.05, 1.05);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  body.add(torsoMesh);

  // Lighter sculpted underbelly
  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.45, 6, 12), bellyCoat);
  belly.rotation.x = Math.PI / 2;
  belly.position.set(0, -0.1, 0);
  body.add(belly);

  // Muscular Neck + Sculpted Head & Muzzle
  const neck = new THREE.Group();
  neck.position.set(0, 0.14, 0.44);
  body.add(neck);

  const neckMesh = new THREE.Mesh(new THREE.CapsuleGeometry(isLion ? 0.18 : 0.13, 0.24, 6, 12), isLion ? darkCoat : coat);
  neckMesh.rotation.x = 0.62;
  neckMesh.position.set(0, 0.12, 0.1);
  neckMesh.castShadow = true;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.set(0, 0.24, 0.24);
  neck.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(isLion ? 0.22 : 0.175, 16, 14), coat);
  cranium.scale.set(0.95, 0.92, 1.05);
  cranium.castShadow = true;
  head.add(cranium);

  const snout = new THREE.Mesh(
    new THREE.CapsuleGeometry(isLion ? 0.105 : 0.075, isLion ? 0.12 : 0.18, 6, 10),
    isLion ? bellyCoat : coat
  );
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.04, isLion ? 0.18 : 0.2);
  head.add(snout);

  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(isLion ? 0.045 : 0.036, 8, 8), noseMat);
  noseTip.position.set(0, -0.01, isLion ? 0.29 : 0.33);
  head.add(noseTip);

  for (const ex of [-0.085, 0.085]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
    eye.position.set(ex, 0.04, isLion ? 0.16 : 0.13);
    head.add(eye);
  }

  if (isLion) {
    // Lush sculpted multi-puff Lion Mane encircling head & neck!
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), darkCoat);
      puff.position.set(Math.cos(a) * 0.21, Math.sin(a) * 0.2, -0.05);
      puff.castShadow = true;
      head.add(puff);
    }
    for (const ex of [-0.14, 0.14]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), coat);
      ear.position.set(ex, 0.18, 0.02);
      head.add(ear);
    }
  } else {
    // Tall pointed sculpted Jackal ears
    for (const ex of [-0.1, 0.1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.22, 10), darkCoat);
      ear.position.set(ex, 0.21, -0.01);
      ear.rotation.z = -ex * 1.4;
      head.add(ear);
    }
  }

  // 3-Bone Articulated Swishing Tail!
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
    const r = isLion ? 0.042 : 0.055 - i * 0.008;
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, 0.18, 5, 8), i === 2 ? darkCoat : coat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.z = -0.11;
    seg.add(mesh);
    if (i === 2 && isLion) {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), darkCoat);
      tuft.scale.set(0.85, 0.85, 1.35);
      tuft.position.z = -0.22;
      seg.add(tuft);
    }
    tailParent.add(seg);
    tailSegments.push(seg);
    tailParent = seg;
  }

  // 4 Articulated 2-Bone Legs with Rounded Paws!
  const buildQuadLeg = (lx: number, lz: number) => {
    const upper = new THREE.Group();
    upper.position.set(lx, -0.06, lz);
    const uMesh = new THREE.Mesh(new THREE.CapsuleGeometry(isLion ? 0.092 : 0.072, 0.22, 6, 10), coat);
    uMesh.position.y = -0.14;
    uMesh.castShadow = true;
    upper.add(uMesh);

    const lower = new THREE.Group();
    lower.position.set(0, -0.28, 0);
    const lMesh = new THREE.Mesh(new THREE.CapsuleGeometry(isLion ? 0.068 : 0.052, 0.2, 6, 10), coat);
    lMesh.position.y = -0.12;
    lMesh.castShadow = true;
    const paw = new THREE.Mesh(new THREE.SphereGeometry(isLion ? 0.082 : 0.062, 10, 8), darkCoat);
    paw.scale.set(1.0, 0.58, 1.32);
    paw.position.set(0, -0.25, 0.04);
    lower.add(lMesh, paw);

    upper.add(lower);
    body.add(upper);
    return { upper, lower };
  };

  const fl = buildQuadLeg(-0.21, 0.34);
  const fr = buildQuadLeg(0.21, 0.34);
  const bl = buildQuadLeg(-0.20, -0.34);
  const br = buildQuadLeg(0.20, -0.34);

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
 * Builds sculpted organic Albion-style gathering nodes:
 * curved spline-trunk trees with smooth lush painted canopies, organic crystal ore outcrops,
 * animated river fishing eddies, lush garden patches, and smooth river pebbles.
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
    addContactShadow(group, mats, isCedar ? 1.95 : 1.85);

    const sway = new THREE.Group();
    swayRoot = sway;
    activePart.add(sway);

    const leanX = Math.sin(res.x * 1.7 + res.z) * 0.22;
    const leanZ = Math.cos(res.z * 1.3 + res.x) * 0.18;
    const bark = isCedar ? mats.cedarBarkMat : mats.barkMat;

    // Smooth curved gnarled spline trunk!
    const trunkPts = isCedar
      ? [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(leanX * 0.4, 1.0, leanZ * 0.4),
          new THREE.Vector3(leanX * 0.8, 2.2, leanZ * 0.7),
          new THREE.Vector3(leanX * 0.5, 3.1, leanZ * 0.5),
        ]
      : [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(leanX * 0.7, 0.75, leanZ * 0.6),
          new THREE.Vector3(leanX * 1.2, 1.55, leanZ * 0.9),
          new THREE.Vector3(leanX * 0.9, 2.05, leanZ * 0.6),
        ];
    const trunk = new THREE.Mesh(
      createTaperedSplineTube(trunkPts, isCedar ? 0.44 : 0.34, isCedar ? 0.15 : 0.14, 14, 10),
      bark
    );
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    sway.add(trunk);

    // Flared curved organic roots gripping the earth
    for (let r = 0; r < 4; r++) {
      const ang = (r / 4) * Math.PI * 2 + res.x * 0.8;
      const rootCurve = [
        new THREE.Vector3(0, 0.42, 0),
        new THREE.Vector3(Math.cos(ang) * 0.34, 0.18, Math.sin(ang) * 0.34),
        new THREE.Vector3(Math.cos(ang) * 0.62, -0.04, Math.sin(ang) * 0.62),
      ];
      const rootMesh = new THREE.Mesh(createTaperedSplineTube(rootCurve, 0.16, 0.05, 8, 8), bark);
      rootMesh.castShadow = true;
      sway.add(rootMesh);
    }

    if (isCedar) {
      // Majestic multi-tiered smooth painted Lebanon Cedar
      const tiers = [
        { y: 2.15, r: 1.65, sy: 0.42, ox: 0.12, oz: -0.08 },
        { y: 2.95, r: 1.32, sy: 0.46, ox: -0.1, oz: 0.1 },
        { y: 3.68, r: 0.96, sy: 0.52, ox: 0.06, oz: -0.05 },
        { y: 4.3, r: 0.58, sy: 0.62, ox: 0, oz: 0 },
      ];
      for (const t of tiers) {
        const puff = createPaintedFoliageMesh(t.r, "#62ad4e", "#3a7837", "#1e4724", t.sy);
        puff.position.set(leanX * 0.5 + t.ox, t.y, leanZ * 0.5 + t.oz);
        sway.add(puff);
      }
    } else {
      // Sweeping curved desert Acacia limbs + wide golden-green painterly umbrella canopies
      const b1 = new THREE.Mesh(
        createTaperedSplineTube(
          [
            new THREE.Vector3(leanX, 1.35, leanZ),
            new THREE.Vector3(leanX - 0.52, 1.85, leanZ + 0.18),
            new THREE.Vector3(leanX - 1.05, 2.15, leanZ + 0.32),
          ],
          0.13,
          0.06,
          10,
          8
        ),
        bark
      );
      b1.castShadow = true;
      const b2 = new THREE.Mesh(
        createTaperedSplineTube(
          [
            new THREE.Vector3(leanX, 1.45, leanZ),
            new THREE.Vector3(leanX + 0.55, 1.9, leanZ - 0.16),
            new THREE.Vector3(leanX + 0.98, 2.22, leanZ - 0.36),
          ],
          0.12,
          0.055,
          10,
          8
        ),
        bark
      );
      b2.castShadow = true;
      sway.add(b1, b2);

      const mainCanopy = createPaintedFoliageMesh(1.45, "#adc44e", "#70913a", "#3f5922", 0.4);
      mainCanopy.position.set(leanX * 0.85, 2.38, leanZ * 0.65);
      const puffL = createPaintedFoliageMesh(0.98, "#bad058", "#7c9c40", "#456125", 0.42);
      puffL.position.set(leanX - 0.95, 2.18, leanZ + 0.3);
      const puffR = createPaintedFoliageMesh(0.92, "#b1c950", "#6f8f38", "#3d5720", 0.42);
      puffR.position.set(leanX + 0.92, 2.24, leanZ - 0.34);
      sway.add(mainCanopy, puffL, puffR);
    }

    // Smooth Tree Stump + Fresh Pale Wood Rings
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.48, 14), bark);
    stump.position.y = 0.24;
    stump.castShadow = true;
    const cutTop = new THREE.Mesh(new THREE.CircleGeometry(0.27, 14), smoothMat("#e6c793"));
    cutTop.rotation.x = -Math.PI / 2;
    cutTop.position.y = 0.49;
    depletedPart.add(stump, cutTop);
  } else if (res.kind === "copper_rock" || res.kind === "iron_rock" || res.kind === "gold_rock") {
    addContactShadow(group, mats, 1.3);

    const boulderMat = res.kind === "copper_rock" ? mats.mesaRockMat : mats.stoneMat;
    const sculptBoulder = (r: number) => {
      const g = new THREE.SphereGeometry(r, 16, 12);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const n = 1 + Math.sin(x * 3.4 + z * 2.8) * 0.14 + Math.cos(y * 4.1) * 0.1;
        p.setXYZ(i, x * n, y * n * 0.8, z * n);
      }
      g.computeVertexNormals();
      return g;
    };

    const mainBoulder = new THREE.Mesh(sculptBoulder(0.92), boulderMat);
    mainBoulder.position.y = 0.48;
    mainBoulder.scale.set(1.16, 0.92, 1.05);
    mainBoulder.castShadow = true;
    mainBoulder.receiveShadow = true;
    activePart.add(mainBoulder);

    const sideBoulder = new THREE.Mesh(sculptBoulder(0.56), boulderMat);
    sideBoulder.position.set(0.64, 0.28, 0.34);
    sideBoulder.castShadow = true;
    activePart.add(sideBoulder);

    // Gleaming Ore Crystal Veins (faceted ONLY on crystals so they sparkle against smooth stone!)
    const oreMat =
      res.kind === "gold_rock"
        ? mats.goldMat
        : res.kind === "iron_rock"
          ? mats.ironMat
          : smoothMat("#42c7a7", { emissive: "#1c6b58", emissiveIntensity: 0.28, metalness: 0.58, roughness: 0.24 });

    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + 0.4;
      const crystal = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.16, 0.54, 6), oreMat);
      crystal.position.set(Math.cos(ang) * 0.56, 0.68 + (k % 2) * 0.18, Math.sin(ang) * 0.5);
      crystal.rotation.z = -Math.cos(ang) * 0.48;
      crystal.rotation.x = Math.sin(ang) * 0.48;
      crystal.castShadow = true;
      activePart.add(crystal);
    }

    const rubble = new THREE.Mesh(sculptBoulder(0.75), smoothMat("#635c54"));
    rubble.position.y = 0.24;
    rubble.scale.set(1.2, 0.48, 1.1);
    depletedPart.add(rubble);
  } else if (res.kind === "fishing_spot") {
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(0.54, 0.8, 24),
      new THREE.MeshBasicMaterial({ color: "#caf6ff", side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = 0.14;
    const inner = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.36, 20),
      new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide, transparent: true, opacity: 0.86 })
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.16;
    const fishArc = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.075, 0.26, 6, 10),
      smoothMat("#c2eefc", { metalness: 0.45, roughness: 0.2 })
    );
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
    const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.96, 0.14, 16), smoothMat("#6b4c2d"));
    bed.position.y = 0.07;
    bed.receiveShadow = true;
    activePart.add(bed);
    depletedPart.add(bed.clone());

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const dist = i === 0 ? 0 : 0.44;
      const bush = createPaintedFoliageMesh(
        0.31,
        isLentil ? "#eb754c" : "#8fd166",
        isLentil ? "#c2492d" : "#56963d",
        isLentil ? "#782b1b" : "#2f5c22",
        0.74
      );
      bush.position.set(Math.cos(ang) * dist, 0.28, Math.sin(ang) * dist);
      activePart.add(bush);
    }
  } else {
    // Smooth water-worn Elah Brook Stones
    addContactShadow(group, mats, 0.8);
    for (let s = 0; s < 6; s++) {
      const ang = (s / 6) * Math.PI * 2;
      const pebble = new THREE.Mesh(
        new THREE.SphereGeometry(0.19 + (s % 2) * 0.05, 14, 10),
        smoothMat(s % 2 === 0 ? "#c0c8cf" : "#939ca6", { roughness: 0.32, metalness: 0.14 })
      );
      pebble.scale.set(1.25, 0.52, 1.0);
      pebble.position.set(Math.cos(ang) * 0.34, 0.12, Math.sin(ang) * 0.34);
      pebble.castShadow = true;
      activePart.add(pebble);
    }
    const emptySand = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 16), smoothMat("#c7b07e"));
    emptySand.position.y = 0.03;
    depletedPart.add(emptySand);
  }

  depletedPart.visible = false;
  group.add(activePart, depletedPart);
  return { group, activePart, depletedPart, swayRoot };
}

/**
 * Builds sculpted Old Testament monuments (Beveled Horned Bronze Altar, Volumetric Pillar of Cloud,
 * Curved Lectern, Hanging Cauldron Hearth, Domed Stone Smelter Furnace, Arched Memorial Steles).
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
    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 2.08, 0.24, 8), mats.stoneMat);
    step1.rotation.y = Math.PI / 8;
    step1.position.y = 0.12;
    step1.receiveShadow = true;
    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.72, 0.24, 8), mats.stoneMat);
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

    // Curved upturned golden Altar Horns (Spline Tubes!)
    for (const cx of [-0.88, 0.88]) {
      for (const cz of [-0.88, 0.88]) {
        const hornPts = [
          new THREE.Vector3(cx * 0.92, 1.44, cz * 0.92),
          new THREE.Vector3(cx * 1.06, 1.66, cz * 1.06),
          new THREE.Vector3(cx * 1.0, 1.92, cz * 1.0),
        ];
        const horn = new THREE.Mesh(createTaperedSplineTube(hornPts, 0.13, 0.03, 8, 8), mats.goldMat);
        horn.castShadow = true;
        group.add(horn);
      }
    }

    const coals = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.84, 0.14, 12),
      new THREE.MeshBasicMaterial({ color: "#ff5c1a" })
    );
    coals.position.y = 1.48;
    group.add(coals);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.48, 1.1, 12),
      new THREE.MeshBasicMaterial({ color: "#ffab2e", transparent: true, opacity: 0.9 })
    );
    flame.position.y = 1.9;
    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.68, 10),
      new THREE.MeshBasicMaterial({ color: "#fff4b3" })
    );
    innerFlame.position.y = 1.75;
    group.add(flame, innerFlame);

    const light = new THREE.PointLight("#ff9f38", 3.2, 12);
    light.position.y = 2.45;
    group.add(light);
    animTargets.push({ kind: "flame", mesh: flame }, { kind: "flame", mesh: innerFlame });
  } else if (mon.kind === "manna_pillar") {
    addContactShadow(group, mats, 1.7);
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.48, 0.34, 20), mats.stoneMat);
    dais.position.y = 0.17;
    dais.receiveShadow = true;
    const goldRim = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.075, 10, 28), mats.goldMat);
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = 0.35;
    group.add(dais, goldRim);

    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.56, 5.4, 20),
      new THREE.MeshStandardMaterial({
        color: "#fffbe6",
        emissive: "#f5d76e",
        emissiveIntensity: 0.8,
        transparent: true,
        opacity: 0.84,
        roughness: 0.35,
      })
    );
    core.position.y = 3.0;
    group.add(core);

    for (let i = 0; i < 4; i++) {
      const cloudRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.75 + (i % 2) * 0.25, 0.16, 12, 24),
        new THREE.MeshStandardMaterial({
          color: "#fff5d6",
          emissive: "#ffd56b",
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.66,
          roughness: 0.6,
        })
      );
      cloudRing.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.18 : -0.18);
      cloudRing.position.y = 1.2 + i * 1.15;
      group.add(cloudRing);
      animTargets.push({ kind: "pillar", mesh: cloudRing });
    }

    const light = new THREE.PointLight("#ffe894", 3.6, 14);
    light.position.y = 3.2;
    group.add(light);
  } else if (mon.kind === "sanctuary_lectern") {
    addContactShadow(group, mats, 1.15);
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.22, 18), mats.stoneMat);
    dais.position.y = 0.11;
    const pedPts = [
      new THREE.Vector2(0.38, 0.22),
      new THREE.Vector2(0.24, 0.48),
      new THREE.Vector2(0.2, 0.92),
      new THREE.Vector2(0.32, 1.18),
    ];
    const ped = new THREE.Mesh(new THREE.LatheGeometry(pedPts, 16), mats.darkWoodMat);
    ped.castShadow = true;
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.12, 0.72), mats.bronzeMat);
    desk.position.y = 1.26;
    desk.rotation.x = 0.35;
    group.add(dais, ped, desk);

    const scrollGrp = new THREE.Group();
    scrollGrp.position.y = 1.5;
    const parchment = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.06, 0.56),
      smoothMat("#fbf0d4", { emissive: "#d9a938", emissiveIntensity: 0.45 })
    );
    parchment.rotation.x = 0.32;
    const rollerL = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.68, 12), mats.goldMat);
    rollerL.rotation.x = Math.PI / 2 + 0.32;
    rollerL.position.x = -0.44;
    const rollerR = rollerL.clone();
    rollerR.position.x = 0.44;
    scrollGrp.add(parchment, rollerL, rollerR);
    group.add(scrollGrp);

    const light = new THREE.PointLight("#ffd66b", 1.8, 7.5);
    light.position.y = 1.9;
    group.add(light);
    animTargets.push({ kind: "float", mesh: scrollGrp });
  } else if (mon.kind === "hearth") {
    addContactShadow(group, mats, 1.38);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const stone = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), mats.stoneMat);
      stone.scale.set(1.1, 0.72, 1.0);
      stone.position.set(Math.cos(a) * 0.84, 0.18, Math.sin(a) * 0.84);
      stone.castShadow = true;
      group.add(stone);
    }
    for (let p = 0; p < 3; p++) {
      const a = (p / 3) * Math.PI * 2;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.06, 1.95, 10), mats.darkWoodMat);
      pole.position.set(Math.cos(a) * 0.55, 0.92, Math.sin(a) * 0.55);
      pole.rotation.z = Math.cos(a) * 0.32;
      pole.rotation.x = -Math.sin(a) * 0.32;
      pole.castShadow = true;
      group.add(pole);
    }
    const pot = new THREE.Mesh(new THREE.SphereGeometry(0.52, 16, 12), mats.bronzeMat);
    pot.position.y = 0.72;
    pot.castShadow = true;
    const stew = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 16),
      new THREE.MeshBasicMaterial({ color: "#d94726" })
    );
    stew.rotation.x = -Math.PI / 2;
    stew.position.y = 1.08;
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.68, 12), new THREE.MeshBasicMaterial({ color: "#ff801f" }));
    fire.position.y = 0.34;
    const light = new THREE.PointLight("#ff8b33", 2.8, 10);
    light.position.y = 1.15;
    group.add(pot, stew, fire, light);
    animTargets.push({ kind: "flame", mesh: fire });
  } else if (mon.kind === "furnace") {
    addContactShadow(group, mats, 1.95);
    // Smooth Domed Mud-Brick & Sandstone Beehive Smelter Furnace
    const domePts = [
      new THREE.Vector2(1.38, 0),
      new THREE.Vector2(1.32, 0.72),
      new THREE.Vector2(1.06, 1.48),
      new THREE.Vector2(0.72, 2.08),
      new THREE.Vector2(0.56, 2.75),
      new THREE.Vector2(0.46, 2.82),
    ];
    const kiln = new THREE.Mesh(new THREE.LatheGeometry(domePts, 20), mats.mesaRockMat);
    kiln.castShadow = true;
    kiln.receiveShadow = true;
    const mouth = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 14, 10),
      new THREE.MeshBasicMaterial({ color: "#ff9224" })
    );
    mouth.scale.set(1.0, 0.85, 0.55);
    mouth.position.set(0, 0.55, 1.14);
    const anvilStump = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 0.55, 14), mats.barkMat);
    anvilStump.position.set(1.65, 0.28, 0.45);
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.32, 0.42), mats.ironMat);
    anvil.position.set(1.65, 0.68, 0.45);
    anvil.castShadow = true;
    const light = new THREE.PointLight("#ff8c29", 3.0, 11);
    light.position.set(0, 0.9, 1.5);
    group.add(kiln, mouth, anvilStump, anvil, light);
  } else if (mon.kind === "jordan_axe_spot") {
    const swirl = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.92, 24),
      new THREE.MeshBasicMaterial({ color: "#80f0ff", side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    swirl.rotation.x = -Math.PI / 2;
    swirl.position.y = 0.16;
    const shimmer = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 1),
      smoothMat("#b6f4ff", { emissive: "#38bdf8", emissiveIntensity: 0.85 })
    );
    shimmer.position.y = 0.45;
    group.add(swirl, shimmer);
    animTargets.push({ kind: "pillar", mesh: swirl }, { kind: "float", mesh: shimmer });
  } else {
    // Beveled Sculpted Arched Limestone Memorial Stele
    addContactShadow(group, mats, 1.05);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.92, 0.26, 12), mats.stoneMat);
    plinth.position.y = 0.13;
    const steleShape = new THREE.Shape();
    steleShape.moveTo(-0.54, 0);
    steleShape.lineTo(0.54, 0);
    steleShape.lineTo(0.54, 1.65);
    steleShape.absarc(0, 1.65, 0.54, 0, Math.PI, false);
    steleShape.closePath();
    const steleGeo = new THREE.ExtrudeGeometry(steleShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3,
    });
    steleGeo.translate(0, 0.24, -0.17);
    const body = new THREE.Mesh(steleGeo, mats.sandstoneWallMat);
    body.castShadow = true;
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 1.15, 0.48),
      smoothMat("#4d3f2c", { emissive: "#d4a63f", emissiveIntensity: 0.32 })
    );
    plaque.position.y = 1.24;
    group.add(plinth, body, plaque);
  }

  return { group, animTargets };
}

/**
 * Helper: Creates a curved catenary sagging desert tent/awning roof (organic draped canvas instead of flat boxes!).
 */
function createDrapedRoofMesh(
  width: number,
  depth: number,
  ridgeHeight: number,
  sagAmount: number,
  mat: THREE.Material
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, depth, 16, 12);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = Math.abs(x) / (width * 0.5);
    const nz = Math.abs(z) / (depth * 0.5);
    // Graceful catenary tent slope from ridge to eaves + gentle scallop drape along edges
    const tentSlope = ridgeHeight * Math.pow(1 - Math.max(nx * 0.65, nz), 1.35);
    const sag = -sagAmount * (1 - nx * nx) * (1 - nz * nz);
    const scallop = Math.sin(x * 3.1) * 0.05 * nz;
    pos.setY(i, Math.max(0, tentSlope + sag) + scallop);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Helper: Creates a graceful curved amphora terracotta jar via LatheGeometry.
 */
function createAmphoraMesh(mat: THREE.Material): THREE.Mesh {
  const pts = [
    new THREE.Vector2(0.06, 0),
    new THREE.Vector2(0.18, 0.14),
    new THREE.Vector2(0.21, 0.28),
    new THREE.Vector2(0.11, 0.4),
    new THREE.Vector2(0.095, 0.48),
    new THREE.Vector2(0.135, 0.53),
  ];
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), mat);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Populates the Old Testament world with curved, beveled, sculpted Albion architectural landmarks:
 * draped Shiloh Tabernacle, semicircular carved sandstone Archway, scalloped market stalls,
 * arched timber bridge over the Jordan, swooping Bedouin tents, fluffy sheep, and wind-eroded mesas.
 */
export function buildAlbionLandmarks(mats: AlbionMaterialPack): {
  root: THREE.Group;
  animatedFlags: THREE.Object3D[];
} {
  const root = new THREE.Group();
  const animatedFlags: THREE.Object3D[] = [];

  // === 1. SHILOH TABERNACLE SANCTUARY (x: 32, z: 20) ===
  const tab = new THREE.Group();
  tab.position.set(32, getTerrainHeight(32, 20), 20);
  addContactShadow(tab, mats, 5.2);

  // Raised tiered stone dais
  const plat1 = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.26, 5.8), mats.stoneMat);
  plat1.position.y = 0.13;
  plat1.receiveShadow = true;
  const plat2 = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.24, 5.0), mats.sandstoneWallMat);
  plat2.position.y = 0.36;
  plat2.receiveShadow = true;
  tab.add(plat1, plat2);

  // Draped sanctuary walls
  const walls = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.55, 4.1), mats.linenMat);
  walls.position.y = 1.72;
  walls.castShadow = true;
  walls.receiveShadow = true;
  tab.add(walls);

  // Sculpted Catenary Draped Crimson-Gold Tabernacle Tent Roof (NO flat pyramid!)
  const drapedRoof = createDrapedRoofMesh(8.2, 5.4, 2.05, 0.35, mats.crimsonTapestryMat);
  drapedRoof.position.y = 2.94;
  tab.add(drapedRoof);

  // Gilded roof ridge beam & finials
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 5.2, 10), mats.goldMat);
  ridge.rotation.z = Math.PI / 2;
  ridge.position.y = 4.95;
  tab.add(ridge);
  for (const fx of [-2.75, 2.75]) {
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), mats.goldMat);
    finial.position.set(fx, 4.95, 0);
    tab.add(finial);
  }

  // Draped pleated royal blue Sanctuary Veil entrance
  const veilGeo = new THREE.PlaneGeometry(2.2, 2.38, 12, 6);
  const vPos = veilGeo.attributes.position;
  for (let i = 0; i < vPos.count; i++) {
    const vx = vPos.getX(i);
    vPos.setZ(i, Math.sin(vx * 7.5) * 0.08);
  }
  veilGeo.computeVertexNormals();
  const veil = new THREE.Mesh(veilGeo, mats.royalBlueTapestryMat);
  veil.position.set(0, 1.66, 2.1);
  tab.add(veil);

  // Five fluted golden front columns with carved torus bases & capitals
  for (let i = -2; i <= 2; i++) {
    const x = i * 1.55;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 2.7, 14), mats.goldMat);
    col.position.set(x, 1.82, 2.28);
    col.castShadow = true;
    const base = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.06, 8, 16), mats.bronzeMat);
    base.rotation.x = Math.PI / 2;
    base.position.set(x, 0.52, 2.28);
    const cap = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.06, 8, 16), mats.goldMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(x, 3.12, 2.28);
    tab.add(col, base, cap);
  }

  // Tension guy-ropes staking the Tabernacle roof to bronze pegs
  for (const sx of [-4.2, 4.2]) {
    for (const sz of [-2.4, 2.4]) {
      const rope = new THREE.Mesh(
        createTaperedSplineTube(
          [
            new THREE.Vector3(sx * 0.94, 2.98, sz),
            new THREE.Vector3(sx * 1.15, 1.5, sz * 1.15),
            new THREE.Vector3(sx * 1.38, 0.1, sz * 1.25),
          ],
          0.025,
          0.022,
          6,
          6
        ),
        mats.darkWoodMat
      );
      tab.add(rope);
    }
  }

  // Courtyard bronze-posted perimeter walls
  for (let px = -6; px <= 6; px += 2) {
    if (Math.abs(px) < 1.9) continue;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.125, 1.65, 12), mats.bronzeMat);
    post.position.set(px, 0.85, 8.2);
    post.castShadow = true;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), mats.goldMat);
    finial.position.set(px, 1.72, 8.2);
    tab.add(post, finial);
  }
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.05, 0.46), mats.sandstoneWallMat);
  wallL.position.set(-4.1, 0.52, 8.2);
  wallL.castShadow = true;
  const wallR = wallL.clone();
  wallR.position.x = 4.1;
  tab.add(wallL, wallR);
  root.add(tab);

  // === 2. SCULPTED SEMICIRCULAR SHILOH STONE ARCHWAY (x: 32, z: 35.5) ===
  const archGroup = new THREE.Group();
  archGroup.position.set(32, getTerrainHeight(32, 35.5), 35.5);

  const archShape = new THREE.Shape();
  archShape.moveTo(-2.85, 0);
  archShape.lineTo(-1.85, 0);
  archShape.lineTo(-1.85, 2.15);
  archShape.absarc(0, 2.15, 1.85, Math.PI, 0, true);
  archShape.lineTo(1.85, 0);
  archShape.lineTo(2.85, 0);
  archShape.lineTo(2.85, 4.35);
  archShape.quadraticCurveTo(0, 4.75, -2.85, 4.35);
  archShape.closePath();

  const archGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 0.88,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 3,
  });
  archGeo.translate(0, 0, -0.44);
  const archMesh = new THREE.Mesh(archGeo, mats.sandstoneWallMat);
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  archGroup.add(archMesh);

  // Gilded carved keystone & hanging banners!
  const keystone = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 0.58, 8), mats.goldMat);
  keystone.position.set(0, 4.02, 0);
  archGroup.add(keystone);
  for (const bx of [-2.35, 2.35]) {
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.85), mats.royalBlueTapestryMat);
    banner.position.set(bx, 2.4, 0.56);
    archGroup.add(banner);
    animatedFlags.push(banner);
  }
  root.add(archGroup);

  // === 3. SHILOH MARKET STALLS (DRAPED AWNINGS + CURVED AMPHORAE) & VILLAGE WELL ===
  const buildMarketStall = (x: number, z: number, rotY: number, roofMat: THREE.Material) => {
    const stall = new THREE.Group();
    stall.position.set(x, getTerrainHeight(x, z), z);
    stall.rotation.y = rotY;
    addContactShadow(stall, mats, 1.75);

    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.86, 1.08), mats.darkWoodMat);
    counter.position.y = 0.43;
    counter.castShadow = true;
    stall.add(counter);

    for (const px of [-1.1, 1.1]) {
      for (const pz of [-0.48, 0.48]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.068, 2.35, 10), mats.darkWoodMat);
        post.position.set(px, 1.18, pz);
        post.castShadow = true;
        stall.add(post);
      }
    }
    const awning = createDrapedRoofMesh(2.95, 1.9, 0.52, 0.14, roofMat);
    awning.position.set(0, 2.28, 0.05);
    awning.rotation.x = 0.14;
    stall.add(awning);

    for (let j = -0.72; j <= 0.72; j += 0.72) {
      const jar = createAmphoraMesh(mats.terracottaClayMat);
      jar.position.set(j, 0.86, 0.08);
      stall.add(jar);
    }
    return stall;
  };
  root.add(buildMarketStall(26.2, 31.5, Math.PI / 2, mats.royalBlueTapestryMat));
  root.add(buildMarketStall(37.8, 31.2, -Math.PI / 2, mats.crimsonTapestryMat));

  // Shiloh Village Well (smooth circular stonework - auto-swapped when well.glb loads)
  const well = new THREE.Group();
  well.name = "proceduralWell";
  well.position.set(27.5, getTerrainHeight(27.5, 27.8), 27.8);
  addContactShadow(well, mats, 1.3);
  const wellWall = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.04, 0.86, 20), mats.stoneMat);
  wellWall.position.y = 0.43;
  wellWall.castShadow = true;
  const wellLip = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.09, 10, 22), mats.sandstoneWallMat);
  wellLip.rotation.x = Math.PI / 2;
  wellLip.position.y = 0.86;
  const wellWater = new THREE.Mesh(new THREE.CircleGeometry(0.78, 18), new THREE.MeshBasicMaterial({ color: "#2b89a8" }));
  wellWater.rotation.x = -Math.PI / 2;
  wellWater.position.y = 0.68;
  const wRoof = createDrapedRoofMesh(2.2, 2.2, 0.92, 0.14, mats.bedouinTentMat);
  wRoof.position.y = 2.05;
  for (const sx of [-0.78, 0.78]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 1.9, 10), mats.darkWoodMat);
    p.position.set(sx, 1.15, 0);
    well.add(p);
  }
  well.add(wellWall, wellLip, wellWater, wRoof);
  root.add(well);

  // === 4. GRACEFUL ARCHED TIMBER BRIDGE OVER THE JORDAN FORD (z: 29.5) ===
  const fordX = getRiverCenterX(29.5);
  const bridge = new THREE.Group();
  bridge.position.set(fordX, 0.08, 29.5);

  const plankCount = 15;
  for (let i = 0; i < plankCount; i++) {
    const u = i / (plankCount - 1) - 0.5; // -0.5 to 0.5
    const x = u * 6.8;
    const archY = Math.cos(u * Math.PI) * 0.42;
    const tilt = -Math.sin(u * Math.PI) * 0.18;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 3.05), i % 2 === 0 ? mats.barkMat : mats.darkWoodMat);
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
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 1.08, 10), mats.darkWoodMat);
        post.position.set(x, archY + 0.52, bz);
        post.castShadow = true;
        bridge.add(post);
      }
    }
    const rail = new THREE.Mesh(createTaperedSplineTube(railPts, 0.065, 0.065, 14, 8), mats.darkWoodMat);
    rail.castShadow = true;
    bridge.add(rail);
  }
  root.add(bridge);

  // === 5. JACOB'S SWOOPING BEDOUIN PAVILION & FLUFFY GRAZING SHEEP ===
  const buildBedouinTent = (x: number, z: number, scale: number, mat: THREE.Material) => {
    const tentGrp = new THREE.Group();
    tentGrp.position.set(x, getTerrainHeight(x, z), z);
    addContactShadow(tentGrp, mats, 2.7 * scale);

    // Graceful concave flared desert tent (LatheGeometry, NOT a stiff cone!)
    const pts = [
      new THREE.Vector2(2.85 * scale, 0),
      new THREE.Vector2(2.05 * scale, 0.58 * scale),
      new THREE.Vector2(1.18 * scale, 1.38 * scale),
      new THREE.Vector2(0.45 * scale, 2.15 * scale),
      new THREE.Vector2(0.02, 2.62 * scale),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), mat);
    body.scale.set(1.22, 1, 0.95);
    body.castShadow = true;
    body.receiveShadow = true;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 10, 8), mats.goldMat);
    finial.position.y = 2.66 * scale;
    tentGrp.add(body, finial);
    return tentGrp;
  };

  const jTent = buildBedouinTent(14, 30, 1.0, mats.bedouinTentMat);
  const rug = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.04, 1.45), mats.crimsonTapestryMat);
  rug.position.set(0.4, 0.04, 2.3);
  jTent.add(rug);
  root.add(jTent);

  // Fluffy multi-puff grazing sheep (auto-swapped when animated sheep.glb loads)
  const sheepGroup = new THREE.Group();
  sheepGroup.name = "proceduralSheep";
  const sheepSpots: Array<[number, number, number]> = [
    [11.5, 39.5, 0.5],
    [14.2, 41.2, -1.1],
    [17.5, 40.4, 2.1],
  ];
  const woolMat = smoothMat("#f7f2e4", { roughness: 0.95 });
  const sheepFaceMat = smoothMat("#3b3129", { roughness: 0.85 });
  for (const [sx, sz, rot] of sheepSpots) {
    const sheep = new THREE.Group();
    sheep.position.set(sx, getTerrainHeight(sx, sz), sz);
    sheep.rotation.y = rot;
    addContactShadow(sheep, mats, 0.58);
    for (const [ox, oy, oz, r] of [
      [0, 0.46, 0, 0.34],
      [-0.14, 0.44, 0.18, 0.24],
      [0.14, 0.44, 0.16, 0.24],
      [0, 0.45, -0.22, 0.26],
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), woolMat);
      puff.position.set(ox, oy, oz);
      puff.castShadow = true;
      sheep.add(puff);
    }
    const sHead = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.14, 6, 10), sheepFaceMat);
    sHead.rotation.x = Math.PI / 2.6;
    sHead.position.set(0, 0.5, 0.44);
    sheep.add(sHead);
    for (const lx of [-0.14, 0.14]) {
      for (const lz of [-0.18, 0.18]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.22, 4, 6), sheepFaceMat);
        leg.position.set(lx, 0.14, lz);
        sheep.add(leg);
      }
    }
    sheepGroup.add(sheep);
  }
  root.add(sheepGroup);

  // === 6. PHILISTINE WAR PAVILIONS & WAVING CRIMSON BANNERS (Valley of Elah, z: 60) ===
  for (const bx of [25, 32, 39]) {
    const camp = buildBedouinTent(bx, 60, bx === 32 ? 1.05 : 0.84, bx === 32 ? mats.crimsonTapestryMat : mats.bedouinTentMat);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 4.1, 10), mats.darkWoodMat);
    pole.position.set(1.75, 2.05, -1.1);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.72, 6, 2), mats.crimsonTapestryMat);
    flag.position.set(2.38, 3.65, -1.1);
    camp.add(pole, flag);
    animatedFlags.push(flag);
    root.add(camp);
  }

  // === 7. ORGANIC WIND-ERODED ALBION CANYON MESAS FRAMING THE PERIMETER ===
  const placeMesa = (x: number, z: number, r: number, h: number, seed: number) => {
    const mesa = new THREE.Group();
    mesa.position.set(x, getTerrainHeight(x, z) - 0.35, z);

    const pts = [
      new THREE.Vector2(r * 1.1, 0),
      new THREE.Vector2(r * 0.92, h * 0.38),
      new THREE.Vector2(r * 0.74, h * 0.75),
      new THREE.Vector2(r * 0.78, h * 0.92),
      new THREE.Vector2(r * 0.56, h * 1.15),
      new THREE.Vector2(0.05, h * 1.2),
    ];
    const geo = new THREE.LatheGeometry(pts, 18);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const a = Math.atan2(vz, vx);
      const sculpt = 1 + Math.sin(a * 3 + seed) * 0.14 + Math.cos(a * 5 - vy * 0.8 + seed) * 0.08;
      pos.setXYZ(i, vx * sculpt, vy, vz * sculpt);
    }
    geo.computeVertexNormals();
    const rock = new THREE.Mesh(geo, mats.mesaRockMat);
    rock.castShadow = true;
    rock.receiveShadow = true;
    mesa.add(rock);
    root.add(mesa);
  };

  for (let i = 4; i <= WORLD_SIZE - 4; i += 6.5) {
    placeMesa(i, 2.2, 3.4 + (i % 3) * 0.6, 3.2 + (i % 4) * 0.7, i * 0.7);
    placeMesa(i, WORLD_SIZE - 2.2, 3.2 + (i % 2) * 0.8, 2.8 + (i % 3) * 0.7, i * 1.1);
    placeMesa(2.2, i, 3.3 + (i % 3) * 0.5, 3.0 + (i % 4) * 0.6, i * 1.7);
    placeMesa(WORLD_SIZE - 2.2, i, 3.4 + (i % 3) * 0.6, 3.4 + (i % 3) * 0.8, i * 2.3);
  }

  return { root, animatedFlags };
}
