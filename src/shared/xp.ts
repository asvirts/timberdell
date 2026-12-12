import type { SkillName } from "./types";

// Authentic RuneScape-inspired exponential curve, tuned so early levels (1-15)
// feel rewarding within a single session while preserving the classic climb to 99.
const XP_TABLE: number[] = [0];

let points = 0;
for (let level = 1; level < 99; level++) {
  points += Math.floor(level + 95 * Math.pow(2, level / 7));
  XP_TABLE.push(Math.floor(points / 4));
}

export function xpForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(99, Math.floor(level)));
  return XP_TABLE[clamped - 1] ?? 0;
}

export function levelForXp(xp: number): number {
  const safeXp = Math.max(0, Math.floor(xp));
  for (let lvl = 99; lvl >= 1; lvl--) {
    if (safeXp >= XP_TABLE[lvl - 1]) {
      return lvl;
    }
  }
  return 1;
}

export function xpProgress(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  percent: number;
} {
  const level = levelForXp(xp);
  if (level >= 99) {
    return {
      level: 99,
      currentLevelXp: xpForLevel(99),
      nextLevelXp: xpForLevel(99),
      percent: 100,
    };
  }
  const currentLevelXp = xpForLevel(level);
  const nextLevelXp = xpForLevel(level + 1);
  const span = Math.max(1, nextLevelXp - currentLevelXp);
  const percent = Math.min(100, Math.max(0, ((xp - currentLevelXp) / span) * 100));
  return { level, currentLevelXp, nextLevelXp, percent };
}

export const SKILL_META: Record<
  SkillName,
  { label: string; shortLabel: string; description: string; color: string }
> = {
  combat: {
    label: "Valor",
    shortLabel: "VAL",
    description: "Melee & Shepherd's Sling prowess against beasts and Philistines.",
    color: "#d94f3d",
  },
  woodcutting: {
    label: "Woodcutting",
    shortLabel: "WC",
    description: "Fell Acacia and Lebanon Cedar trees for hearth fires and Tabernacle craft.",
    color: "#6ba347",
  },
  mining: {
    label: "Mining",
    shortLabel: "MIN",
    description: "Extract Copper, Iron, and Ophir Gold from the Timna cliffs.",
    color: "#8b9aa6",
  },
  fishing: {
    label: "Fishing",
    shortLabel: "FSH",
    description: "Catch Tilapia and River Trout along the shimmering Jordan banks.",
    color: "#3f9cc4",
  },
  craftsmanship: {
    label: "Craftsmanship",
    shortLabel: "CRF",
    description: "Cook hearty Old Testament fare and smith bronze & iron in Bezalel's guild.",
    color: "#d48a34",
  },
  prayer: {
    label: "Scripture & Prayer",
    shortLabel: "PRY",
    description: "Grown by reading Scripture, inscribing YouVersion Highlights, solving Clue Scrolls, and claiming Daily Manna.",
    color: "#e2c044",
  },
};

export const ALL_SKILLS: SkillName[] = [
  "combat",
  "woodcutting",
  "mining",
  "fishing",
  "craftsmanship",
  "prayer",
];
