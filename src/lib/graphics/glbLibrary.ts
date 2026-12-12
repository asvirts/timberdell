import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import type { PublicPlayerState } from "@/shared/types";
import type { AlbionMaterialPack } from "./albionTextures";
import { addContactShadow } from "./albionMeshes";
import { dampAngle, type WorldVfxManager } from "./animator";

export type CharacterModelKey = "pilgrim" | "sage" | "shepherd" | "warrior" | "champion";
export type AnimalModelKey = "jackal" | "lion" | "sheep";
export type NatureModelKey =
  | "acacia_1"
  | "acacia_2"
  | "cedar_1"
  | "cedar_2"
  | "palm_1"
  | "stump"
  | "rock_1"
  | "rock_2"
  | "bush_1"
  | "well"
  | "cart"
  | "barrel";

export type GlbAssetKey = CharacterModelKey | AnimalModelKey | NatureModelKey;

const MODEL_PATHS: Record<GlbAssetKey, string> = {
  pilgrim: "/models/characters/pilgrim.glb",
  sage: "/models/characters/sage.glb",
  shepherd: "/models/characters/shepherd.glb",
  warrior: "/models/characters/warrior.glb",
  champion: "/models/characters/champion.glb",
  jackal: "/models/animals/jackal.glb",
  lion: "/models/animals/lion.glb",
  sheep: "/models/animals/sheep.glb",
  acacia_1: "/models/nature/acacia_1.glb",
  acacia_2: "/models/nature/acacia_2.glb",
  cedar_1: "/models/nature/cedar_1.glb",
  cedar_2: "/models/nature/cedar_2.glb",
  palm_1: "/models/nature/palm_1.glb",
  stump: "/models/nature/stump.glb",
  rock_1: "/models/nature/rock_1.glb",
  rock_2: "/models/nature/rock_2.glb",
  bush_1: "/models/nature/bush_1.glb",
  well: "/models/nature/well.glb",
  cart: "/models/nature/cart.glb",
  barrel: "/models/nature/barrel.glb",
};

const ALL_KAYKIT_TOGGLABLE_PROPS = new Set([
  "Knife_Offhand",
  "1H_Crossbow",
  "2H_Crossbow",
  "Knife",
  "Throwable",
  "Spellbook",
  "Spellbook_open",
  "1H_Wand",
  "2H_Staff",
  "Mage_Hat",
  "1H_Axe_Offhand",
  "Barbarian_Round_Shield",
  "1H_Axe",
  "2H_Axe",
  "Mug",
  "Barbarian_Hat",
  "1H_Sword_Offhand",
  "Badge_Shield",
  "Rectangle_Shield",
  "Round_Shield",
  "Spike_Shield",
  "1H_Sword",
  "2H_Sword",
]);

export interface LoadedGlbTemplate {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  baseHeight: number;
  baseMinY: number;
}

/**
 * Loads, caches, and normalizes all CC0 KayKit & Quaternius GLB assets with SkeletonUtils cloning.
 */
export class GlbAssetLibrary {
  private loader = new GLTFLoader();
  private cache = new Map<GlbAssetKey, LoadedGlbTemplate>();
  private readyListeners: Array<() => void> = [];
  private loadedCount = 0;
  private totalCount = Object.keys(MODEL_PATHS).length;
  private disposed = false;

  loadAll(onProgress?: (loaded: number, total: number) => void): Promise<void> {
    const keys = Object.keys(MODEL_PATHS) as GlbAssetKey[];
    const jobs = keys.map(
      (key) =>
        new Promise<void>((resolve) => {
          this.loader.load(
            MODEL_PATHS[key],
            (gltf: GLTF) => {
              if (this.disposed) {
                resolve();
                return;
              }
              gltf.scene.updateMatrixWorld(true);
              const box = new THREE.Box3().setFromObject(gltf.scene);
              const size = new THREE.Vector3();
              box.getSize(size);
              const baseHeight = size.y > 0.01 ? size.y : 2.0;

              this.cache.set(key, {
                scene: gltf.scene,
                animations: gltf.animations || [],
                baseHeight,
                baseMinY: box.min.y,
              });
              this.loadedCount++;
              onProgress?.(this.loadedCount, this.totalCount);
              this.readyListeners.forEach((fn) => fn());
              resolve();
            },
            undefined,
            () => {
              this.loadedCount++;
              onProgress?.(this.loadedCount, this.totalCount);
              resolve();
            }
          );
        })
    );
    return Promise.all(jobs).then(() => undefined);
  }

  onAnyReady(fn: () => void) {
    this.readyListeners.push(fn);
  }

  has(key: GlbAssetKey): boolean {
    return this.cache.has(key);
  }

  get(key: GlbAssetKey): LoadedGlbTemplate | undefined {
    return this.cache.get(key);
  }

  /**
   * Clones a static nature/village GLB prop, normalizes its height and puts base flush at y=0.
   */
  instantiateStaticProp(
    key: NatureModelKey,
    targetHeight: number,
    tintHex?: string
  ): THREE.Group | null {
    const tmpl = this.cache.get(key);
    if (!tmpl) return null;
    const wrapper = new THREE.Group();
    const cloned = tmpl.scene.clone(true);
    const scale = targetHeight / tmpl.baseHeight;
    cloned.scale.setScalar(scale);
    cloned.position.y = -tmpl.baseMinY * scale;

    const tintColor = tintHex ? new THREE.Color(tintHex) : null;
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (tintColor && mesh.material) {
          const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
          mat.color.lerp(tintColor, 0.35);
          mesh.material = mat;
        }
      }
    });

    wrapper.add(cloned);
    return wrapper;
  }

  dispose() {
    this.disposed = true;
    this.readyListeners = [];
    this.cache.clear();
  }
}

export interface GlbCharacterOptions {
  modelKey: CharacterModelKey;
  targetHeight?: number;
  tintHex?: string;
  tintStrength?: number;
  weaponId?: string;
  shieldId?: string;
  headId?: string;
  bodyId?: string;
  npcPreset?: "eli" | "elisha" | "david" | "jacob" | "esau" | "bezalel" | "scout" | "goliath";
  showPrayerSigil?: boolean;
}

/**
 * Builds a clean custom sculpted weapon/shield prop to attach inside KayKit `handslot.r` / `handslot.l`.
 */
function buildHandAttachment(
  kind: "hatchet" | "iron_hatchet" | "sling" | "buckler" | "staff",
  mats: AlbionMaterialPack
): THREE.Object3D {
  const grp = new THREE.Group();
  if (kind === "hatchet" || kind === "iron_hatchet") {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.85, 8), mats.darkWoodMat);
    handle.position.y = 0.28;
    const bladeMat =
      kind === "iron_hatchet"
        ? new THREE.MeshStandardMaterial({
            color: "#cbe8ff",
            emissive: "#38bdf8",
            emissiveIntensity: 0.4,
            metalness: 0.72,
            roughness: 0.22,
          })
        : mats.bronzeMat;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.3), bladeMat);
    blade.position.set(0, 0.56, 0.14);
    handle.castShadow = true;
    blade.castShadow = true;
    grp.add(handle, blade);
    grp.rotation.x = Math.PI / 2;
  } else if (kind === "sling") {
    const cord = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.024, 6, 14),
      new THREE.MeshStandardMaterial({ color: "#a8703b", roughness: 0.82 })
    );
    const stone = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), mats.ironMat);
    stone.position.set(0, 0.18, 0);
    grp.add(cord, stone);
    grp.rotation.x = Math.PI / 2;
  } else if (kind === "buckler") {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 16), mats.bronzeMat);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 8, 18), mats.goldMat);
    rim.rotation.x = Math.PI / 2;
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), mats.goldMat);
    boss.position.y = 0.05;
    disc.castShadow = true;
    grp.add(disc, rim, boss);
    grp.rotation.z = Math.PI / 2;
    grp.position.set(0.08, 0, 0.05);
  } else if (kind === "staff") {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 1.85, 8), mats.darkWoodMat);
    pole.position.y = 0.35;
    const crook = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 6, 12, Math.PI * 1.45), mats.goldMat);
    crook.position.set(0, 1.28, 0.11);
    crook.rotation.y = Math.PI / 2;
    pole.castShadow = true;
    grp.add(pole, crook);
    grp.rotation.x = Math.PI / 2;
  }
  return grp;
}

/**
 * Live rigged & animated GLB actor (KayKit humanoid OR Quaternius animal) driven by THREE.AnimationMixer
 * with smooth cross-fading, velocity-matched stride timeScale, hit-react overlays, and 3D VFX sync!
 */
export class AnimatedGlbActor {
  readonly root = new THREE.Group();
  readonly mixer: THREE.AnimationMixer;
  readonly isAnimal: boolean;
  readonly isGoliath: boolean;
  readonly isSling: boolean;
  readonly prayerSigil?: THREE.Group;
  private actions = new Map<string, THREE.AnimationAction>();
  private currentClipName: string | null = null;
  private currYaw: number;
  private prevActionLoop = -1;
  private prevFootIdx = -1;
  private hitTimer = 0;
  private idleSeed = Math.random() * 100;
  private headBone?: THREE.Object3D;
  private weaponAnchor?: THREE.Object3D;

  constructor(
    tmpl: LoadedGlbTemplate,
    mats: AlbionMaterialPack,
    opts:
      | ({ kind: "humanoid" } & GlbCharacterOptions)
      | {
          kind: "animal";
          animalKey: AnimalModelKey;
          targetHeight: number;
          coatHex?: string;
          lightCoatHex?: string;
          shadowRadius?: number;
        },
    initialYaw = 0
  ) {
    this.currYaw = initialYaw;
    this.isAnimal = opts.kind === "animal";
    this.isGoliath = opts.kind === "humanoid" && opts.npcPreset === "goliath";
    this.isSling = opts.kind === "humanoid" && opts.weaponId === "shepherd_sling";

    const cloned = SkeletonUtils.clone(tmpl.scene) as THREE.Group;
    const targetH = opts.targetHeight ?? (opts.kind === "humanoid" ? 2.05 : 1.15);

    if (opts.kind === "humanoid") {
      // KayKit characters have native grounded feet at y=0 and standing height ~2.25m
      const scale = targetH / 2.25;
      cloned.scale.setScalar(scale);
      cloned.position.y = 0;
      addContactShadow(this.root, mats, this.isGoliath ? 1.5 : 0.72);
      const tint = opts.tintHex ? new THREE.Color(opts.tintHex) : null;
      const strength = opts.tintStrength ?? 0.34;
      const isBronzeBody = opts.bodyId === "goliath_greaves" || opts.npcPreset === "goliath";

      // Configure KayKit built-in weapon/shield/hat toggles
      const visibleProps = new Set<string>();
      if (opts.npcPreset === "eli") {
        visibleProps.add("Spellbook_open");
        visibleProps.add("2H_Staff");
      } else if (opts.npcPreset === "elisha") {
        visibleProps.add("2H_Staff");
      } else if (opts.npcPreset === "david") {
        visibleProps.add("Throwable");
      } else if (opts.npcPreset === "esau") {
        visibleProps.add("Knife");
      } else if (opts.npcPreset === "bezalel") {
        visibleProps.add("1H_Axe");
      } else if (opts.npcPreset === "scout") {
        visibleProps.add("1H_Axe");
        visibleProps.add("Barbarian_Round_Shield");
      } else if (opts.npcPreset === "goliath") {
        visibleProps.add("2H_Sword");
        visibleProps.add("Spike_Shield");
      } else {
        // Dynamic player equipment loadout!
        if (opts.weaponId === "bronze_dagger") visibleProps.add("Knife");
        else if (opts.weaponId === "shepherd_sling") visibleProps.add("Throwable");
      }

      let handR: THREE.Object3D | undefined;
      let handL: THREE.Object3D | undefined;

      cloned.traverse((obj) => {
        if (ALL_KAYKIT_TOGGLABLE_PROPS.has(obj.name)) {
          obj.visible = visibleProps.has(obj.name);
        }
        if (obj.name === "handslot.r") handR = obj;
        if (obj.name === "handslot.l") handL = obj;
        if (obj.name === "head") this.headBone = obj;

        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;

          if (mesh.material) {
            const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
            if (isBronzeBody && /Body|Arm|Leg|Helmet|Shield|Sword/i.test(obj.name)) {
              mat.color.lerp(new THREE.Color("#d9a24c"), 0.55);
              mat.metalness = Math.max(mat.metalness ?? 0, 0.42);
              mat.roughness = 0.42;
            } else if (tint && /Body|Cape|Arm|Head_Hooded/i.test(obj.name)) {
              mat.color.lerp(tint, strength);
            } else if (tint && opts.npcPreset === "goliath" && /Cape/i.test(obj.name)) {
              mat.color.set("#9e221b");
            }
            mesh.material = mat;
          }
        }
      });

      // Attach custom Old Testament gear cleanly to KayKit hand & head bone slots!
      if (handR) {
        if (!opts.npcPreset) {
          if (opts.weaponId === "bronze_hatchet") {
            handR.add(buildHandAttachment("hatchet", mats));
          } else if (opts.weaponId === "elisha_iron_hatchet") {
            handR.add(buildHandAttachment("iron_hatchet", mats));
          } else if (opts.weaponId === "shepherd_sling") {
            handR.add(buildHandAttachment("sling", mats));
          }
        } else if (opts.npcPreset === "jacob") {
          handR.add(buildHandAttachment("staff", mats));
        }
        this.weaponAnchor = handR;
      }
      if (handL) {
        if (!opts.npcPreset && opts.shieldId === "bronze_buckler") {
          handL.add(buildHandAttachment("buckler", mats));
        } else if (opts.npcPreset === "david") {
          handL.add(buildHandAttachment("staff", mats));
        }
      }
      if (this.headBone && opts.headId === "ophir_circlet") {
        const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 8, 22), mats.goldMat);
        circlet.rotation.x = Math.PI / 2;
        circlet.position.y = 0.36;
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.08, 1),
          new THREE.MeshStandardMaterial({ color: "#2dd4bf", emissive: "#0d9488", emissiveIntensity: 0.8 })
        );
        gem.position.set(0, 0.37, 0.33);
        this.headBone.add(circlet, gem);
      }

      if (opts.showPrayerSigil) {
        const sigil = new THREE.Group();
        sigil.position.y = targetH + 0.42;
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
        sigil.add(gem, ring);
        sigil.visible = false;
        this.root.add(sigil);
        this.prayerSigil = sigil;
      }
    } else {
      // Quaternius Animal customization (Golden Lion, Sandy Jackal, Grazing Sheep!)
      const scale = targetH / tmpl.baseHeight;
      cloned.scale.setScalar(scale);
      cloned.position.y = -tmpl.baseMinY * scale;
      addContactShadow(this.root, mats, opts.shadowRadius ?? (opts.animalKey === "lion" ? 1.05 : 0.75));
      cloned.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;

          const recolor = (m: THREE.Material) => {
            const mat = (m as THREE.MeshStandardMaterial).clone();
            if (opts.coatHex && mat.name === "Main") {
              mat.color.set(opts.coatHex);
            } else if (opts.lightCoatHex && mat.name === "Main_Light") {
              mat.color.set(opts.lightCoatHex);
            } else if (opts.animalKey === "lion" && mat.name === "Main_Dark") {
              mat.color.set("#7a411a");
            }
            mat.roughness = 0.85;
            return mat;
          };

          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map(recolor);
          } else if (mesh.material) {
            mesh.material = recolor(mesh.material);
          }
        }
      });
    }

    this.root.add(cloned);
    this.root.rotation.y = initialYaw;

    // Initialize Three.js AnimationMixer with all embedded studio skeletal clips!
    this.mixer = new THREE.AnimationMixer(cloned);
    for (const clip of tmpl.animations) {
      const action = this.mixer.clipAction(clip);
      this.actions.set(clip.name, action);
    }

    // Start in smooth Idle immediately (never T-pose!)
    const startClip = this.resolveClip(
      this.isAnimal
        ? ["AnimalArmature|Idle", "Idle"]
        : this.isGoliath
          ? ["2H_Melee_Idle", "Idle"]
          : ["Idle"]
    );
    if (startClip) {
      const a = this.actions.get(startClip)!;
      a.play();
      a.time = Math.random() * Math.max(0.5, a.getClip().duration);
      this.currentClipName = startClip;
    }
  }

  private resolveClip(candidates: string[]): string | null {
    for (const c of candidates) {
      if (this.actions.has(c)) return c;
    }
    // Fallback case-insensitive partial match
    for (const c of candidates) {
      const lower = c.toLowerCase();
      for (const k of this.actions.keys()) {
        if (k.toLowerCase().includes(lower)) return k;
      }
    }
    return this.actions.keys().next().value ?? null;
  }

  private fadeTo(clipName: string | null, fadeSec = 0.2, timeScale = 1.0) {
    if (!clipName) return;
    const next = this.actions.get(clipName);
    if (!next) return;

    next.timeScale = timeScale;
    if (this.currentClipName === clipName) {
      if (!next.isRunning()) next.play();
      return;
    }

    const prev = this.currentClipName ? this.actions.get(this.currentClipName) : null;
    next.reset().setEffectiveWeight(1).play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, fadeSec, false);
    }
    this.currentClipName = clipName;
    this.prevActionLoop = -1;
  }

  triggerHit() {
    this.hitTimer = 0.34;
    const clip = this.resolveClip(
      this.isAnimal
        ? ["AnimalArmature|Idle_HitReact_Left", "AnimalArmature|Idle_HitReact_Right"]
        : ["Hit_A", "Hit_B"]
    );
    if (clip) {
      const a = this.actions.get(clip)!;
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = false;
      this.fadeTo(clip, 0.08, 1.25);
    }
  }

  /**
   * Updates skeletal AnimationMixer + smooth shortest-arc rotation + synced 3D slash/dust VFX.
   */
  updateHumanoid(
    opts: {
      action: PublicPlayerState["action"];
      visualSpeed: number;
      targetYaw: number;
      worldPos: THREE.Vector3;
      scale?: number;
      isPraying?: boolean;
    },
    dt: number,
    vfx?: WorldVfxManager
  ) {
    const sc = opts.scale ?? 1;
    this.currYaw = dampAngle(this.currYaw, opts.targetYaw, 12, dt);
    this.root.rotation.y = this.currYaw;

    if (this.hitTimer > 0) {
      this.hitTimer = Math.max(0, this.hitTimer - dt);
      this.mixer.update(dt);
      return;
    }

    const moving = opts.visualSpeed > 0.32 || opts.action === "walking";
    let desiredClip: string | null = null;
    let timeScale = 1.0;

    if (moving) {
      if (opts.visualSpeed > 2.0) {
        desiredClip = this.resolveClip(["Running_A", "Running_B", "Walking_A"]);
        timeScale = Math.max(0.85, Math.min(1.45, opts.visualSpeed / 3.4));
      } else {
        desiredClip = this.resolveClip(["Walking_A", "Walking_B", "Running_A"]);
        timeScale = Math.max(0.75, Math.min(1.4, opts.visualSpeed / 1.8));
      }
    } else if (opts.action === "combat") {
      if (this.isGoliath) {
        desiredClip = this.resolveClip(["2H_Melee_Attack_Chop", "2H_Melee_Attack_Slice"]);
        timeScale = 0.92;
      } else if (this.isSling) {
        desiredClip = this.resolveClip(["Throw", "1H_Ranged_Shoot"]);
        timeScale = 1.1;
      } else {
        desiredClip = this.resolveClip(["1H_Melee_Attack_Slice_Diagonal", "1H_Melee_Attack_Chop"]);
        timeScale = 1.08;
      }
    } else if (opts.action === "woodcutting" || opts.action === "mining") {
      desiredClip = this.resolveClip(["1H_Melee_Attack_Chop", "2H_Melee_Attack_Chop"]);
      timeScale = 1.05;
    } else if (opts.action === "fishing") {
      desiredClip = this.resolveClip(["Interact", "Use_Item", "Idle"]);
      timeScale = 0.72;
    } else if (opts.action === "harvesting" || opts.action === "cooking") {
      desiredClip = this.resolveClip(["PickUp", "Interact", "Use_Item"]);
      timeScale = 0.95;
    } else if (opts.isPraying) {
      desiredClip = this.resolveClip(["Spellcasting", "Idle"]);
      timeScale = 0.85;
    } else {
      desiredClip = this.resolveClip(this.isGoliath ? ["2H_Melee_Idle", "Idle"] : ["Idle"]);
      timeScale = 0.95;
    }

    if (desiredClip) {
      const act = this.actions.get(desiredClip);
      if (act) act.setLoop(THREE.LoopRepeat, Infinity);
      this.fadeTo(desiredClip, moving ? 0.16 : 0.22, timeScale);
    }

    this.mixer.update(dt);

    // Trigger crisp 3D VFX synced to exact skeletal animation swing / footstep frames!
    if (vfx && this.currentClipName) {
      const active = this.actions.get(this.currentClipName);
      if (active) {
        const dur = Math.max(0.1, active.getClip().duration);
        const norm = (active.time % dur) / dur;
        const loopNum = Math.floor(active.time / dur);

        if (moving && opts.visualSpeed > 1.6) {
          const footBucket = Math.floor(norm * 2) + loopNum * 2;
          if (footBucket !== this.prevFootIdx) {
            this.prevFootIdx = footBucket;
            vfx.spawnDust(opts.worldPos, 0.85 * sc);
          }
        } else if (
          (opts.action === "combat" || opts.action === "woodcutting" || opts.action === "mining") &&
          norm >= 0.42 &&
          this.prevActionLoop !== loopNum
        ) {
          this.prevActionLoop = loopNum;
          const fxPos = new THREE.Vector3();
          if (this.weaponAnchor) {
            this.weaponAnchor.getWorldPosition(fxPos);
          } else {
            fxPos.copy(opts.worldPos).add(
              new THREE.Vector3(Math.sin(this.currYaw) * 0.85 * sc, 1.15 * sc, Math.cos(this.currYaw) * 0.85 * sc)
            );
          }

          if (opts.action === "combat") {
            const col = this.isGoliath ? "#ff7a59" : this.isSling ? "#93c5fd" : "#ffe484";
            vfx.spawnSlash(
              opts.worldPos.clone().add(new THREE.Vector3(Math.sin(this.currYaw) * 0.6 * sc, 1.12 * sc, Math.cos(this.currYaw) * 0.6 * sc)),
              this.currYaw,
              col,
              this.isGoliath ? 1.6 : 0.95,
              0.32
            );
            vfx.spawnBurst(fxPos, col, this.isGoliath ? 7 : 4, 2.2);
          } else if (opts.action === "woodcutting") {
            vfx.spawnSlash(
              opts.worldPos.clone().add(new THREE.Vector3(Math.sin(this.currYaw) * 0.55, 1.1, Math.cos(this.currYaw) * 0.55)),
              this.currYaw,
              "#fde68a",
              0.78,
              0.5
            );
            vfx.spawnBurst(fxPos, "#c49456", 6, 2.5);
          } else if (opts.action === "mining") {
            vfx.spawnBurst(fxPos, "#ffe066", 7, 3.0);
            vfx.spawnDust(fxPos.clone().setY(opts.worldPos.y), 0.72);
          }
        }
      }
    }
  }

  /**
   * Updates a rigged Quaternius 4-legged animal (Jackal, Lion, Grazing Sheep!) with smooth cross-fades.
   */
  updateAnimal(
    opts: {
      visualSpeed: number;
      targetYaw: number;
      inCombat: boolean;
      worldPos: THREE.Vector3;
      scale?: number;
      grazing?: boolean;
    },
    dt: number,
    t: number,
    vfx?: WorldVfxManager
  ) {
    const sc = opts.scale ?? 1;
    this.currYaw = dampAngle(this.currYaw, opts.targetYaw, 10, dt);
    this.root.rotation.y = this.currYaw;

    if (this.hitTimer > 0) {
      this.hitTimer = Math.max(0, this.hitTimer - dt);
      this.mixer.update(dt);
      return;
    }

    let desiredClip: string | null = null;
    let timeScale = 1.0;

    if (opts.visualSpeed > 1.6) {
      desiredClip = this.resolveClip(["AnimalArmature|Gallop", "AnimalArmature|Walk"]);
      timeScale = Math.max(0.85, Math.min(1.4, opts.visualSpeed / 2.4));
    } else if (opts.visualSpeed > 0.25) {
      desiredClip = this.resolveClip(["AnimalArmature|Walk", "AnimalArmature|Gallop"]);
      timeScale = Math.max(0.85, Math.min(1.5, opts.visualSpeed / 1.2));
    } else if (opts.inCombat) {
      desiredClip = this.resolveClip(["AnimalArmature|Attack", "AnimalArmature|Attack_Headbutt"]);
      timeScale = 1.05;
    } else if (opts.grazing) {
      const eatCycle = Math.sin(t * 0.35 + this.idleSeed) > -0.15;
      desiredClip = this.resolveClip(eatCycle ? ["AnimalArmature|Eating", "AnimalArmature|Idle"] : ["AnimalArmature|Idle_2", "AnimalArmature|Idle"]);
      timeScale = 0.85;
    } else {
      desiredClip = this.resolveClip(["AnimalArmature|Idle", "AnimalArmature|Idle_2"]);
      timeScale = 0.9;
    }

    if (desiredClip) {
      const act = this.actions.get(desiredClip);
      if (act) act.setLoop(THREE.LoopRepeat, Infinity);
      this.fadeTo(desiredClip, 0.2, timeScale);
    }

    this.mixer.update(dt);

    // Sync beast claw/bite slash VFX in combat!
    if (vfx && opts.inCombat && opts.visualSpeed <= 0.25 && this.currentClipName) {
      const active = this.actions.get(this.currentClipName);
      if (active) {
        const dur = Math.max(0.1, active.getClip().duration);
        const norm = (active.time % dur) / dur;
        const loopNum = Math.floor(active.time / dur);
        if (norm >= 0.44 && this.prevActionLoop !== loopNum) {
          this.prevActionLoop = loopNum;
          vfx.spawnSlash(
            opts.worldPos.clone().add(new THREE.Vector3(Math.sin(this.currYaw) * 0.7 * sc, 0.72 * sc, Math.cos(this.currYaw) * 0.7 * sc)),
            this.currYaw,
            "#fdba74",
            0.88 * sc,
            0.5
          );
        }
      }
    }
  }

  dispose() {
    this.mixer.stopAllAction();
  }
}
