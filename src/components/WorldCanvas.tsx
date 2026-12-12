"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  buildAlbionHumanoid,
  buildAlbionLandmarks,
  buildAlbionMonster,
  buildAlbionMonument,
  buildAlbionResource,
  createCurvedGrassTuftGeometry,
  type CharacterRig,
  type HumanoidRig,
} from "@/lib/graphics/albionMeshes";
import { createAlbionMaterialPack, createAlbionSkyDome } from "@/lib/graphics/albionTextures";
import {
  createAnimState,
  damp,
  updateHumanoidRig,
  updateQuadrupedRig,
  WorldVfxManager,
  type AnimState,
} from "@/lib/graphics/animator";
import {
  AnimatedGlbActor,
  GlbAssetLibrary,
  type CharacterModelKey,
  type NatureModelKey,
} from "@/lib/graphics/glbLibrary";
import { ITEMS } from "@/shared/items";
import {
  INK_SCHOOLS,
  type ChatBroadcast,
  type GroundItemState,
  type HitsplatEvent,
  type MonsterRuntimeState,
  type PublicPlayerState,
  type WorldResourceState,
} from "@/shared/types";
import {
  getRiverCenterX,
  getTerrainAt,
  getTerrainHeight,
  WORLD_MONSTERS,
  WORLD_MONUMENTS,
  WORLD_NPCS,
  WORLD_RESOURCES,
  WORLD_SIZE,
} from "@/shared/worldData";

export interface ContextMenuOption {
  label: string;
  targetName: string;
  color: string;
  onSelect: () => void;
}

export interface ContextMenuState {
  x: number;
  y: number;
  options: ContextMenuOption[];
}

export interface WorldInteractTarget {
  kind: "terrain" | "resource" | "npc" | "monument" | "monster" | "ground_item" | "player";
  id?: string;
  name: string;
  actionVerb: string;
  examine: string;
  color: string;
  x?: number;
  z?: number;
  ringRadius?: number;
}

interface OverheadBubble {
  id: string;
  playerId: string;
  text: string;
  color: string;
  effect?: ChatBroadcast["effect"];
  expiresAt: number;
}

interface FloatingHitsplat extends HitsplatEvent {
  createdAt: number;
}

interface WorldCanvasProps {
  myPlayerId: string | null;
  players: PublicPlayerState[];
  monsters: MonsterRuntimeState[];
  resources: WorldResourceState[];
  groundItems: GroundItemState[];
  overheadBubbles: OverheadBubble[];
  hitsplats: FloatingHitsplat[];
  digTarget: { x: number; z: number; title: string } | null;
  cameraYawRef: React.MutableRefObject<number>;
  onMove: (x: number, z: number) => void;
  onInteractResource: (id: string) => void;
  onInteractNpc: (id: string) => void;
  onInteractMonument: (id: string) => void;
  onAttackMonster: (id: string) => void;
  onPickupItem: (id: string) => void;
  onExamine: (text: string) => void;
}

interface OverlayLabel {
  key: string;
  x: number;
  y: number;
  text: string;
  subtext?: string;
  color: string;
  hpRatio?: number;
  bubble?: { text: string; color: string; effect?: ChatBroadcast["effect"] };
}

interface ProjectedSplat {
  id: string;
  x: number;
  y: number;
  amount: number;
  kind: HitsplatEvent["kind"];
  progress: number;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 91.3458) * 47453.5453;
  return x - Math.floor(x);
}

function getNpcGlbProfile(npcId: string): {
  modelKey: CharacterModelKey;
  npcPreset: "eli" | "elisha" | "david" | "jacob" | "esau" | "bezalel";
  height: number;
} {
  switch (npcId) {
    case "npc_eli":
      return { modelKey: "sage", npcPreset: "eli", height: 2.08 };
    case "npc_elisha":
      return { modelKey: "sage", npcPreset: "elisha", height: 2.08 };
    case "npc_david":
      return { modelKey: "shepherd", npcPreset: "david", height: 1.88 };
    case "npc_jacob":
      return { modelKey: "shepherd", npcPreset: "jacob", height: 2.02 };
    case "npc_esau":
      return { modelKey: "shepherd", npcPreset: "esau", height: 2.08 };
    case "npc_bezalel":
    default:
      return { modelKey: "warrior", npcPreset: "bezalel", height: 2.06 };
  }
}

export function WorldCanvas({
  myPlayerId,
  players,
  monsters,
  resources,
  groundItems,
  overheadBubbles,
  hitsplats,
  digTarget,
  cameraYawRef,
  onMove,
  onInteractResource,
  onInteractNpc,
  onInteractMonument,
  onAttackMonster,
  onPickupItem,
  onExamine,
}: WorldCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoverTarget, setHoverTarget] = useState<WorldInteractTarget | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [labels, setLabels] = useState<OverlayLabel[]>([]);
  const [projectedSplats, setProjectedSplats] = useState<ProjectedSplat[]>([]);
  const [modelProgress, setModelProgress] = useState<{ loaded: number; total: number } | null>(null);

  const playersRef = useRef(players);
  const monstersRef = useRef(monsters);
  const resourcesRef = useRef(resources);
  const groundItemsRef = useRef(groundItems);
  const bubblesRef = useRef(overheadBubbles);
  const hitsplatsRef = useRef(hitsplats);
  const myIdRef = useRef(myPlayerId);
  const digTargetRef = useRef(digTarget);
  const hoverTargetRef = useRef<WorldInteractTarget | null>(null);
  const callbacksRef = useRef({
    onMove,
    onInteractResource,
    onInteractNpc,
    onInteractMonument,
    onAttackMonster,
    onPickupItem,
    onExamine,
  });

  playersRef.current = players;
  monstersRef.current = monsters;
  resourcesRef.current = resources;
  groundItemsRef.current = groundItems;
  bubblesRef.current = overheadBubbles;
  hitsplatsRef.current = hitsplats;
  myIdRef.current = myPlayerId;
  digTargetRef.current = digTarget;
  callbacksRef.current = {
    onMove,
    onInteractResource,
    onInteractNpc,
    onInteractMonument,
    onAttackMonster,
    onPickupItem,
    onExamine,
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const mats = createAlbionMaterialPack();
    const sky = createAlbionSkyDome();
    const glbLib = new GlbAssetLibrary();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#cbe2f0");
    scene.fog = new THREE.FogExp2("#ebdfc4", 0.0085);
    scene.add(sky.skyGroup);

    const vfx = new WorldVfxManager(scene, mats);

    // Albion Online signature tighter isometric-leaning FOV (37 deg)
    const camera = new THREE.PerspectiveCamera(
      37,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.5,
      190
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    // === ALBION GOLDEN-HOUR THREE-POINT PAINTERLY LIGHTING ===
    const hemi = new THREE.HemisphereLight("#dff2ff", "#b58e5e", 1.04);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight("#ffe8ba", 1.75);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.035;
    const shadowBound = 28;
    sun.shadow.camera.left = -shadowBound;
    sun.shadow.camera.right = shadowBound;
    sun.shadow.camera.top = shadowBound;
    sun.shadow.camera.bottom = -shadowBound;
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 95;
    scene.add(sun);
    scene.add(sun.target);

    const rimLight = new THREE.DirectionalLight("#9ed0ff", 0.5);
    rimLight.position.set(-28, 20, -24);
    scene.add(rimLight);

    // === HAND-PAINTED ALBION TERRAIN WITH MICRO-BUMP RELIEF ===
    const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 112, 112);
    terrainGeo.rotateX(-Math.PI / 2);
    terrainGeo.translate(WORLD_SIZE / 2, 0, WORLD_SIZE / 2);

    const posAttr = terrainGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      posAttr.setY(i, getTerrainHeight(x, z));
    }
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: mats.terrainTexture,
      bumpMap: mats.terrainBumpTexture,
      bumpScale: 0.06,
      roughness: 0.94,
      metalness: 0.02,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    terrainMesh.userData = {
      interact: {
        kind: "terrain",
        name: "Ground",
        actionVerb: "Walk here",
        examine: "Sun-baked Levant soil of the Lands of Shiloh.",
        color: "#ffffff",
      } satisfies WorldInteractTarget,
    };
    scene.add(terrainMesh);

    // === ANIMATED CAUSTIC JORDAN RIVER ===
    const waterGeo = new THREE.PlaneGeometry(14, 54, 18, 60);
    waterGeo.rotateX(-Math.PI / 2);
    const wPos = waterGeo.attributes.position;
    for (let i = 0; i < wPos.count; i++) {
      const lz = wPos.getZ(i) + 31;
      const lx = wPos.getX(i) + getRiverCenterX(lz);
      wPos.setX(i, lx);
      wPos.setZ(i, lz);
    }
    waterGeo.computeVertexNormals();
    const waterMat = new THREE.MeshStandardMaterial({
      map: mats.waterTexture,
      color: "#7ae3f7",
      roughness: 0.2,
      metalness: 0.16,
      transparent: true,
      opacity: 0.88,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = -0.05;
    waterMesh.receiveShadow = true;
    scene.add(waterMesh);

    // === SCULPTED ARCHITECTURAL LANDMARKS & CANYON MESAS ===
    const { root: landmarks, animatedFlags } = buildAlbionLandmarks(mats);
    scene.add(landmarks);

    // Group for upgraded CC0 GLB Village Props & Oasis Palms & Grazing Sheep!
    const glbWorldProps = new THREE.Group();
    scene.add(glbWorldProps);
    const ambientAnimals: Array<{ actor: AnimatedGlbActor; pos: THREE.Vector3; yaw: number }> = [];

    // === INSTANCED CURVED MEADOW GRASS & RIVER REEDS ===
    const dummy = new THREE.Object3D();

    const grassGeo = createCurvedGrassTuftGeometry();
    const grassMat = new THREE.MeshStandardMaterial({
      color: "#8eb046",
      roughness: 0.88,
      side: THREE.DoubleSide,
    });
    const grassPositions: Array<[number, number, number]> = [];
    for (let i = 0; i < 480; i++) {
      const gx = 5 + seededRand(i * 3.1 + 1) * (WORLD_SIZE - 10);
      const gz = 5 + seededRand(i * 7.3 + 2) * (WORLD_SIZE - 10);
      if (getTerrainAt(gx, gz) === "grass") {
        grassPositions.push([gx, getTerrainHeight(gx, gz), gz]);
      }
    }
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassPositions.length);
    grassPositions.forEach(([gx, gy, gz], idx) => {
      dummy.position.set(gx, gy, gz);
      dummy.rotation.set(0, seededRand(idx * 5.7) * Math.PI * 2, (seededRand(idx * 2.1) - 0.5) * 0.18);
      const sc = 0.72 + seededRand(idx * 9.3) * 0.78;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      grassInst.setMatrixAt(idx, dummy.matrix);
    });
    grassInst.instanceMatrix.needsUpdate = true;
    scene.add(grassInst);

    const reedGeo = new THREE.CapsuleGeometry(0.032, 0.95, 4, 8);
    reedGeo.translate(0, 0.48, 0);
    const reedMat = new THREE.MeshStandardMaterial({ color: "#5f8f3d", roughness: 0.86 });
    const reedPositions: Array<[number, number, number]> = [];
    for (let z = 8; z <= 54; z += 1.2) {
      if (z >= 27 && z <= 32) continue;
      const rx = getRiverCenterX(z);
      for (const side of [-1, 1]) {
        const x = rx + side * (2.5 + seededRand(z * 11 + side) * 0.9);
        reedPositions.push([x, getTerrainHeight(x, z), z + (seededRand(z * 4 + side) - 0.5) * 0.5]);
      }
    }
    const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, reedPositions.length);
    reedPositions.forEach(([rx, ry, rz], idx) => {
      dummy.position.set(rx, ry, rz);
      dummy.rotation.set(
        (seededRand(idx * 3.1) - 0.5) * 0.22,
        seededRand(idx * 8.2) * Math.PI,
        (seededRand(idx * 4.9) - 0.5) * 0.22
      );
      const sc = 0.75 + seededRand(idx * 6.4) * 0.65;
      dummy.scale.set(1, sc, 1);
      dummy.updateMatrix();
      reedInst.setMatrixAt(idx, dummy.matrix);
    });
    reedInst.castShadow = true;
    reedInst.instanceMatrix.needsUpdate = true;
    scene.add(reedInst);

    // === AMBIENT SUNLIT DUST MOTES & SACRED GOLDEN SPARKLES ===
    const moteCount = 140;
    const motePos = new Float32Array(moteCount * 3);
    const moteColors = new Float32Array(moteCount * 3);
    const goldColor = new THREE.Color("#ffe580");
    const dustColor = new THREE.Color("#fff5d6");
    for (let i = 0; i < moteCount; i++) {
      if (i < 42) {
        const aroundPillar = i < 26;
        const cx = aroundPillar ? 28 : 32;
        const cz = aroundPillar ? 25 : 25;
        motePos[i * 3] = cx + (Math.random() - 0.5) * 2.6;
        motePos[i * 3 + 1] = 0.5 + Math.random() * 5.2;
        motePos[i * 3 + 2] = cz + (Math.random() - 0.5) * 2.6;
        moteColors[i * 3] = goldColor.r;
        moteColors[i * 3 + 1] = goldColor.g;
        moteColors[i * 3 + 2] = goldColor.b;
      } else {
        motePos[i * 3] = 8 + Math.random() * (WORLD_SIZE - 16);
        motePos[i * 3 + 1] = 0.6 + Math.random() * 4.5;
        motePos[i * 3 + 2] = 8 + Math.random() * (WORLD_SIZE - 16);
        moteColors[i * 3] = dustColor.r;
        moteColors[i * 3 + 1] = dustColor.g;
        moteColors[i * 3 + 2] = dustColor.b;
      }
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
    moteGeo.setAttribute("color", new THREE.BufferAttribute(moteColors, 3));
    const moteMat = new THREE.PointsMaterial({
      size: 0.3,
      map: mats.particleTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    // === INTERACTABLE OBJECTS ===
    const pickableRoot = new THREE.Group();
    scene.add(pickableRoot);

    const swayingMeshes: Array<{ mesh: THREE.Object3D; phase: number; amp: number }> = [];
    const resourceMeshes = new Map<
      string,
      {
        def: (typeof WORLD_RESOURCES)[number];
        interact: WorldInteractTarget;
        group: THREE.Group;
        activePart: THREE.Object3D;
        depletedPart: THREE.Object3D;
        glbUpgraded: boolean;
      }
    >();

    for (const res of WORLD_RESOURCES) {
      const built = buildAlbionResource(res, mats);
      if (built.swayRoot) {
        swayingMeshes.push({
          mesh: built.swayRoot,
          phase: res.x * 0.7 + res.z,
          amp: res.kind === "fishing_spot" ? 0.14 : 0.028,
        });
      }
      const interact: WorldInteractTarget = {
        kind: "resource",
        id: res.id,
        name: res.name,
        actionVerb: res.actionVerb,
        examine: res.examine,
        color: "#67e8f9",
        x: res.x,
        z: res.z,
        ringRadius: res.kind.includes("tree") ? 1.55 : 1.15,
      };
      built.group.traverse((c) => {
        c.userData.interact = interact;
      });
      pickableRoot.add(built.group);
      resourceMeshes.set(res.id, {
        def: res,
        interact,
        group: built.group,
        activePart: built.activePart,
        depletedPart: built.depletedPart,
        glbUpgraded: false,
      });
    }

    // Monuments
    const animatedMonuments: Array<{ kind: "flame" | "pillar" | "float"; mesh: THREE.Object3D }> = [];
    for (const mon of WORLD_MONUMENTS) {
      const built = buildAlbionMonument(mon, mats);
      animatedMonuments.push(...built.animTargets);
      const interact: WorldInteractTarget = {
        kind: "monument",
        id: mon.id,
        name: mon.name,
        actionVerb: mon.actionVerb,
        examine: mon.examine,
        color: "#fde047",
        x: mon.x,
        z: mon.z,
        ringRadius: mon.kind === "altar" || mon.kind === "furnace" ? 1.75 : 1.35,
      };
      built.group.traverse((c) => {
        c.userData.interact = interact;
      });
      pickableRoot.add(built.group);
    }

    // Living NPCs (instant sculpted fallback, auto-upgraded to rigged CC0 KayKit GLBs!)
    const npcEntries: Array<{
      def: (typeof WORLD_NPCS)[number];
      interact: WorldInteractTarget;
      fallbackRig?: HumanoidRig;
      fallbackAnim: AnimState;
      glbActor?: AnimatedGlbActor;
      pos: THREE.Vector3;
      baseFacing: number;
    }> = [];

    for (const npc of WORLD_NPCS) {
      const rig = buildAlbionHumanoid(mats, {
        robeColor: npc.robeColor,
        trimColor: npc.trimColor,
        skinColor: npc.skinColor,
        beardColor: npc.beardColor,
        hasStaff: npc.hasStaff,
      });
      const y = getTerrainHeight(npc.x, npc.z);
      rig.root.position.set(npc.x, y, npc.z);
      rig.root.rotation.y = npc.facing;

      const badge = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 1),
        new THREE.MeshBasicMaterial({ color: npc.questId ? "#facc15" : "#60a5fa" })
      );
      badge.position.y = 2.48;
      rig.root.add(badge);
      animatedMonuments.push({ kind: "float", mesh: badge });

      const interact: WorldInteractTarget = {
        kind: "npc",
        id: npc.id,
        name: npc.name,
        actionVerb: "Talk-to",
        examine: `${npc.title} — ${npc.examine}`,
        color: "#facc15",
        x: npc.x,
        z: npc.z,
        ringRadius: 0.95,
      };
      rig.root.traverse((c) => {
        c.userData.interact = interact;
      });
      pickableRoot.add(rig.root);

      npcEntries.push({
        def: npc,
        interact,
        fallbackRig: rig,
        fallbackAnim: createAnimState(npc.facing, npc.x * 1.3 + npc.z),
        pos: new THREE.Vector3(npc.x, y, npc.z),
        baseFacing: npc.facing,
      });
    }

    // === UPGRADE WORLD TO STUDIO CC0 RIGGED GLB MODELS AS THEY FINISH LOADING ===
    let glbPropsPlaced = false;
    const upgradeLoadedGlbWorld = () => {
      // 1. Upgrade NPCs to rigged KayKit GLB characters!
      for (const npc of npcEntries) {
        if (npc.glbActor) continue;
        const prof = getNpcGlbProfile(npc.def.id);
        const tmpl = glbLib.get(prof.modelKey);
        if (!tmpl) continue;

        if (npc.fallbackRig) {
          pickableRoot.remove(npc.fallbackRig.root);
          npc.fallbackRig = undefined;
        }
        const actor = new AnimatedGlbActor(
          tmpl,
          mats,
          {
            kind: "humanoid",
            modelKey: prof.modelKey,
            targetHeight: prof.height,
            tintHex: npc.def.robeColor,
            tintStrength: 0.36,
            npcPreset: prof.npcPreset,
          },
          npc.baseFacing
        );
        actor.root.position.copy(npc.pos);

        const badge = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.18, 1),
          new THREE.MeshBasicMaterial({ color: npc.def.questId ? "#facc15" : "#60a5fa" })
        );
        badge.position.y = prof.height + 0.45;
        actor.root.add(badge);
        animatedMonuments.push({ kind: "float", mesh: badge });

        actor.root.traverse((c) => {
          c.userData.interact = npc.interact;
        });
        pickableRoot.add(actor.root);
        npc.glbActor = actor;
      }

      // 2. Upgrade Trees, Stumps, Rocks & Bushes to studio-sculpted Quaternius CC0 GLBs!
      for (const entry of resourceMeshes.values()) {
        if (entry.glbUpgraded) continue;
        const kind = entry.def.kind;

        if (kind === "acacia_tree" || kind === "cedar_tree") {
          const idx = Math.abs(Math.round(entry.def.x + entry.def.z)) % 2;
          const isNearRiver = Math.abs(entry.def.x - getRiverCenterX(entry.def.z)) < 8;
          const treeKey: NatureModelKey =
            kind === "cedar_tree"
              ? idx === 0
                ? "cedar_1"
                : "cedar_2"
              : isNearRiver && idx === 0
                ? "palm_1"
                : idx === 0
                  ? "acacia_1"
                  : "acacia_2";
          if (!glbLib.has(treeKey) || !glbLib.has("stump")) continue;

          const glbTree = glbLib.instantiateStaticProp(
            treeKey,
            kind === "cedar_tree" ? 5.2 : treeKey === "palm_1" ? 4.4 : 4.2,
            kind === "cedar_tree" ? "#2e6b34" : "#8fae3e"
          );
          const glbStump = glbLib.instantiateStaticProp("stump", 0.65);
          if (!glbTree || !glbStump) continue;

          glbTree.rotation.y = seededRand(entry.def.x * 3.7 + entry.def.z) * Math.PI * 2;
          glbStump.rotation.y = glbTree.rotation.y;

          const sway = new THREE.Group();
          sway.add(glbTree);
          swayingMeshes.push({ mesh: sway, phase: entry.def.x * 0.7 + entry.def.z, amp: 0.022 });

          entry.activePart.clear();
          entry.activePart.add(sway);
          entry.depletedPart.clear();
          entry.depletedPart.add(glbStump);
          entry.group.traverse((c) => {
            c.userData.interact = entry.interact;
          });
          entry.glbUpgraded = true;
        } else if (kind === "lentil_patch" || kind === "herb_tuft") {
          if (!glbLib.has("bush_1")) continue;
          const bush = glbLib.instantiateStaticProp(
            "bush_1",
            1.1,
            kind === "lentil_patch" ? "#d9562e" : "#62a840"
          );
          if (!bush) continue;
          bush.rotation.y = seededRand(entry.def.x * 5.1) * Math.PI * 2;
          entry.activePart.clear();
          entry.activePart.add(bush);
          entry.group.traverse((c) => {
            c.userData.interact = entry.interact;
          });
          entry.glbUpgraded = true;
        } else {
          entry.glbUpgraded = true;
        }
      }

      // 3. Place CC0 Oasis Palms, Sculpted Village Well/Cart/Barrels, Decorative Rocks & Animated Grazing Sheep!
      if (
        !glbPropsPlaced &&
        glbLib.has("palm_1") &&
        glbLib.has("well") &&
        glbLib.has("cart") &&
        glbLib.has("barrel") &&
        glbLib.has("rock_1") &&
        glbLib.has("rock_2") &&
        glbLib.has("sheep")
      ) {
        glbPropsPlaced = true;

        // Swap procedural Shiloh Well & Sheep for studio CC0 GLB assets!
        const oldWell = landmarks.getObjectByName("proceduralWell");
        if (oldWell) oldWell.visible = false;
        const oldSheep = landmarks.getObjectByName("proceduralSheep");
        if (oldSheep) oldSheep.visible = false;

        const glbWell = glbLib.instantiateStaticProp("well", 2.95);
        if (glbWell) {
          glbWell.position.set(27.5, getTerrainHeight(27.5, 27.8), 27.8);
          glbWell.rotation.y = 0.4;
          glbWorldProps.add(glbWell);
        }

        // Oasis Palm Trees framing the Jordan River banks
        const palmSpots: Array<[number, number, number]> = [
          [41.5, 22.5, 4.7],
          [40.2, 34.5, 4.3],
          [46.5, 25.0, 5.0],
          [45.8, 37.5, 4.5],
          [35.2, 16.5, 4.4],
          [28.5, 16.5, 4.6],
        ];
        for (const [px, pz, h] of palmSpots) {
          const palm = glbLib.instantiateStaticProp("palm_1", h);
          if (palm) {
            palm.position.set(px, getTerrainHeight(px, pz), pz);
            palm.rotation.y = seededRand(px * 4.2 + pz) * Math.PI * 2;
            glbWorldProps.add(palm);
            swayingMeshes.push({ mesh: palm, phase: px + pz, amp: 0.025 });
          }
        }

        // Merchant Cart & Barrel Clusters beside Shiloh Market Stalls!
        const cart = glbLib.instantiateStaticProp("cart", 1.75);
        if (cart) {
          cart.position.set(24.4, getTerrainHeight(24.4, 34.2), 34.2);
          cart.rotation.y = 0.65;
          glbWorldProps.add(cart);
        }
        const barrelSpots: Array<[number, number]> = [
          [26.2, 29.5],
          [26.9, 29.8],
          [37.8, 29.2],
          [38.3, 29.8],
          [16.2, 31.2],
        ];
        for (const [bx, bz] of barrelSpots) {
          const barrel = glbLib.instantiateStaticProp("barrel", 0.88);
          if (barrel) {
            barrel.position.set(bx, getTerrainHeight(bx, bz), bz);
            glbWorldProps.add(barrel);
          }
        }

        // Studio-sculpted CC0 Boulders scattered across Quarry & Savanna
        for (let i = 0; i < 36; i++) {
          const rx = 5 + seededRand(i * 13.7 + 4) * (WORLD_SIZE - 10);
          const rz = 5 + seededRand(i * 17.9 + 9) * (WORLD_SIZE - 10);
          const t = getTerrainAt(rx, rz);
          if (t !== "quarry" && t !== "sand" && t !== "grass") continue;
          if (rx > 24 && rx < 40 && rz > 21 && rz < 37) continue;
          const rk = glbLib.instantiateStaticProp(
            i % 2 === 0 ? "rock_1" : "rock_2",
            0.7 + seededRand(i * 5.2) * 1.15,
            t === "quarry" ? "#b86b42" : "#b8ab92"
          );
          if (rk) {
            rk.position.set(rx, getTerrainHeight(rx, rz) - 0.06, rz);
            rk.rotation.y = seededRand(i * 8.1) * Math.PI * 2;
            glbWorldProps.add(rk);
          }
        }

        // Live Animated Grazing Sheep in Jacob's Pasture!
        const sheepTmpl = glbLib.get("sheep");
        if (sheepTmpl) {
          const flock: Array<[number, number, number]> = [
            [10.2, 37.8, 0.7],
            [13.4, 42.4, -1.2],
            [16.8, 38.6, 2.3],
          ];
          for (const [sx, sz, yaw] of flock) {
            const actor = new AnimatedGlbActor(
              sheepTmpl,
              mats,
              {
                kind: "animal",
                animalKey: "sheep",
                targetHeight: 1.12,
                coatHex: "#f7f2e4",
                lightCoatHex: "#fffcf5",
                shadowRadius: 0.62,
              },
              yaw
            );
            const sy = getTerrainHeight(sx, sz);
            actor.root.position.set(sx, sy, sz);
            glbWorldProps.add(actor.root);
            ambientAnimals.push({ actor, pos: new THREE.Vector3(sx, sy, sz), yaw });
          }
        }
      }
    };

    glbLib.onAnyReady(upgradeLoadedGlbWorld);
    setModelProgress({ loaded: 0, total: 20 });
    glbLib
      .loadAll((loaded, total) => {
        setModelProgress(loaded >= total ? null : { loaded, total });
      })
      .then(() => {
        upgradeLoadedGlbWorld();
        setModelProgress(null);
      });

    // === ALBION 3D GROUND HOVER RING & CLICK-TO-WALK RIPPLE ===
    const hoverRingMat = new THREE.MeshBasicMaterial({
      map: mats.glowRingTex,
      color: "#fde047",
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const hoverRing = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), hoverRingMat);
    hoverRing.rotation.x = -Math.PI / 2;
    hoverRing.visible = false;
    scene.add(hoverRing);

    const walkRippleMat = new THREE.MeshBasicMaterial({
      map: mats.glowRingTex,
      color: "#fde047",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const walkRipple = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), walkRippleMat);
    walkRipple.rotation.x = -Math.PI / 2;
    walkRipple.visible = false;
    scene.add(walkRipple);
    let walkRippleStart = 0;

    // Golden Clue Dig Beacon
    const digBeacon = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.52, 6.2, 16),
      new THREE.MeshBasicMaterial({ color: "#facc15", transparent: true, opacity: 0.34, depthWrite: false })
    );
    beam.position.y = 3.1;
    digBeacon.add(beam);
    const xBar1 = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.11, 1.55, 4, 8),
      new THREE.MeshBasicMaterial({ color: "#fde047" })
    );
    xBar1.rotation.z = Math.PI / 2;
    xBar1.rotation.y = Math.PI / 4;
    xBar1.position.y = 0.14;
    const xBar2 = xBar1.clone();
    xBar2.rotation.y = -Math.PI / 4;
    digBeacon.add(xBar1, xBar2);
    digBeacon.visible = false;
    scene.add(digBeacon);

    // Dynamic entity caches (supports seamless upgrade from procedural fallback -> rigged GLB!)
    const playerEntities = new Map<
      string,
      {
        fallbackRig?: HumanoidRig;
        glbActor?: AnimatedGlbActor;
        anim: AnimState;
        eqKey: string;
        usingGlb: boolean;
        currX: number;
        currZ: number;
        prevHp: number;
      }
    >();
    const monsterEntities = new Map<
      string,
      {
        fallbackRig?: CharacterRig;
        glbActor?: AnimatedGlbActor;
        anim: AnimState;
        usingGlb: boolean;
        currX: number;
        currZ: number;
        prevHp: number;
      }
    >();
    const groundItemMeshes = new Map<string, THREE.Group>();

    // Smoothly damped Albion orbital camera state
    let camPitch = 0.72;
    let targetCamPitch = 0.72;
    let camDistance = 21.0;
    let targetCamDistance = 21.0;
    let targetCamYaw = cameraYawRef.current;
    const camLookAt = new THREE.Vector3(32, 0.8, 32);
    const myPlayerWorldPos = new THREE.Vector3(32, 0, 32);
    let hasLocalPlayer = false;

    const keysDown = new Set<string>();
    let isDraggingCam = false;
    let lastMouseX = 0;
    let lastMouseY = 0;

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    function pickAtClientPos(clientX: number, clientY: number): {
      target: WorldInteractTarget | null;
      worldPoint: THREE.Vector3 | null;
    } {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const hits = raycaster.intersectObjects(pickableRoot.children, true);
      for (const hit of hits) {
        if (!hit.object.visible) continue;
        let visibleChain = true;
        let cur: THREE.Object3D | null = hit.object;
        while (cur) {
          if (!cur.visible) {
            visibleChain = false;
            break;
          }
          cur = cur.parent;
        }
        if (!visibleChain) continue;
        const interact = hit.object.userData.interact as WorldInteractTarget | undefined;
        if (interact) {
          return { target: interact, worldPoint: hit.point };
        }
      }

      const groundHits = raycaster.intersectObject(terrainMesh, false);
      if (groundHits.length > 0) {
        const pt = groundHits[0].point;
        return {
          target: {
            kind: "terrain",
            name: "Ground",
            actionVerb: "Walk here",
            examine: "Warm earth of Canaan.",
            color: "#ffffff",
            x: pt.x,
            z: pt.z,
          },
          worldPoint: pt,
        };
      }
      return { target: null, worldPoint: null };
    }

    function executePrimary(target: WorldInteractTarget, worldPoint: THREE.Vector3 | null) {
      const cbs = callbacksRef.current;
      if (target.kind === "resource" && target.id) cbs.onInteractResource(target.id);
      else if (target.kind === "npc" && target.id) cbs.onInteractNpc(target.id);
      else if (target.kind === "monument" && target.id) cbs.onInteractMonument(target.id);
      else if (target.kind === "monster" && target.id) cbs.onAttackMonster(target.id);
      else if (target.kind === "ground_item" && target.id) cbs.onPickupItem(target.id);
      else if (target.kind === "terrain" && worldPoint) cbs.onMove(worldPoint.x, worldPoint.z);
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
        isDraggingCam = true;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        return;
      }
      if (e.button === 0) {
        setContextMenu(null);
        const { target, worldPoint } = pickAtClientPos(e.clientX, e.clientY);
        if (!target) return;
        if (worldPoint) {
          walkRipple.position.set(worldPoint.x, getTerrainHeight(worldPoint.x, worldPoint.z) + 0.08, worldPoint.z);
          walkRippleMat.color.set(
            target.kind === "terrain" ? "#fde047" : target.kind === "monster" ? "#f87171" : "#67e8f9"
          );
          walkRipple.visible = true;
          walkRippleStart = Date.now();
        }
        executePrimary(target, worldPoint);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isDraggingCam) {
        const dx = e.clientX - lastMouseX;
        const dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        targetCamYaw -= dx * 0.008;
        targetCamPitch = Math.max(0.36, Math.min(1.18, targetCamPitch + dy * 0.006));
        return;
      }
      const { target } = pickAtClientPos(e.clientX, e.clientY);
      const valid = target && target.kind !== "terrain" ? target : null;
      hoverTargetRef.current = valid;
      setHoverTarget(valid);
    };

    const onPointerUp = () => {
      isDraggingCam = false;
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      const { target, worldPoint } = pickAtClientPos(e.clientX, e.clientY);
      const rect = container.getBoundingClientRect();
      const options: ContextMenuOption[] = [];

      if (target && target.kind !== "terrain") {
        options.push({
          label: target.actionVerb,
          targetName: target.name,
          color: target.color,
          onSelect: () => {
            executePrimary(target, worldPoint);
            setContextMenu(null);
          },
        });
        options.push({
          label: "Examine",
          targetName: target.name,
          color: "#cbd5e1",
          onSelect: () => {
            callbacksRef.current.onExamine(`${target.name}: ${target.examine}`);
            setContextMenu(null);
          },
        });
      }

      if (worldPoint) {
        options.push({
          label: "Walk here",
          targetName: "",
          color: "#ffffff",
          onSelect: () => {
            callbacksRef.current.onMove(worldPoint.x, worldPoint.z);
            setContextMenu(null);
          },
        });
      }

      options.push({
        label: "Cancel",
        targetName: "",
        color: "#94a3b8",
        onSelect: () => setContextMenu(null),
      });

      setContextMenu({
        x: Math.min(rect.width - 210, Math.max(8, e.clientX - rect.left)),
        y: Math.min(rect.height - 140, Math.max(8, e.clientY - rect.top)),
        options,
      });
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetCamDistance = Math.max(10.5, Math.min(34, targetCamDistance + e.deltaY * 0.015));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === "INPUT" || document.activeElement?.tagName === "TEXTAREA") {
        return;
      }
      keysDown.add(e.key.toLowerCase());
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.key.toLowerCase());
    };

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("contextmenu", onContextMenu);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("resize", onResize);

    // === MAIN FRAME-RATE-INDEPENDENT RENDER & SKELETAL ANIMATION LOOP ===
    let animId = 0;
    let frameCount = 0;
    let lastPerf = performance.now();
    const tempProj = new THREE.Vector3();
    const tempPos = new THREE.Vector3();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      frameCount++;

      const nowPerf = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (nowPerf - lastPerf) / 1000));
      lastPerf = nowPerf;
      const now = Date.now();
      const t = nowPerf * 0.001;

      if (Math.abs(cameraYawRef.current - targetCamYaw) > 0.65 && !isDraggingCam) {
        targetCamYaw = cameraYawRef.current;
      }
      if (keysDown.has("arrowleft") || keysDown.has("a")) targetCamYaw += 2.0 * dt;
      if (keysDown.has("arrowright") || keysDown.has("d")) targetCamYaw -= 2.0 * dt;
      if (keysDown.has("arrowup") || keysDown.has("w")) targetCamPitch = Math.min(1.18, targetCamPitch + 1.3 * dt);
      if (keysDown.has("arrowdown") || keysDown.has("s")) targetCamPitch = Math.max(0.36, targetCamPitch - 1.3 * dt);

      cameraYawRef.current = damp(cameraYawRef.current, targetCamYaw, 14, dt);
      camPitch = damp(camPitch, targetCamPitch, 14, dt);
      camDistance = damp(camDistance, targetCamDistance, 12, dt);

      // Animate flowing Jordan River caustics
      mats.waterTexture.offset.y -= 0.16 * dt;
      waterMesh.position.y = -0.05 + Math.sin(t * 2.0) * 0.024;

      // Gentle breeze sway on trees, palms, fishing spots & banners
      for (const s of swayingMeshes) {
        s.mesh.rotation.z = Math.sin(t * 1.45 + s.phase) * s.amp;
        s.mesh.rotation.x = Math.cos(t * 1.1 + s.phase) * s.amp * 0.6;
      }
      for (let i = 0; i < animatedFlags.length; i++) {
        animatedFlags[i].rotation.y = Math.sin(t * 3.1 + i * 1.7) * 0.14;
      }

      // Animate flames, Pillar of Cloud, floating lecterns & quest icons
      for (const anim of animatedMonuments) {
        if (anim.kind === "flame") {
          anim.mesh.scale.y = 0.84 + Math.sin(t * 11 + anim.mesh.id) * 0.22;
          anim.mesh.rotation.y = t * 2.2;
        } else if (anim.kind === "pillar") {
          anim.mesh.rotation.z = t * 1.1;
          anim.mesh.scale.setScalar(0.95 + Math.sin(t * 2.6 + anim.mesh.id) * 0.08);
        } else if (anim.kind === "float") {
          anim.mesh.rotation.y = t * 1.5;
        }
      }

      // Drift sunlit dust motes & rising Pillar of Cloud sparkles
      const mp = moteGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        let my = mp.getY(i) + (i < 42 ? 1.05 : 0.25) * dt;
        if (my > (i < 42 ? 5.8 : 5.2)) my = 0.45;
        mp.setY(i, my);
        if (i < 42) {
          mp.setX(i, mp.getX(i) + Math.sin(t * 2 + i) * 0.3 * dt);
        }
      }
      mp.needsUpdate = true;

      // Update 3D Walk Ripple
      if (walkRipple.visible) {
        const age = (now - walkRippleStart) / 480;
        if (age >= 1) {
          walkRipple.visible = false;
        } else {
          const ease = 1 - Math.pow(1 - age, 2);
          walkRipple.scale.setScalar(0.42 + ease * 1.4);
          walkRippleMat.opacity = (1 - age) * 0.9;
        }
      }

      // Update 3D Albion Hover Ground Ring
      const ht = hoverTargetRef.current;
      if (ht && ht.kind !== "terrain") {
        let rx = ht.x;
        let rz = ht.z;
        const rSize = ht.ringRadius ?? 1.1;
        if (ht.kind === "monster" && ht.id) {
          const me = monsterEntities.get(ht.id);
          if (me) {
            rx = me.currX;
            rz = me.currZ;
          }
        } else if (ht.kind === "player" && ht.id) {
          const pe = playerEntities.get(ht.id);
          if (pe) {
            rx = pe.currX;
            rz = pe.currZ;
          }
        }
        if (rx !== undefined && rz !== undefined) {
          hoverRing.visible = true;
          hoverRing.position.set(rx, getTerrainHeight(rx, rz) + 0.08, rz);
          const pulse = 1 + Math.sin(t * 6) * 0.06;
          hoverRing.scale.setScalar(rSize * pulse);
          hoverRingMat.color.set(ht.color);
        }
      } else {
        hoverRing.visible = false;
      }

      // Sync Resource depletion visuals
      for (const rState of resourcesRef.current) {
        const entry = resourceMeshes.get(rState.id);
        if (!entry) continue;
        const depleted = rState.depletedUntil > now;
        entry.activePart.visible = !depleted;
        entry.depletedPart.visible = depleted;
      }

      // Sync Clue Dig Beacon
      const dig = digTargetRef.current;
      if (dig) {
        digBeacon.visible = true;
        digBeacon.position.set(dig.x, getTerrainHeight(dig.x, dig.z), dig.z);
        beam.rotation.y = t * 1.8;
      } else {
        digBeacon.visible = false;
      }

      // === SYNC & ANIMATE PLAYERS (Rigged KayKit Pilgrim GLB + AnimationMixer!) ===
      const livePlayerIds = new Set<string>();
      hasLocalPlayer = false;
      const pilgrimTmpl = glbLib.get("pilgrim");

      for (const pl of playersRef.current) {
        livePlayerIds.add(pl.id);
        const eqKey = `${pl.robeColor}|${pl.equipment.weapon || ""}|${pl.equipment.shield || ""}|${pl.equipment.head || ""}|${pl.equipment.body || ""}`;
        let entry = playerEntities.get(pl.id);
        const canUseGlb = Boolean(pilgrimTmpl);
        const needsRebuild = !entry || entry.eqKey !== eqKey || (canUseGlb && !entry.usingGlb);

        if (needsRebuild) {
          if (entry?.fallbackRig) pickableRoot.remove(entry.fallbackRig.root);
          if (entry?.glbActor) {
            pickableRoot.remove(entry.glbActor.root);
            entry.glbActor.dispose();
          }

          const bodyColor =
            pl.equipment.body === "linen_ephod"
              ? "#f2ead7"
              : pl.equipment.body === "goliath_greaves"
                ? "#c98b3e"
                : pl.robeColor;

          const interact: WorldInteractTarget = {
            kind: "player",
            id: pl.id,
            name: `${pl.username} (lvl-${pl.combatLevel})`,
            actionVerb: "Examine",
            examine: `Fellow pilgrim in the Lands of Shiloh.`,
            color: "#e2e8f0",
            ringRadius: 0.9,
          };

          const prevAnim = entry?.anim ?? createAnimState(pl.facing);

          if (pilgrimTmpl) {
            const actor = new AnimatedGlbActor(
              pilgrimTmpl,
              mats,
              {
                kind: "humanoid",
                modelKey: "pilgrim",
                targetHeight: 2.02,
                tintHex: bodyColor,
                tintStrength: 0.42,
                weaponId: pl.equipment.weapon,
                shieldId: pl.equipment.shield,
                headId: pl.equipment.head,
                bodyId: pl.equipment.body,
                showPrayerSigil: true,
              },
              pl.facing
            );
            actor.root.traverse((c) => {
              c.userData.interact = interact;
            });
            pickableRoot.add(actor.root);
            entry = {
              glbActor: actor,
              anim: prevAnim,
              eqKey,
              usingGlb: true,
              currX: entry?.currX ?? pl.x,
              currZ: entry?.currZ ?? pl.z,
              prevHp: pl.hp,
            };
          } else {
            const rig = buildAlbionHumanoid(mats, {
              robeColor: bodyColor,
              trimColor: pl.equipment.body === "linen_ephod" ? "#3f78b8" : "#e5bc54",
              weaponId: pl.equipment.weapon,
              shieldId: pl.equipment.shield,
              headId: pl.equipment.head,
              bodyId: pl.equipment.body,
            });
            rig.root.traverse((c) => {
              c.userData.interact = interact;
            });
            pickableRoot.add(rig.root);
            entry = {
              fallbackRig: rig,
              anim: prevAnim,
              eqKey,
              usingGlb: false,
              currX: entry?.currX ?? pl.x,
              currZ: entry?.currZ ?? pl.z,
              prevHp: pl.hp,
            };
          }
          playerEntities.set(pl.id, entry);
        }

        const pEntry = entry!;
        if (pl.hp < pEntry.prevHp) {
          pEntry.anim.hitRecoil = 1.0;
          pEntry.glbActor?.triggerHit();
        }
        pEntry.prevHp = pl.hp;

        const prevX = pEntry.currX;
        const prevZ = pEntry.currZ;
        if (Math.hypot(pl.x - prevX, pl.z - prevZ) > 6) {
          pEntry.currX = pl.x;
          pEntry.currZ = pl.z;
        } else {
          pEntry.currX = damp(pEntry.currX, pl.x, 14, dt);
          pEntry.currZ = damp(pEntry.currZ, pl.z, 14, dt);
        }

        const visualSpeed = Math.hypot(pEntry.currX - prevX, pEntry.currZ - prevZ) / dt;
        const y = getTerrainHeight(pEntry.currX, pEntry.currZ);
        tempPos.set(pEntry.currX, y, pEntry.currZ);

        const moveDx = pEntry.currX - prevX;
        const moveDz = pEntry.currZ - prevZ;
        const desiredYaw =
          visualSpeed > 0.35 && pl.action === "walking"
            ? Math.atan2(moveDx, moveDz)
            : pl.facing;

        if (pEntry.glbActor) {
          pEntry.glbActor.root.position.copy(tempPos);
          pEntry.glbActor.updateHumanoid(
            {
              action: pl.action,
              visualSpeed,
              targetYaw: desiredYaw,
              worldPos: tempPos,
              isPraying: pl.activePrayerInks.length > 0 && pl.action === "idle",
            },
            dt,
            vfx
          );
        } else if (pEntry.fallbackRig) {
          pEntry.fallbackRig.root.position.copy(tempPos);
          updateHumanoidRig(
            pEntry.fallbackRig,
            pEntry.anim,
            {
              action: pl.action,
              visualSpeed,
              targetYaw: desiredYaw,
              worldPos: tempPos,
            },
            dt,
            t,
            vfx
          );
        }

        // Active Living Prayer Sigil overhead
        const sigil = pEntry.glbActor?.prayerSigil ?? pEntry.fallbackRig?.prayerSigil;
        if (sigil) {
          if (pl.activePrayerInks.length > 0) {
            sigil.visible = true;
            const hex = INK_SCHOOLS[pl.activePrayerInks[0]].uiColor;
            const gem = sigil.getObjectByName("prayerGem") as THREE.Mesh | undefined;
            const pring = sigil.getObjectByName("prayerRing") as THREE.Mesh | undefined;
            if (gem) (gem.material as THREE.MeshBasicMaterial).color.set(hex);
            if (pring) (pring.material as THREE.MeshBasicMaterial).color.set(hex);
            sigil.rotation.y = t * 2.2;
            sigil.position.y = 2.48 + Math.sin(t * 3.8) * 0.08;
          } else {
            sigil.visible = false;
          }
        }

        if (pl.id === myIdRef.current) {
          hasLocalPlayer = true;
          myPlayerWorldPos.set(pEntry.currX, y, pEntry.currZ);
          camLookAt.x = damp(camLookAt.x, pEntry.currX, 8.5, dt);
          camLookAt.z = damp(camLookAt.z, pEntry.currZ, 8.5, dt);
          camLookAt.y = damp(camLookAt.y, y + 0.95, 8.5, dt);
        }
      }

      for (const [id, entry] of playerEntities.entries()) {
        if (!livePlayerIds.has(id)) {
          if (entry.fallbackRig) pickableRoot.remove(entry.fallbackRig.root);
          if (entry.glbActor) {
            pickableRoot.remove(entry.glbActor.root);
            entry.glbActor.dispose();
          }
          playerEntities.delete(id);
        }
      }

      // === ANIMATE LIVING NPCs (Smooth Turn-to-Greet & Real Skeletal Idle!) ===
      for (const npc of npcEntries) {
        const distToPlayer = hasLocalPlayer ? npc.pos.distanceTo(myPlayerWorldPos) : 99;
        const greetYaw =
          distToPlayer < 6.5
            ? Math.atan2(myPlayerWorldPos.x - npc.pos.x, myPlayerWorldPos.z - npc.pos.z)
            : npc.baseFacing;

        if (npc.glbActor) {
          npc.glbActor.updateHumanoid(
            {
              action: "idle",
              visualSpeed: 0,
              targetYaw: greetYaw,
              worldPos: npc.pos,
            },
            dt
          );
        } else if (npc.fallbackRig) {
          updateHumanoidRig(
            npc.fallbackRig,
            npc.fallbackAnim,
            {
              action: "idle",
              visualSpeed: 0,
              targetYaw: npc.baseFacing,
              lookAtWorldPos: distToPlayer < 8.5 ? myPlayerWorldPos : null,
              worldPos: npc.pos,
            },
            dt,
            t
          );
        }
      }

      // === ANIMATE GRAZING SHEEP IN JACOB'S PASTURE ===
      for (const sh of ambientAnimals) {
        sh.actor.updateAnimal(
          {
            visualSpeed: 0,
            targetYaw: sh.yaw,
            inCombat: false,
            worldPos: sh.pos,
            grazing: true,
          },
          dt,
          t
        );
      }

      // === SYNC & ANIMATE MONSTERS (Rigged CC0 Jackals, Lions, Scouts & Towering Goliath!) ===
      for (const m of monstersRef.current) {
        let entry = monsterEntities.get(m.id);
        const targetGlbKey =
          m.species === "goliath"
            ? "champion"
            : m.species === "philistine_scout"
              ? "warrior"
              : m.species === "lion"
                ? "lion"
                : "jackal";
        const mTmpl = glbLib.get(targetGlbKey);
        const canUseGlb = Boolean(mTmpl);

        if (!entry || (canUseGlb && !entry.usingGlb)) {
          if (entry?.fallbackRig) pickableRoot.remove(entry.fallbackRig.root);
          if (entry?.glbActor) {
            pickableRoot.remove(entry.glbActor.root);
            entry.glbActor.dispose();
          }

          const def = WORLD_MONSTERS.find((d) => d.id === m.id);
          const interact: WorldInteractTarget = {
            kind: "monster",
            id: m.id,
            name: `${m.name} (lvl-${m.level})`,
            actionVerb: "Attack",
            examine: def?.examine ?? m.name,
            color: m.species === "goliath" ? "#f87171" : "#fb923c",
            ringRadius: m.species === "goliath" ? 1.85 : 1.05,
          };

          if (mTmpl) {
            let actor: AnimatedGlbActor;
            if (m.species === "goliath" || m.species === "philistine_scout") {
              const isGoliath = m.species === "goliath";
              actor = new AnimatedGlbActor(
                mTmpl,
                mats,
                {
                  kind: "humanoid",
                  modelKey: isGoliath ? "champion" : "warrior",
                  targetHeight: isGoliath ? 2.08 * m.scale : 2.05 * m.scale,
                  tintHex: isGoliath ? "#9e221b" : "#a8442a",
                  tintStrength: 0.45,
                  npcPreset: isGoliath ? "goliath" : "scout",
                },
                m.facing
              );
            } else {
              const isLion = m.species === "lion";
              actor = new AnimatedGlbActor(
                mTmpl,
                mats,
                {
                  kind: "animal",
                  animalKey: isLion ? "lion" : "jackal",
                  targetHeight: (isLion ? 1.38 : 1.08) * m.scale,
                  coatHex: isLion ? "#d69436" : "#c79a61",
                  lightCoatHex: isLion ? "#f2d89b" : "#ebd8b5",
                  shadowRadius: (isLion ? 1.08 : 0.78) * m.scale,
                },
                m.facing
              );
            }
            actor.root.traverse((c) => {
              c.userData.interact = interact;
            });
            pickableRoot.add(actor.root);
            entry = {
              glbActor: actor,
              anim: entry?.anim ?? createAnimState(m.facing, m.x * 2.1 + m.z),
              usingGlb: true,
              currX: entry?.currX ?? m.x,
              currZ: entry?.currZ ?? m.z,
              prevHp: m.hp,
            };
          } else {
            const rig = buildAlbionMonster(m.species, m.scale, mats);
            rig.root.traverse((c) => {
              c.userData.interact = interact;
            });
            pickableRoot.add(rig.root);
            entry = {
              fallbackRig: rig,
              anim: createAnimState(m.facing, m.x * 2.1 + m.z),
              usingGlb: false,
              currX: m.x,
              currZ: m.z,
              prevHp: m.hp,
            };
          }
          monsterEntities.set(m.id, entry);
        }

        const mEntry = entry!;
        const alive = m.deadUntil <= now;
        const rootObj = mEntry.glbActor?.root ?? mEntry.fallbackRig?.root;
        if (rootObj) rootObj.visible = alive;

        if (alive) {
          if (m.hp < mEntry.prevHp) {
            mEntry.anim.hitRecoil = 1.0;
            mEntry.glbActor?.triggerHit();
          }
          mEntry.prevHp = m.hp;

          const prevX = mEntry.currX;
          const prevZ = mEntry.currZ;
          if (Math.hypot(m.x - prevX, m.z - prevZ) > 6) {
            mEntry.currX = m.x;
            mEntry.currZ = m.z;
          } else {
            mEntry.currX = damp(mEntry.currX, m.x, 12, dt);
            mEntry.currZ = damp(mEntry.currZ, m.z, 12, dt);
          }

          const visualSpeed = Math.hypot(mEntry.currX - prevX, mEntry.currZ - prevZ) / dt;
          const my = getTerrainHeight(mEntry.currX, mEntry.currZ);
          tempPos.set(mEntry.currX, my, mEntry.currZ);

          if (mEntry.glbActor) {
            mEntry.glbActor.root.position.copy(tempPos);
            if (mEntry.glbActor.isAnimal) {
              mEntry.glbActor.updateAnimal(
                {
                  visualSpeed,
                  targetYaw: m.facing,
                  inCombat: m.inCombat,
                  worldPos: tempPos,
                  scale: m.scale,
                },
                dt,
                t,
                vfx
              );
            } else {
              mEntry.glbActor.updateHumanoid(
                {
                  action: visualSpeed > 0.35 ? "walking" : m.inCombat ? "combat" : "idle",
                  visualSpeed,
                  targetYaw: m.facing,
                  worldPos: tempPos,
                  scale: m.scale,
                },
                dt,
                vfx
              );
            }
          } else if (mEntry.fallbackRig) {
            mEntry.fallbackRig.root.position.copy(tempPos);
            if (mEntry.fallbackRig.kind === "humanoid") {
              updateHumanoidRig(
                mEntry.fallbackRig,
                mEntry.anim,
                {
                  action: visualSpeed > 0.35 ? "walking" : m.inCombat ? "combat" : "idle",
                  visualSpeed,
                  targetYaw: m.facing,
                  worldPos: tempPos,
                  scale: m.scale,
                },
                dt,
                t,
                vfx
              );
            } else {
              updateQuadrupedRig(
                mEntry.fallbackRig,
                mEntry.anim,
                {
                  visualSpeed,
                  targetYaw: m.facing,
                  inCombat: m.inCombat,
                  worldPos: tempPos,
                  scale: m.scale,
                },
                dt,
                t,
                vfx
              );
            }
          }
        }
      }

      // Sync Ground Items
      const liveGroundIds = new Set<string>();
      for (const gi of groundItemsRef.current) {
        liveGroundIds.add(gi.id);
        if (!groundItemMeshes.has(gi.id)) {
          const def = ITEMS[gi.itemId];
          const group = new THREE.Group();
          const pouch = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.26, 1),
            new THREE.MeshStandardMaterial({
              color: def?.color || "#e6c35c",
              emissive: def?.accentColor || "#b88a28",
              emissiveIntensity: 0.55,
              roughness: 0.32,
              metalness: 0.35,
            })
          );
          pouch.position.y = 0.36;
          pouch.castShadow = true;
          const ring = new THREE.Mesh(
            new THREE.PlaneGeometry(0.95, 0.95),
            new THREE.MeshBasicMaterial({
              map: mats.glowRingTex,
              color: "#d8b4fe",
              transparent: true,
              opacity: 0.78,
              depthWrite: false,
            })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.08;
          group.add(pouch, ring);
          group.position.set(gi.x, getTerrainHeight(gi.x, gi.z), gi.z);

          const interact: WorldInteractTarget = {
            kind: "ground_item",
            id: gi.id,
            name: `${gi.quantity > 1 ? `${gi.quantity}x ` : ""}${def?.name ?? gi.itemId}`,
            actionVerb: "Take",
            examine: def?.examine ?? "An item resting on the earth.",
            color: "#d8b4fe",
            x: gi.x,
            z: gi.z,
            ringRadius: 0.75,
          };
          group.traverse((c) => {
            c.userData.interact = interact;
          });
          pickableRoot.add(group);
          groundItemMeshes.set(gi.id, group);
        } else {
          const grp = groundItemMeshes.get(gi.id)!;
          grp.children[0].rotation.y = t * 2.2;
          grp.children[0].position.y = 0.36 + Math.sin(t * 4) * 0.06;
        }
      }
      for (const [id, grp] of groundItemMeshes.entries()) {
        if (!liveGroundIds.has(id)) {
          pickableRoot.remove(grp);
          groundItemMeshes.delete(id);
        }
      }

      // Update Sky Dome, Sun Shadow Frustum, Camera & 3D VFX
      sky.update(t, camLookAt.x, camLookAt.z);

      sun.position.set(camLookAt.x + 18, 34, camLookAt.z + 14);
      sun.target.position.copy(camLookAt);

      const yaw = cameraYawRef.current;
      camera.position.set(
        camLookAt.x + Math.sin(yaw) * Math.cos(camPitch) * camDistance,
        camLookAt.y + Math.sin(camPitch) * camDistance,
        camLookAt.z + Math.cos(yaw) * Math.cos(camPitch) * camDistance
      );
      camera.lookAt(camLookAt);

      vfx.update(dt, camera);
      renderer.render(scene, camera);

      // Update 2D projected overlays at 30Hz
      if (frameCount % 2 === 0) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const nextLabels: OverlayLabel[] = [];

        const project = (wx: number, wy: number, wz: number) => {
          tempProj.set(wx, wy, wz).project(camera);
          if (tempProj.z > 1) return null;
          return {
            x: (tempProj.x * 0.5 + 0.5) * w,
            y: (-tempProj.y * 0.5 + 0.5) * h,
          };
        };

        for (const pl of playersRef.current) {
          const entry = playerEntities.get(pl.id);
          if (!entry) continue;
          const pt = project(entry.currX, getTerrainHeight(entry.currX, entry.currZ) + 2.75, entry.currZ);
          if (!pt || pt.x < -60 || pt.x > w + 60 || pt.y < -40 || pt.y > h + 40) continue;
          const activeBubble = bubblesRef.current.find((b) => b.playerId === pl.id && b.expiresAt > now);
          nextLabels.push({
            key: `pl_${pl.id}`,
            x: pt.x,
            y: pt.y,
            text: pl.username,
            color: pl.id === myIdRef.current ? "#fef08a" : "#7dd3fc",
            hpRatio: pl.hp < pl.maxHp ? pl.hp / Math.max(1, pl.maxHp) : undefined,
            bubble: activeBubble
              ? { text: activeBubble.text, color: activeBubble.color, effect: activeBubble.effect }
              : undefined,
          });
        }

        for (const npc of WORLD_NPCS) {
          if (Math.hypot(npc.x - camLookAt.x, npc.z - camLookAt.z) > 24) continue;
          const pt = project(npc.x, getTerrainHeight(npc.x, npc.z) + 2.75, npc.z);
          if (!pt) continue;
          nextLabels.push({
            key: `npc_${npc.id}`,
            x: pt.x,
            y: pt.y,
            text: npc.name,
            subtext: npc.title,
            color: "#fde047",
          });
        }

        for (const m of monstersRef.current) {
          if (m.deadUntil > now) continue;
          if (!m.inCombat && m.species !== "goliath") continue;
          const entry = monsterEntities.get(m.id);
          if (!entry) continue;
          const pt = project(
            entry.currX,
            getTerrainHeight(entry.currX, entry.currZ) + 2.0 * m.scale + 0.65,
            entry.currZ
          );
          if (!pt) continue;
          nextLabels.push({
            key: `mob_${m.id}`,
            x: pt.x,
            y: pt.y,
            text: `${m.name} (lvl-${m.level})`,
            color: m.species === "goliath" ? "#fca5a5" : "#fdba74",
            hpRatio: m.hp / Math.max(1, m.maxHp),
          });
        }

        setLabels(nextLabels);

        const nextSplats: ProjectedSplat[] = [];
        for (const sp of hitsplatsRef.current) {
          const age = now - sp.createdAt;
          if (age > 1100) continue;
          const progress = age / 1100;
          const pt = project(sp.x, getTerrainHeight(sp.x, sp.z) + 1.65 + progress * 0.9, sp.z);
          if (!pt) continue;
          nextSplats.push({
            id: sp.id,
            x: pt.x,
            y: pt.y,
            amount: sp.amount,
            kind: sp.kind,
            progress,
          });
        }
        setProjectedSplats(nextSplats);
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(animId);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("contextmenu", onContextMenu);
      renderer.domElement.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("resize", onResize);
      for (const p of playerEntities.values()) p.glbActor?.dispose();
      for (const m of monsterEntities.values()) m.glbActor?.dispose();
      for (const n of npcEntries) n.glbActor?.dispose();
      for (const a of ambientAnimals) a.actor.dispose();
      glbLib.dispose();
      vfx.dispose();
      sky.dispose();
      mats.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [cameraYawRef]);

  return (
    <div ref={containerRef} className="relative h-full w-full select-none overflow-hidden bg-[#1c1712]">
      {/* Albion-styled Action Hover Banner */}
      <div className="pointer-events-none absolute left-3 top-3 z-20 rounded border border-[#9e804c]/80 bg-[#1a140e]/88 px-3 py-1.5 text-xs font-bold shadow-lg backdrop-blur-xs">
        {hoverTarget ? (
          <span>
            <span className="text-[#f5edd8]">{hoverTarget.actionVerb} </span>
            <span style={{ color: hoverTarget.color }}>{hoverTarget.name}</span>
            <span className="ml-2 font-normal text-[#b8a98a]">(Right-click for options)</span>
          </span>
        ) : (
          <span className="text-[#e6d9bc]">
            Walk here{" "}
            <span className="ml-2 font-normal text-[#a6987e]">
              · WASD/Arrows or Shift+Drag to orbit · Scroll to zoom
            </span>
          </span>
        )}
      </div>

      {/* Subtle Rigged 3D Model Stream Indicator */}
      {modelProgress && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 rounded border border-[#a8823c]/70 bg-[#17120c]/85 px-2.5 py-1 text-[11px] font-semibold text-[#f5d76e] shadow">
          Loading Rigged 3D Models ({modelProgress.loaded}/{modelProgress.total})…
        </div>
      )}

      {/* Projected 3D Labels, Health Bars & OSRS Overhead Chat */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {labels.map((lbl) => (
          <div
            key={lbl.key}
            className="absolute -translate-x-1/2 -translate-y-full text-center"
            style={{ left: lbl.x, top: lbl.y }}
          >
            {lbl.bubble && (
              <div
                className={`mb-1 max-w-[240px] whitespace-nowrap font-bold drop-shadow-[0_2px_2px_rgba(0,0,0,0.95)] ${
                  lbl.bubble.effect === "wave"
                    ? "animate-bounce"
                    : lbl.bubble.effect === "glow"
                      ? "animate-pulse"
                      : ""
                }`}
                style={{ color: lbl.bubble.color, fontSize: "13px" }}
              >
                {lbl.bubble.text}
              </div>
            )}
            {lbl.hpRatio !== undefined && (
              <div className="mx-auto mb-0.5 h-1.5 w-16 overflow-hidden rounded-xs border border-black/80 bg-[#8c1d18]">
                <div
                  className="h-full bg-[#38d955] transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, lbl.hpRatio * 100))}%` }}
                />
              </div>
            )}
            <div
              className="whitespace-nowrap rounded bg-black/35 px-1.5 py-0.5 text-[11px] font-bold tracking-wide drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.95)]"
              style={{ color: lbl.color }}
            >
              {lbl.text}
            </div>
            {lbl.subtext && (
              <div className="whitespace-nowrap text-[9px] font-medium text-[#f5e5c4] drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.95)]">
                {lbl.subtext}
              </div>
            )}
          </div>
        ))}

        {/* Iconic Hitsplats */}
        {projectedSplats.map((sp) => {
          const bg =
            sp.kind === "damage"
              ? "#b91c1c"
              : sp.kind === "miss"
                ? "#1d4ed8"
                : sp.kind === "heal"
                  ? "#15803d"
                  : "#0284c7";
          return (
            <div
              key={sp.id}
              className="absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-black/80 text-xs font-extrabold text-white shadow-lg"
              style={{
                left: sp.x,
                top: sp.y,
                backgroundColor: bg,
                opacity: 1 - sp.progress * 0.7,
              }}
            >
              {sp.kind === "heal" ? `+${sp.amount}` : sp.amount}
            </div>
          );
        })}
      </div>

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          className="absolute z-40 min-w-[205px] rounded-xs border-2 border-[#8c7042] bg-[#241c13]/96 shadow-2xl"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onMouseLeave={() => setContextMenu(null)}
        >
          <div className="border-b border-[#5c4c33] bg-[#17110b] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#e5c787]">
            Choose Option
          </div>
          <div className="py-1">
            {contextMenu.options.map((opt, idx) => (
              <button
                key={idx}
                onClick={opt.onSelect}
                className="flex w-full items-center gap-1.5 px-2.5 py-1 text-left text-xs font-semibold hover:bg-[#423321]"
              >
                <span className="text-[#f5edd8]">{opt.label}</span>
                {opt.targetName && <span style={{ color: opt.color }}>{opt.targetName}</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
