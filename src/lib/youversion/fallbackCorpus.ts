export interface FallbackBibleVersion {
  id: number;
  abbreviation: string;
  title: string;
  languageTag: string;
  copyright: string;
}

export interface FallbackVerse {
  usfm: string;
  book: string;
  bookName: string;
  chapter: number;
  verse: number;
  reference: string;
  text: string;
  kjvText?: string;
}

export const FALLBACK_VERSIONS: FallbackBibleVersion[] = [
  {
    id: 3034,
    abbreviation: "BSB",
    title: "Berean Standard Bible",
    languageTag: "en",
    copyright: "Public Domain — Berean Standard Bible (BSB)",
  },
  {
    id: 206,
    abbreviation: "WEB",
    title: "World English Bible",
    languageTag: "en",
    copyright: "Public Domain — World English Bible (WEB)",
  },
  {
    id: 1,
    abbreviation: "KJV",
    title: "King James Version",
    languageTag: "en",
    copyright: "Public Domain — King James Version (KJV)",
  },
];

export const SANCTUARY_CHAPTERS: Array<{
  book: string;
  bookName: string;
  chapter: number;
  title: string;
  subtitle: string;
}> = [
  { book: "PSA", bookName: "Psalm", chapter: 23, title: "Psalm 23", subtitle: "The Lord Is My Shepherd" },
  { book: "1SA", bookName: "1 Samuel", chapter: 17, title: "1 Samuel 17", subtitle: "David & the Valley of Elah" },
  { book: "EXO", bookName: "Exodus", chapter: 16, title: "Exodus 16", subtitle: "Manna from Heaven" },
  { book: "EXO", bookName: "Exodus", chapter: 31, title: "Exodus 31", subtitle: "Bezalel the Master Artisan" },
  { book: "GEN", bookName: "Genesis", chapter: 25, title: "Genesis 25", subtitle: "Jacob & Esau's Red Stew" },
  { book: "2KI", bookName: "2 Kings", chapter: 6, title: "2 Kings 6", subtitle: "Elisha & the Floating Axehead" },
  { book: "JOS", bookName: "Joshua", chapter: 1, title: "Joshua 1", subtitle: "Be Strong and Courageous" },
  { book: "PRO", bookName: "Proverbs", chapter: 3, title: "Proverbs 3", subtitle: "Trust in the Lord" },
  { book: "ISA", bookName: "Isaiah", chapter: 40, title: "Isaiah 40", subtitle: "Wings Like Eagles" },
  { book: "DEU", bookName: "Deuteronomy", chapter: 6, title: "Deuteronomy 6", subtitle: "The Shema & Living Words" },
];

export const FALLBACK_VERSES: FallbackVerse[] = [
  // Genesis 25 (Esau's Red Stew)
  { usfm: "GEN.25.29", book: "GEN", bookName: "Genesis", chapter: 25, verse: 29, reference: "Genesis 25:29", text: "One day, while Jacob was cooking some stew, Esau came in from the open country, famished.", kjvText: "And Jacob sod pottage: and Esau came from the field, and he was faint:" },
  { usfm: "GEN.25.30", book: "GEN", bookName: "Genesis", chapter: 25, verse: 30, reference: "Genesis 25:30", text: "He said to Jacob, \"Let me eat some of that red stew, for I am famished!\" (That is why he was also called Edom.)", kjvText: "And Esau said to Jacob, Feed me, I pray thee, with that same red pottage; for I am faint: therefore was his name called Edom." },
  { usfm: "GEN.25.31", book: "GEN", bookName: "Genesis", chapter: 25, verse: 31, reference: "Genesis 25:31", text: "\"First sell me your birthright,\" Jacob replied." },
  { usfm: "GEN.25.32", book: "GEN", bookName: "Genesis", chapter: 25, verse: 32, reference: "Genesis 25:32", text: "\"Look,\" said Esau, \"I am about to die, so what good is a birthright to me?\"" },
  { usfm: "GEN.25.33", book: "GEN", bookName: "Genesis", chapter: 25, verse: 33, reference: "Genesis 25:33", text: "\"Swear to me first,\" Jacob said. So Esau swore to Jacob and sold him the birthright." },
  { usfm: "GEN.25.34", book: "GEN", bookName: "Genesis", chapter: 25, verse: 34, reference: "Genesis 25:34", text: "Then Jacob gave Esau some bread and lentil stew; he ate and drank, and then got up and went away. Thus Esau despised his birthright.", kjvText: "Then Jacob gave Esau bread and pottage of lentiles; and he did eat and drink, and rose up, and went his way: thus Esau despised his birthright." },

  // Exodus 16 (Daily Manna)
  { usfm: "EXO.16.4", book: "EXO", bookName: "Exodus", chapter: 16, verse: 4, reference: "Exodus 16:4", text: "Then the LORD said to Moses, \"Behold, I will rain down bread from heaven for you. Each day the people are to go out and gather enough for that day.\"" },
  { usfm: "EXO.16.14", book: "EXO", bookName: "Exodus", chapter: 16, verse: 14, reference: "Exodus 16:14", text: "When the layer of dew had evaporated, there were fine flakes on the desert floor, as fine as frost on the ground." },
  { usfm: "EXO.16.15", book: "EXO", bookName: "Exodus", chapter: 16, verse: 15, reference: "Exodus 16:15", text: "When the Israelites saw it, they asked one another, \"What is it?\" For they did not know what it was. So Moses told them, \"This is the bread that the LORD has given you to eat.\"" },
  { usfm: "EXO.16.31", book: "EXO", bookName: "Exodus", chapter: 16, verse: 31, reference: "Exodus 16:31", text: "Now the house of Israel called the bread manna. It was white like coriander seed and tasted like wafers made with honey.", kjvText: "And the house of Israel called the name thereof Manna: and it was like coriander seed, white; and the taste of it was like wafers made with honey." },

  // Exodus 25 & 27 (Tabernacle & Bronze Altar)
  { usfm: "EXO.25.8", book: "EXO", bookName: "Exodus", chapter: 25, verse: 8, reference: "Exodus 25:8", text: "And they are to make a sanctuary for Me, so that I may dwell among them." },
  { usfm: "EXO.25.10", book: "EXO", bookName: "Exodus", chapter: 25, verse: 10, reference: "Exodus 25:10", text: "They are to make an ark of acacia wood, two and a half cubits long, a cubit and a half wide, and a cubit and a half high." },
  { usfm: "EXO.27.1", book: "EXO", bookName: "Exodus", chapter: 27, verse: 1, reference: "Exodus 27:1", text: "You are to build an altar of acacia wood, five cubits long and five cubits wide; the altar shall be square, and three cubits high." },
  { usfm: "EXO.27.2", book: "EXO", bookName: "Exodus", chapter: 27, verse: 2, reference: "Exodus 27:2", text: "Make horns on its four corners, of one piece with the altar, and overlay it with bronze." },

  // Exodus 31 & 35 (Bezalel's Bronze)
  { usfm: "EXO.31.1", book: "EXO", bookName: "Exodus", chapter: 31, verse: 1, reference: "Exodus 31:1", text: "Then the LORD said to Moses," },
  { usfm: "EXO.31.2", book: "EXO", bookName: "Exodus", chapter: 31, verse: 2, reference: "Exodus 31:2", text: "\"See, I have called by name Bezalel son of Uri, the son of Hur, of the tribe of Judah." },
  { usfm: "EXO.31.3", book: "EXO", bookName: "Exodus", chapter: 31, verse: 3, reference: "Exodus 31:3", text: "And I have filled him with the Spirit of God, with skill, ability, and knowledge in all kinds of craftsmanship,", kjvText: "And I have filled him with the spirit of God, in wisdom, and in understanding, and in knowledge, and in all manner of workmanship," },
  { usfm: "EXO.31.4", book: "EXO", bookName: "Exodus", chapter: 31, verse: 4, reference: "Exodus 31:4", text: "to design artistic works in gold, silver, and bronze," },
  { usfm: "EXO.31.5", book: "EXO", bookName: "Exodus", chapter: 31, verse: 5, reference: "Exodus 31:5", text: "to cut gemstones for settings, and to carve wood, so that he may be a master of every craft.\"" },
  { usfm: "EXO.35.30", book: "EXO", bookName: "Exodus", chapter: 35, verse: 30, reference: "Exodus 35:30", text: "Then Moses said to the Israelites, \"See, the LORD has called by name Bezalel son of Uri, the son of Hur, of the tribe of Judah.\"" },
  { usfm: "EXO.35.31", book: "EXO", bookName: "Exodus", chapter: 35, verse: 31, reference: "Exodus 35:31", text: "And He has filled him with the Spirit of God, with skill, ability, and knowledge in all kinds of craftsmanship," },
  { usfm: "EXO.35.35", book: "EXO", bookName: "Exodus", chapter: 35, verse: 35, reference: "Exodus 35:35", text: "He has filled them with skill to do all kinds of work as engravers, designers, embroiderers, and weavers." },

  // Deuteronomy 6 (Shema)
  { usfm: "DEU.6.4", book: "DEU", bookName: "Deuteronomy", chapter: 6, verse: 4, reference: "Deuteronomy 6:4", text: "Hear, O Israel: The LORD our God, the LORD is One." },
  { usfm: "DEU.6.5", book: "DEU", bookName: "Deuteronomy", chapter: 6, verse: 5, reference: "Deuteronomy 6:5", text: "And you shall love the LORD your God with all your heart and with all your soul and with all your strength." },
  { usfm: "DEU.6.6", book: "DEU", bookName: "Deuteronomy", chapter: 6, verse: 6, reference: "Deuteronomy 6:6", text: "These words I am commanding you today are to be upon your hearts." },
  { usfm: "DEU.6.7", book: "DEU", bookName: "Deuteronomy", chapter: 6, verse: 7, reference: "Deuteronomy 6:7", text: "And you shall teach them diligently to your children and speak of them when you sit at home and when you walk along the road, when you lie down and when you get up." },
  { usfm: "DEU.6.8", book: "DEU", bookName: "Deuteronomy", chapter: 6, verse: 8, reference: "Deuteronomy 6:8", text: "Tie them as reminders on your hands and bind them on your foreheads." },
  { usfm: "DEU.6.9", book: "DEU", bookName: "Deuteronomy", chapter: 6, verse: 9, reference: "Deuteronomy 6:9", text: "Write them on the doorposts of your houses and on your gates." },

  // Joshua 1
  { usfm: "JOS.1.8", book: "JOS", bookName: "Joshua", chapter: 1, verse: 8, reference: "Joshua 1:8", text: "This Book of the Law must not depart from your mouth; meditate on it day and night, so that you may be careful to do everything written in it." },
  { usfm: "JOS.1.9", book: "JOS", bookName: "Joshua", chapter: 1, verse: 9, reference: "Joshua 1:9", text: "Have I not commanded you to be strong and courageous? Do not be afraid; do not be discouraged, for the LORD your God is with you wherever you go.", kjvText: "Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest." },

  // 1 Samuel 7 (Ebenezer)
  { usfm: "1SA.7.12", book: "1SA", bookName: "1 Samuel", chapter: 7, verse: 12, reference: "1 Samuel 7:12", text: "Then Samuel took a stone and set it up between Mizpah and Shen. He named it Ebenezer, saying, \"Thus far the LORD has helped us.\"", kjvText: "Then Samuel took a stone, and set it between Mizpah and Shen, and called the name of it Ebenezer, saying, Hitherto hath the LORD helped us." },

  // 1 Samuel 17 (David & Goliath)
  { usfm: "1SA.17.34", book: "1SA", bookName: "1 Samuel", chapter: 17, verse: 34, reference: "1 Samuel 17:34", text: "David replied, \"Your servant has been tending his father's sheep. Whenever a lion or a bear came and carried off a lamb from the flock," },
  { usfm: "1SA.17.37", book: "1SA", bookName: "1 Samuel", chapter: 17, verse: 37, reference: "1 Samuel 17:37", text: "The LORD who delivered me from the paw of the lion and the paw of the bear will deliver me from the hand of this Philistine.\"" },
  { usfm: "1SA.17.40", book: "1SA", bookName: "1 Samuel", chapter: 17, verse: 40, reference: "1 Samuel 17:40", text: "Then he took his staff in his hand, selected five smooth stones from the brook, and put them in the pouch of his shepherd's bag. And with his sling in hand, he approached the Philistine.", kjvText: "And he took his staff in his hand, and chose him five smooth stones out of the brook, and put them in a shepherd's bag which he had, even in a scrip; and his sling was in his hand: and he drew near to the Philistine." },
  { usfm: "1SA.17.45", book: "1SA", bookName: "1 Samuel", chapter: 17, verse: 45, reference: "1 Samuel 17:45", text: "But David said to the Philistine, \"You come against me with sword and spear and javelin, but I come against you in the name of the LORD of Hosts, the God of the armies of Israel, whom you have defied.\"" },
  { usfm: "1SA.17.47", book: "1SA", bookName: "1 Samuel", chapter: 17, verse: 47, reference: "1 Samuel 17:47", text: "And all those assembled here will know that it is not by sword or spear that the LORD saves; for the battle is the LORD's, and He will give all of you into our hands.\"" },
  { usfm: "1SA.17.49", book: "1SA", bookName: "1 Samuel", chapter: 17, verse: 49, reference: "1 Samuel 17:49", text: "Reaching into his bag and taking out a stone, he slung it and struck the Philistine on the forehead. The stone sank into his forehead, and he fell facedown on the ground." },

  // 2 Kings 6 (Elisha's Floating Axehead)
  { usfm: "2KI.6.1", book: "2KI", bookName: "2 Kings", chapter: 6, verse: 1, reference: "2 Kings 6:1", text: "Now the sons of the prophets said to Elisha, \"Please take note that the place where we meet with you is too small for us." },
  { usfm: "2KI.6.2", book: "2KI", bookName: "2 Kings", chapter: 6, verse: 2, reference: "2 Kings 6:2", text: "Please let us go to the Jordan, where each of us can get a log so we can build ourselves a place to live there.\" \"Go,\" said Elisha." },
  { usfm: "2KI.6.4", book: "2KI", bookName: "2 Kings", chapter: 6, verse: 4, reference: "2 Kings 6:4", text: "So he went with them, and they came to the Jordan and began to cut down trees." },
  { usfm: "2KI.6.5", book: "2KI", bookName: "2 Kings", chapter: 6, verse: 5, reference: "2 Kings 6:5", text: "As one of them was cutting down a tree, the iron axehead fell into the water. \"Oh, my master,\" he cried out, \"it was borrowed!\"" },
  { usfm: "2KI.6.6", book: "2KI", bookName: "2 Kings", chapter: 6, verse: 6, reference: "2 Kings 6:6", text: "\"Where did it fall?\" asked the man of God. And when he showed him the place, the man of God cut a stick, threw it there, and made the iron float.", kjvText: "And the man of God said, Where fell it? And he shewed him the place. And he cut down a stick, and cast it in thither; and the iron did swim." },
  { usfm: "2KI.6.7", book: "2KI", bookName: "2 Kings", chapter: 6, verse: 7, reference: "2 Kings 6:7", text: "\"Lift it out,\" he said. So the man reached out his hand and took it." },

  // Psalm 23 (Shepherd's Psalm)
  { usfm: "PSA.23.1", book: "PSA", bookName: "Psalm", chapter: 23, verse: 1, reference: "Psalm 23:1", text: "The LORD is my shepherd; I shall not want.", kjvText: "The LORD is my shepherd; I shall not want." },
  { usfm: "PSA.23.2", book: "PSA", bookName: "Psalm", chapter: 23, verse: 2, reference: "Psalm 23:2", text: "He makes me lie down in green pastures; He leads me beside quiet waters.", kjvText: "He maketh me to lie down in green pastures: he leadeth me beside the still waters." },
  { usfm: "PSA.23.3", book: "PSA", bookName: "Psalm", chapter: 23, verse: 3, reference: "Psalm 23:3", text: "He restores my soul; He guides me in the paths of righteousness for the sake of His name." },
  { usfm: "PSA.23.4", book: "PSA", bookName: "Psalm", chapter: 23, verse: 4, reference: "Psalm 23:4", text: "Even though I walk through the valley of the shadow of death, I will fear no evil, for You are with me; Your rod and Your staff, they comfort me." },
  { usfm: "PSA.23.5", book: "PSA", bookName: "Psalm", chapter: 23, verse: 5, reference: "Psalm 23:5", text: "You prepare a table before me in the presence of my enemies. You anoint my head with oil; my cup overflows." },
  { usfm: "PSA.23.6", book: "PSA", bookName: "Psalm", chapter: 23, verse: 6, reference: "Psalm 23:6", text: "Surely goodness and mercy will follow me all the days of my life, and I will dwell in the house of the LORD forever." },

  // Psalm 119
  { usfm: "PSA.119.105", book: "PSA", bookName: "Psalm", chapter: 119, verse: 105, reference: "Psalm 119:105", text: "Your word is a lamp to my feet and a light to my path.", kjvText: "Thy word is a lamp unto my feet, and a light unto my path." },
  { usfm: "PSA.119.11", book: "PSA", bookName: "Psalm", chapter: 119, verse: 11, reference: "Psalm 119:11", text: "I have hidden Your word in my heart that I might not sin against You." },

  // Proverbs 3
  { usfm: "PRO.3.5", book: "PRO", bookName: "Proverbs", chapter: 3, verse: 5, reference: "Proverbs 3:5", text: "Trust in the LORD with all your heart, and lean not on your own understanding;" },
  { usfm: "PRO.3.6", book: "PRO", bookName: "Proverbs", chapter: 3, verse: 6, reference: "Proverbs 3:6", text: "in all your ways acknowledge Him, and He will make your paths straight." },
  { usfm: "PRO.3.13", book: "PRO", bookName: "Proverbs", chapter: 3, verse: 13, reference: "Proverbs 3:13", text: "Blessed is the man who finds wisdom, the man who acquires understanding," },

  // Isaiah 40
  { usfm: "ISA.40.29", book: "ISA", bookName: "Isaiah", chapter: 40, verse: 29, reference: "Isaiah 40:29", text: "He gives power to the faint and increases the strength of the weak." },
  { usfm: "ISA.40.31", book: "ISA", bookName: "Isaiah", chapter: 40, verse: 31, reference: "Isaiah 40:31", text: "But those who wait upon the LORD will renew their strength; they will mount up with wings like eagles; they will run and not grow weary, they will walk and not faint." },
];

export const FALLBACK_VOTD_ROTATION: string[] = [
  "JOS.1.9",
  "PSA.23.1",
  "ISA.40.31",
  "PRO.3.5",
  "PSA.119.105",
  "EXO.16.31",
  "1SA.7.12",
  "DEU.6.5",
  "1SA.17.47",
];

function getVersionText(v: FallbackVerse, bibleId: number): string {
  if (bibleId === 1 && v.kjvText) return v.kjvText;
  return v.text;
}

export function lookupFallbackPassage(
  usfm: string,
  bibleId = 3034
): {
  usfm: string;
  reference: string;
  content: string;
  verses: Array<{ usfm: string; verse: number; reference: string; text: string }>;
  copyright: string;
  versionAbbr: string;
} {
  const version = FALLBACK_VERSIONS.find((b) => b.id === bibleId) ?? FALLBACK_VERSIONS[0];
  const clean = usfm.trim().toUpperCase();

  // Exact single verse match (e.g., 1SA.17.40)
  const exact = FALLBACK_VERSES.find((v) => v.usfm === clean);
  if (exact) {
    const t = getVersionText(exact, version.id);
    return {
      usfm: exact.usfm,
      reference: exact.reference,
      content: t,
      verses: [{ usfm: exact.usfm, verse: exact.verse, reference: exact.reference, text: t }],
      copyright: version.copyright,
      versionAbbr: version.abbreviation,
    };
  }

  // Range match (e.g., GEN.25.29-34 or GEN.25.29-GEN.25.34)
  const rangeMatch = clean.match(/^([1-3]?[A-Z]{2,3})\.(\d+)\.(\d+)-(?:[1-3]?[A-Z]{2,3}\.\d+\.)?(\d+)$/);
  if (rangeMatch) {
    const [, book, chapStr, startStr, endStr] = rangeMatch;
    const chap = Number(chapStr);
    const startV = Number(startStr);
    const endV = Number(endStr);
    const matched = FALLBACK_VERSES.filter(
      (v) => v.book === book && v.chapter === chap && v.verse >= startV && v.verse <= endV
    );
    if (matched.length > 0) {
      return {
        usfm: clean,
        reference: `${matched[0].bookName} ${chap}:${matched[0].verse}–${matched[matched.length - 1].verse}`,
        content: matched.map((v) => `[${v.verse}] ${getVersionText(v, version.id)}`).join(" "),
        verses: matched.map((v) => ({
          usfm: v.usfm,
          verse: v.verse,
          reference: v.reference,
          text: getVersionText(v, version.id),
        })),
        copyright: version.copyright,
        versionAbbr: version.abbreviation,
      };
    }
  }

  // Chapter match (e.g., PSA.23)
  const chapMatch = clean.match(/^([1-3]?[A-Z]{2,3})\.(\d+)$/);
  if (chapMatch) {
    const [, book, chapStr] = chapMatch;
    const chap = Number(chapStr);
    const matched = FALLBACK_VERSES.filter((v) => v.book === book && v.chapter === chap);
    if (matched.length > 0) {
      return {
        usfm: clean,
        reference: `${matched[0].bookName} ${chap}`,
        content: matched.map((v) => `[${v.verse}] ${getVersionText(v, version.id)}`).join(" "),
        verses: matched.map((v) => ({
          usfm: v.usfm,
          verse: v.verse,
          reference: v.reference,
          text: getVersionText(v, version.id),
        })),
        copyright: version.copyright,
        versionAbbr: version.abbreviation,
      };
    }
  }

  // Graceful fallback
  const fallback = FALLBACK_VERSES.find((v) => v.usfm === "PSA.23.1")!;
  return {
    usfm: clean,
    reference: clean,
    content: `${getVersionText(fallback, version.id)} (Connect a YouVersion App Key in .env.local to load any of 1,500+ full Bible translations for ${clean}.)`,
    verses: [
      {
        usfm: fallback.usfm,
        verse: fallback.verse,
        reference: fallback.reference,
        text: getVersionText(fallback, version.id),
      },
    ],
    copyright: version.copyright,
    versionAbbr: version.abbreviation,
  };
}

export function searchFallbackCorpus(
  query: string,
  bibleId = 3034
): Array<{ usfm: string; reference: string; text: string; score: number }> {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s:]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return [];

  const scored = FALLBACK_VERSES.map((v) => {
    const hay = `${v.usfm} ${v.reference} ${v.text} ${v.kjvText ?? ""}`.toLowerCase();
    let score = 0;
    if (hay.includes(query.toLowerCase().trim())) {
      score += 12;
    }
    for (const tok of tokens) {
      if (hay.includes(tok)) score += 3;
      if (v.reference.toLowerCase().includes(tok)) score += 4;
    }
    return {
      usfm: v.usfm,
      reference: v.reference,
      text: getVersionText(v, bibleId),
      score,
    };
  })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  return scored;
}
