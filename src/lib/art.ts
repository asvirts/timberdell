export const ART_ASSETS = {
  shilohHero: "/art/shiloh-hero.jpg",
  portraits: {
    pilgrim: "/art/portraits/pilgrim.jpg",
    npc_eli: "/art/portraits/npc_eli.jpg",
    npc_david: "/art/portraits/npc_david.jpg",
    npc_jacob: "/art/portraits/npc_jacob.jpg",
    npc_esau: "/art/portraits/npc_esau.jpg",
    npc_bezalel: "/art/portraits/npc_bezalel.jpg",
    npc_elisha: "/art/portraits/npc_elisha.jpg",
    goliath: "/art/portraits/goliath.jpg",
  } as Record<string, string>,
  textures: {
    sandstone: "/art/textures/sandstone.jpg",
    tapestry: "/art/textures/tapestry.jpg",
    canyon: "/art/textures/canyon.jpg",
    bark: "/art/textures/bark.jpg",
    bronze: "/art/textures/bronze.jpg",
    tunic: "/art/textures/tunic.jpg",
  },
};

export function getNpcPortrait(npcId: string): string {
  return ART_ASSETS.portraits[npcId] ?? ART_ASSETS.portraits.pilgrim;
}
