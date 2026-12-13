import * as THREE from "three";
import type { PublicPlayerState } from "@/shared/types";
import type { HumanoidRig, QuadrupedRig, SheepRig } from "./albionMeshes";
import type { AlbionMaterialPack } from "./albionTextures";

/**
 * Frame-rate independent exponential damping (smoothly glides with zero stutter at 30/60/120/144Hz).
 */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Shortest-arc angular damping (prevents spinning 350deg the wrong way or snapping angles).
 */
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

export interface AnimState {
  stridePhase: number;
  actionPhase: number;
  prevActionCycle: number;
  prevFootIndex: number;
  moveBlend: number;
  turnVelocity: number;
  currYaw: number;
  hitRecoil: number;
  idleSeed: number;
}

export function createAnimState(initialYaw = 0, seed = Math.random() * 100): AnimState {
  return {
    stridePhase: 0,
    actionPhase: 0,
    prevActionCycle: 0,
    prevFootIndex: 0,
    moveBlend: 0,
    turnVelocity: 0,
    currYaw: initialYaw,
    hitRecoil: 0,
    idleSeed: seed,
  };
}

/**
 * Non-linear animation curve for weighty swings:
 * [0..0.38] coiled anticipation wind-up -> [0.38..0.52] explosive snappy strike -> [0.52..1.0] weighted recovery.
 * Returns value in [-1 (full windup) .. +1 (full strike peak)].
 */
function weightedSwingCurve(p: number): number {
  if (p < 0.38) {
    // Smooth ease-in-out coil back
    const u = p / 0.38;
    return -(0.5 - 0.5 * Math.cos(u * Math.PI));
  }
  if (p < 0.52) {
    // Explosive fast strike snap!
    const u = (p - 0.38) / 0.14;
    const ease = 1 - Math.pow(1 - u, 3);
    return -1 + ease * 2.05;
  }
  // Smooth weighted follow-through & recovery back toward neutral
  const u = (p - 0.52) / 0.48;
  const smooth = u * u * (3 - 2 * u);
  return 1.05 * (1 - smooth);
}

interface SlashVfx {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  baseYaw: number;
  sweepDir: number;
  baseScale: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  duration: number;
  gravity: number;
  isDust: boolean;
  startScale: number;
}

/**
 * Lightweight 3D VFX system for Albion/action-RPG tactile feedback:
 * glowing weapon slash arcs, wood-chip/ore-spark bursts, and sunlit footstep dust puffs.
 */
export class WorldVfxManager {
  private group = new THREE.Group();
  private slashes: SlashVfx[] = [];
  private particles: BurstParticle[] = [];
  private slashGeo = new THREE.PlaneGeometry(2.1, 2.1);
  private chipGeo = new THREE.SphereGeometry(0.065, 6, 5);
  private dustGeo = new THREE.PlaneGeometry(0.45, 0.45);
  private mats: AlbionMaterialPack;

  constructor(scene: THREE.Scene, mats: AlbionMaterialPack) {
    this.mats = mats;
    scene.add(this.group);
  }

  spawnSlash(pos: THREE.Vector3, yaw: number, colorHex = "#ffe082", scale = 1.0, tiltZ = 0.28) {
    const mat = new THREE.MeshBasicMaterial({
      map: this.mats.slashArcTex,
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.slashGeo, mat);
    mesh.position.copy(pos);
    mesh.rotation.order = "YXZ";
    mesh.rotation.y = yaw;
    mesh.rotation.x = Math.PI / 2 - 0.16;
    mesh.rotation.z = tiltZ;
    mesh.scale.setScalar(scale * 0.72);
    this.group.add(mesh);

    this.slashes.push({
      mesh,
      mat,
      age: 0,
      duration: 0.24,
      baseYaw: yaw,
      sweepDir: Math.random() > 0.5 ? 1 : -1,
      baseScale: scale,
    });
  }

  spawnBurst(pos: THREE.Vector3, colorHex: string, count = 6, speed = 2.6) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.chipGeo, mat);
      mesh.position.copy(pos);
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      const scale = 0.65 + Math.random() * 0.75;
      mesh.scale.set(scale, scale * 0.7, scale * 1.2);
      this.group.add(mesh);

      this.particles.push({
        mesh,
        mat,
        vx: Math.cos(a) * spd,
        vy: 1.6 + Math.random() * 2.2,
        vz: Math.sin(a) * spd,
        age: 0,
        duration: 0.42 + Math.random() * 0.22,
        gravity: 9.2,
        isDust: false,
        startScale: scale,
      });
    }
  }

  spawnDust(pos: THREE.Vector3, scale = 1.0) {
    const mat = new THREE.MeshBasicMaterial({
      map: this.mats.dustPuffTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.dustGeo, mat);
    mesh.position.set(
      pos.x + (Math.random() - 0.5) * 0.2,
      pos.y + 0.12,
      pos.z + (Math.random() - 0.5) * 0.2
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(0.45 * scale);
    this.group.add(mesh);

    this.particles.push({
      mesh,
      mat,
      vx: (Math.random() - 0.5) * 0.45,
      vy: 0.42 + Math.random() * 0.25,
      vz: (Math.random() - 0.5) * 0.45,
      age: 0,
      duration: 0.48,
      gravity: 0.2,
      isDust: true,
      startScale: scale,
    });
  }

  update(dt: number, camera: THREE.Camera) {
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.age += dt;
      const p = s.age / s.duration;
      if (p >= 1) {
        this.group.remove(s.mesh);
        s.mat.dispose();
        this.slashes.splice(i, 1);
      } else {
        const ease = 1 - Math.pow(1 - p, 2);
        s.mesh.rotation.y = s.baseYaw + ease * 1.15 * s.sweepDir;
        s.mesh.scale.setScalar(s.baseScale * (0.72 + ease * 0.48));
        s.mat.opacity = (1 - p) * 0.92;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      const p = pt.age / pt.duration;
      if (p >= 1) {
        this.group.remove(pt.mesh);
        pt.mat.dispose();
        this.particles.splice(i, 1);
      } else {
        pt.vy -= pt.gravity * dt;
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y += pt.vy * dt;
        pt.mesh.position.z += pt.vz * dt;
        if (pt.isDust) {
          pt.mesh.quaternion.copy(camera.quaternion);
          pt.mesh.scale.setScalar(pt.startScale * (0.45 + p * 0.95));
          pt.mat.opacity = (1 - p) * 0.42;
        } else {
          pt.mesh.rotation.x += dt * 7;
          pt.mesh.rotation.y += dt * 5;
          pt.mesh.scale.setScalar(pt.startScale * (1 - p * 0.7));
          pt.mat.opacity = 1 - p * p;
        }
      }
    }
  }

  dispose() {
    for (const s of this.slashes) s.mat.dispose();
    for (const p of this.particles) p.mat.dispose();
    this.slashGeo.dispose();
    this.chipGeo.dispose();
    this.dustGeo.dispose();
  }
}

/**
 * Updates a full sculpted 2-bone HumanoidRig (Players, NPCs, Philistine Scouts, & Goliath!)
 * with smooth velocity-driven locomotion, knee/elbow articulation, weighty combat/gathering arcs,
 * idle breathing + NPC head-tracking, and 3-bone flowing cloak physics.
 */
export function updateHumanoidRig(
  rig: HumanoidRig,
  anim: AnimState,
  opts: {
    action: PublicPlayerState["action"];
    visualSpeed: number; // tiles per second
    targetYaw: number;
    lookAtWorldPos?: THREE.Vector3 | null;
    worldPos: THREE.Vector3;
    scale?: number;
  },
  dt: number,
  t: number,
  vfx?: WorldVfxManager
) {
  const sc = opts.scale ?? 1;
  const prevYaw = anim.currYaw;
  anim.currYaw = dampAngle(anim.currYaw, opts.targetYaw, 12, dt);
  rig.root.rotation.y = anim.currYaw;

  // Angular turning speed for natural banking & cloak whip!
  let yawDelta = ((anim.currYaw - prevYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
  const instantTurn = dt > 0.0001 ? yawDelta / dt : 0;
  anim.turnVelocity = damp(anim.turnVelocity, Math.max(-5, Math.min(5, instantTurn)), 10, dt);

  // Smooth velocity-driven walk blend (zero snap when starting/stopping!)
  const isMoving = opts.visualSpeed > 0.25 || opts.action === "walking";
  const speedNorm = Math.min(1.25, opts.visualSpeed / 3.4);
  const targetMove = isMoving ? Math.max(0.35, speedNorm) : 0;
  anim.moveBlend = damp(anim.moveBlend, targetMove, 11, dt);

  // Advance continuous stride phase matched to actual ground speed
  const strideRate = Math.max(4.5, opts.visualSpeed * 2.95) / Math.sqrt(Math.max(0.6, sc));
  if (anim.moveBlend > 0.04) {
    anim.stridePhase += strideRate * dt;
  }

  // Footstep dust puffs at each foot plant!
  if (vfx && anim.moveBlend > 0.45) {
    const footIdx = Math.floor(anim.stridePhase / Math.PI);
    if (footIdx !== anim.prevFootIndex) {
      anim.prevFootIndex = footIdx;
      vfx.spawnDust(opts.worldPos, 0.85 * sc);
    }
  }

  const m = anim.moveBlend;
  const ph = anim.stridePhase;
  const sinP = Math.sin(ph);
  const cosP = Math.cos(ph);

  // Gentle organic breathing wave
  const breath = Math.sin(t * 2.3 + anim.idleSeed);
  const breathSlow = Math.sin(t * 1.15 + anim.idleSeed * 0.7);

  // Decay hit recoil
  anim.hitRecoil = damp(anim.hitRecoil, 0, 11, dt);

  // === BASE POSE TARGETS (Grounded at hipsY = 0.96 for realistic heroic proportions!) ===
  let hipsY = 0.96 + Math.abs(sinP) * 0.068 * m + breath * 0.011 * (1 - m);
  let hipsRotY = sinP * 0.14 * m;
  let hipsRotZ = cosP * 0.05 * m;

  let spineRotX = 0.12 * m + breath * 0.02 * (1 - m) - anim.hitRecoil * 0.34;
  let spineRotY = -sinP * 0.17 * m + breathSlow * 0.028 * (1 - m);
  let spineRotZ = -anim.turnVelocity * 0.045 * m;

  let headRotX = -0.06 * m + breath * 0.022;
  let headRotY = breathSlow * 0.08 * (1 - m);

  // Natural NPC / player head tracking toward nearby look target!
  if (opts.lookAtWorldPos && m < 0.2 && opts.action === "idle") {
    const toTargetYaw = Math.atan2(
      opts.lookAtWorldPos.x - opts.worldPos.x,
      opts.lookAtWorldPos.z - opts.worldPos.z
    );
    let relYaw = ((toTargetYaw - anim.currYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (relYaw < -Math.PI) relYaw += Math.PI * 2;
    if (Math.abs(relYaw) < 1.25) {
      headRotY = Math.max(-0.78, Math.min(0.78, relYaw));
    }
  }

  // Legs: natural thigh reach + real knee flexion on forward swing-through
  let lThighX = sinP * 0.62 * m;
  let rThighX = -sinP * 0.62 * m;
  let lKneeX = Math.max(0, -cosP) * 0.86 * m + 0.05 * (1 - m);
  let rKneeX = Math.max(0, cosP) * 0.86 * m + 0.05 * (1 - m);

  // Anatomically right-handed arms:
  // leftArm is on +X -> +Z swings outward; rightArm is on -X -> -Z swings outward!
  let lShX = -sinP * 0.5 * m - 0.12 * (1 - m);
  let lShZ = 0.16 + 0.03 * breath * (1 - m);
  let lElbX = -0.38 - Math.max(0, sinP) * 0.36 * m - 0.22 * (1 - m);

  let rShX = sinP * 0.5 * m - 0.1 * (1 - m);
  let rShZ = -0.16 - 0.03 * breath * (1 - m);
  let rElbX = -0.38 - Math.max(0, -sinP) * 0.36 * m - 0.18 * (1 - m);
  let rShY = 0;

  // Dynamic Shepherd's Crook <-> Belt Hatchet swap for travelers!
  const act = opts.action;
  const usingActiveTool = act === "combat" || act === "woodcutting" || act === "mining";
  if (rig.travelStaff && rig.activeTool) {
    rig.travelStaff.visible = !usingActiveTool;
    rig.activeTool.visible = usingActiveTool;
    if (rig.beltTool) rig.beltTool.visible = !usingActiveTool;
  }

  // Heroic Shepherd's Crook resting/walking grip (upright grounded staff in right hand!)
  const holdingStaff = Boolean(rig.hasStaff && (!rig.activeTool || !rig.activeTool.visible));
  if (holdingStaff) {
    if (m < 0.3) {
      rShX = -0.26 + breath * 0.025;
      rShZ = -0.18;
      rElbX = -0.56;
    } else {
      rShX = -0.22 + sinP * 0.24 * m;
      rShZ = -0.18;
      rElbX = -0.52;
    }
  }

  // === WEIGHTED MULTI-PHASE ACTION OVERLAYS ===
  if (act === "combat" || act === "woodcutting" || act === "mining") {
    const cycleSpeed = act === "combat" ? (rig.isGoliath ? 0.68 : 0.92) : 0.88;
    anim.actionPhase += dt * cycleSpeed;
    const cycleIdx = Math.floor(anim.actionPhase);
    const p = anim.actionPhase - cycleIdx;
    const sw = weightedSwingCurve(p); // -1 (windup) -> +1 (impact peak) -> 0

    // Trigger 3D VFX at exact strike impact crossing!
    if (vfx && p >= 0.44 && anim.prevActionCycle !== cycleIdx) {
      anim.prevActionCycle = cycleIdx;
      const fxPos = new THREE.Vector3();
      if (rig.weaponTip) {
        rig.weaponTip.getWorldPosition(fxPos);
      } else {
        fxPos.copy(opts.worldPos).add(
          new THREE.Vector3(Math.sin(anim.currYaw) * 0.9 * sc, 1.15 * sc, Math.cos(anim.currYaw) * 0.9 * sc)
        );
      }

      if (act === "combat") {
        const slashColor = rig.isGoliath ? "#ff7a59" : rig.isSling ? "#93c5fd" : "#ffe484";
        vfx.spawnSlash(
          opts.worldPos.clone().add(new THREE.Vector3(Math.sin(anim.currYaw) * 0.55 * sc, 1.18 * sc, Math.cos(anim.currYaw) * 0.55 * sc)),
          anim.currYaw,
          slashColor,
          rig.isGoliath ? 1.55 : 0.95,
          rig.isSpear ? 0.08 : 0.34
        );
        vfx.spawnBurst(fxPos, slashColor, rig.isGoliath ? 7 : 4, 2.2);
      } else if (act === "woodcutting") {
        vfx.spawnSlash(
          opts.worldPos.clone().add(new THREE.Vector3(Math.sin(anim.currYaw) * 0.55, 1.15, Math.cos(anim.currYaw) * 0.55)),
          anim.currYaw,
          "#fde68a",
          0.75,
          0.55
        );
        vfx.spawnBurst(fxPos, "#c49456", 6, 2.4);
      } else if (act === "mining") {
        vfx.spawnBurst(fxPos, "#ffe066", 7, 3.1);
        vfx.spawnDust(fxPos.clone().setY(opts.worldPos.y), 0.7);
      }
    }

    if (act === "combat" && rig.isSling) {
      // Dynamic overhead shepherd sling whirl + snappy forward whip!
      if (p < 0.42) {
        const spin = p * Math.PI * 6;
        rShX = -2.35 + Math.cos(spin) * 0.35;
        rShZ = -0.52 - Math.sin(spin) * 0.32;
        rElbX = -0.35;
        spineRotY = 0.32;
        lShX = -0.68;
        lShZ = 0.24;
        lElbX = -0.62;
      } else {
        const release = Math.max(0, 1 - (p - 0.42) / 0.58);
        rShX = -0.4 - release * 0.9;
        rShZ = -0.22;
        rElbX = -0.25;
        spineRotY = -0.42 * release;
        spineRotX = 0.2 * release;
      }
    } else if (act === "combat" && rig.isSpear) {
      // Heavy Goliath / Philistine two-phase spear pullback -> lunge thrust!
      hipsY = 0.93 - Math.max(0, -sw) * 0.06;
      spineRotY = sw * 0.5;
      spineRotX = 0.08 + Math.max(0, sw) * 0.24;
      rShX = -1.15 - sw * 0.55;
      rShZ = -0.3 + sw * 0.14;
      rElbX = -0.95 + Math.max(0, sw) * 0.82;
      lShX = -0.92 + sw * 0.2;
      lShZ = 0.28;
      lElbX = -0.92;
      lThighX = 0.26;
      rThighX = -0.24;
      lKneeX = 0.26;
      rKneeX = 0.34;
    } else if (act === "combat") {
      // Athletic diagonal warrior cleave with bronze shield guard!
      hipsY = 0.93 - Math.max(0, -sw) * 0.05;
      spineRotY = -sw * 0.52;
      spineRotX = 0.12 + Math.max(0, sw) * 0.18;
      rShX = -1.35 + sw * 1.15;
      rShY = -sw * 0.42;
      rShZ = -0.38 + sw * 0.28;
      rElbX = -0.72 + Math.max(0, sw) * 0.45;
      lShX = -0.8 - sw * 0.14;
      lShZ = 0.26;
      lElbX = -1.02;
      lThighX = 0.24;
      rThighX = -0.22;
      lKneeX = 0.22;
      rKneeX = 0.32;
    } else {
      // Weighty Woodcutting / Mining chop with full torso engagement!
      hipsY = 0.93 - Math.max(0, sw) * 0.07;
      spineRotX = 0.12 + sw * 0.28;
      spineRotY = 0.24 - sw * 0.45;
      rShX = -1.45 + sw * 1.35;
      rShZ = -0.26 + sw * 0.16;
      rElbX = -0.65 + Math.max(0, sw) * 0.35;
      lShX = -1.05 + sw * 0.78;
      lShZ = 0.22;
      lElbX = -0.76;
      lThighX = 0.22;
      rThighX = -0.18;
      lKneeX = 0.2;
      rKneeX = 0.28;
    }
  } else if (act === "fishing") {
    const tug = Math.sin(t * 3.2) * 0.14 + Math.sin(t * 7.5) * 0.04;
    spineRotX = 0.14 + tug * 0.25;
    rShX = -1.05 + tug;
    rShZ = -0.16;
    rElbX = -0.58 - tug * 0.4;
    lShX = -0.78 + tug * 0.5;
    lShZ = 0.18;
    lElbX = -0.72;
  } else if (act === "harvesting" || act === "cooking") {
    const work = Math.sin(t * 5.2);
    hipsY = 0.89 + work * 0.025;
    spineRotX = 0.36 + work * 0.08;
    rShX = -0.95 + work * 0.24;
    rShZ = -0.16;
    lShX = -0.95 - work * 0.24;
    lShZ = 0.16;
    rElbX = -0.75;
    lElbX = -0.75;
    lKneeX = 0.32;
    rKneeX = 0.32;
  }

  // === APPLY SMOOTH DAMPED BONE TRANSFORMS (ZERO ROBOTIC SNAPS!) ===
  const k = 16; // snappy yet organic joint damping
  rig.hips.position.y = damp(rig.hips.position.y, hipsY, k, dt);
  rig.hips.rotation.y = damp(rig.hips.rotation.y, hipsRotY, k, dt);
  rig.hips.rotation.z = damp(rig.hips.rotation.z, hipsRotZ, k, dt);

  rig.spine.rotation.x = damp(rig.spine.rotation.x, spineRotX, k, dt);
  rig.spine.rotation.y = damp(rig.spine.rotation.y, spineRotY, k, dt);
  rig.spine.rotation.z = damp(rig.spine.rotation.z, spineRotZ, k, dt);

  rig.head.rotation.x = damp(rig.head.rotation.x, headRotX, 10, dt);
  rig.head.rotation.y = damp(rig.head.rotation.y, headRotY, 8, dt);

  rig.leftThigh.rotation.x = damp(rig.leftThigh.rotation.x, lThighX, k, dt);
  rig.leftKnee.rotation.x = damp(rig.leftKnee.rotation.x, lKneeX, k, dt);
  rig.rightThigh.rotation.x = damp(rig.rightThigh.rotation.x, rThighX, k, dt);
  rig.rightKnee.rotation.x = damp(rig.rightKnee.rotation.x, rKneeX, k, dt);

  rig.leftShoulder.rotation.x = damp(rig.leftShoulder.rotation.x, lShX, k, dt);
  rig.leftShoulder.rotation.z = damp(rig.leftShoulder.rotation.z, lShZ, k, dt);
  rig.leftElbow.rotation.x = damp(rig.leftElbow.rotation.x, lElbX, k, dt);

  rig.rightShoulder.rotation.x = damp(rig.rightShoulder.rotation.x, rShX, k, dt);
  rig.rightShoulder.rotation.y = damp(rig.rightShoulder.rotation.y, rShY, k, dt);
  rig.rightShoulder.rotation.z = damp(rig.rightShoulder.rotation.z, rShZ, k, dt);
  rig.rightElbow.rotation.x = damp(rig.rightElbow.rotation.x, rElbX, k, dt);

  // === 3-BONE FLOWING CLOAK & HANGING SASH-TAIL PHYSICS ===
  const wind = Math.sin(t * 2.8 + anim.idleSeed) * 0.06 + Math.sin(t * 5.1 + anim.idleSeed) * 0.025;
  for (let i = 0; i < rig.cloakSegments.length; i++) {
    const seg = rig.cloakSegments[i];
    const lag = i * 0.85;
    const flutter = Math.sin(t * 4.8 - lag + anim.idleSeed) * (0.045 + m * 0.14) * (i + 1) * 0.45;
    const targetPitch = (i === 0 ? 0.14 : 0.04) + m * (0.16 + i * 0.09) + wind + flutter;
    const targetWhipZ = -anim.turnVelocity * 0.07 * (i + 1);
    seg.rotation.x = damp(seg.rotation.x, targetPitch, 9 - i * 1.5, dt);
    seg.rotation.z = damp(seg.rotation.z, targetWhipZ, 8 - i * 1.5, dt);
  }

  if (rig.sashTails) {
    for (let i = 0; i < rig.sashTails.length; i++) {
      const tail = rig.sashTails[i];
      const swing = Math.sin(t * 3.2 + i * 1.1 + anim.idleSeed) * 0.04 + sinP * 0.16 * m;
      tail.rotation.x = damp(tail.rotation.x, -0.05 - Math.abs(swing) * 0.65 - m * 0.1, 10, dt);
    }
  }
}

/**
 * Updates grazing desert Awassi sheep with gentle head-dip grazing & breathing.
 */
export function updateSheepRig(sheep: SheepRig, dt: number, t: number) {
  const cycle = Math.sin(t * 0.55 + sheep.seed);
  const grazing = cycle > -0.15;
  const targetNeck = grazing ? 0.58 + Math.sin(t * 4.5 + sheep.seed) * 0.08 : 0.04;
  const targetHeadYaw = grazing ? Math.sin(t * 1.4 + sheep.seed) * 0.12 : Math.sin(t * 0.8 + sheep.seed) * 0.28;
  sheep.neck.rotation.x = damp(sheep.neck.rotation.x, targetNeck, 5, dt);
  sheep.head.rotation.y = damp(sheep.head.rotation.y, targetHeadYaw, 5, dt);
  sheep.body.position.y = 0.52 + Math.sin(t * 2.1 + sheep.seed) * 0.008;
}

/**
 * Updates an articulated 4-legged QuadrupedRig (Jackals & Judean Lions!)
 * with smooth diagonal trot/gallop, 2-bone leg fold, cascading swishing tail, & combat pounce!
 */
export function updateQuadrupedRig(
  rig: QuadrupedRig,
  anim: AnimState,
  opts: {
    visualSpeed: number;
    targetYaw: number;
    inCombat: boolean;
    worldPos: THREE.Vector3;
    scale?: number;
  },
  dt: number,
  t: number,
  vfx?: WorldVfxManager
) {
  const sc = opts.scale ?? 1;
  anim.currYaw = dampAngle(anim.currYaw, opts.targetYaw, 10, dt);
  rig.root.rotation.y = anim.currYaw;

  const isMoving = opts.visualSpeed > 0.2;
  const targetMove = isMoving ? Math.min(1.25, opts.visualSpeed / 2.2) : 0;
  anim.moveBlend = damp(anim.moveBlend, targetMove, 10, dt);

  if (anim.moveBlend > 0.04) {
    anim.stridePhase += Math.max(5.5, opts.visualSpeed * 4.2) * dt;
  }

  const m = anim.moveBlend;
  const ph = anim.stridePhase;
  const breath = Math.sin(t * 2.8 + anim.idleSeed);

  let bodyY = 0.62 + Math.abs(Math.sin(ph)) * 0.08 * m + breath * 0.015 * (1 - m);
  let bodyPitch = Math.cos(ph) * 0.09 * m;
  let bodyZ = 0;

  let neckPitch = breath * 0.05 * (1 - m) - 0.1 * m;
  let headYaw = Math.sin(t * 1.3 + anim.idleSeed) * 0.16 * (1 - m);

  // Diagonal trot/gallop gait (FL+BR paired, FR+BL paired)
  let flU = Math.sin(ph) * 0.65 * m;
  let flL = Math.max(0, -Math.cos(ph)) * 0.72 * m;
  let frU = Math.sin(ph + Math.PI) * 0.65 * m;
  let frL = Math.max(0, -Math.cos(ph + Math.PI)) * 0.72 * m;

  let blU = Math.sin(ph + Math.PI + 0.35) * 0.65 * m;
  let blL = -Math.max(0, Math.cos(ph + Math.PI + 0.35)) * 0.65 * m;
  let brU = Math.sin(ph + 0.35) * 0.65 * m;
  let brL = -Math.max(0, Math.cos(ph + 0.35)) * 0.65 * m;

  // Dramatic Combat Lunge / Pounce!
  if (opts.inCombat && m < 0.45) {
    anim.actionPhase += dt * 0.78;
    const cycleIdx = Math.floor(anim.actionPhase);
    const p = anim.actionPhase - cycleIdx;
    const sw = weightedSwingCurve(p);

    bodyY = 0.56 + Math.max(0, sw) * 0.18 - Math.max(0, -sw) * 0.08;
    bodyZ = sw * 0.24;
    bodyPitch = -sw * 0.22;
    neckPitch = sw * 0.35;
    flU = -0.35 - Math.max(0, sw) * 0.72;
    frU = -0.25 - Math.max(0, sw) * 0.48;
    blU = 0.35 + Math.max(0, sw) * 0.35;
    brU = 0.35 + Math.max(0, sw) * 0.35;

    if (vfx && p >= 0.44 && anim.prevActionCycle !== cycleIdx) {
      anim.prevActionCycle = cycleIdx;
      vfx.spawnSlash(
        opts.worldPos.clone().add(new THREE.Vector3(Math.sin(anim.currYaw) * 0.7 * sc, 0.72 * sc, Math.cos(anim.currYaw) * 0.7 * sc)),
        anim.currYaw,
        "#fdba74",
        0.85 * sc,
        0.55
      );
    }
  }

  const k = 15;
  rig.body.position.y = damp(rig.body.position.y, bodyY, k, dt);
  rig.body.position.z = damp(rig.body.position.z, bodyZ, k, dt);
  rig.body.rotation.x = damp(rig.body.rotation.x, bodyPitch, k, dt);
  rig.neck.rotation.x = damp(rig.neck.rotation.x, neckPitch, 11, dt);
  rig.head.rotation.y = damp(rig.head.rotation.y, headYaw, 8, dt);

  rig.frontLeftUpper.rotation.x = damp(rig.frontLeftUpper.rotation.x, flU, k, dt);
  rig.frontLeftLower.rotation.x = damp(rig.frontLeftLower.rotation.x, flL, k, dt);
  rig.frontRightUpper.rotation.x = damp(rig.frontRightUpper.rotation.x, frU, k, dt);
  rig.frontRightLower.rotation.x = damp(rig.frontRightLower.rotation.x, frL, k, dt);

  rig.backLeftUpper.rotation.x = damp(rig.backLeftUpper.rotation.x, blU, k, dt);
  rig.backLeftLower.rotation.x = damp(rig.backLeftLower.rotation.x, blL, k, dt);
  rig.backRightUpper.rotation.x = damp(rig.backRightUpper.rotation.x, brU, k, dt);
  rig.backRightLower.rotation.x = damp(rig.backRightLower.rotation.x, brL, k, dt);

  // 3-Bone Cascading Swishing Tail!
  for (let i = 0; i < rig.tailSegments.length; i++) {
    const seg = rig.tailSegments[i];
    const wagSpeed = opts.inCombat ? 7.2 : 3.2 + m * 2.5;
    const wag = Math.sin(t * wagSpeed - i * 0.9 + anim.idleSeed) * (0.18 + i * 0.08);
    seg.rotation.y = damp(seg.rotation.y, wag, 10, dt);
    if (i === 0) {
      seg.rotation.x = damp(seg.rotation.x, (rig.isLion ? -0.42 : -0.72) + m * 0.25, 10, dt);
    }
  }
}
