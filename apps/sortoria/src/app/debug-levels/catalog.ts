import type { ContentManifest, LevelDefinition } from "@sortoria/game-contracts";

export type DebugRuler = Readonly<{
  id: "cleopatra" | "caesar" | "napoleon" | "catherine" | "peter" | "elizabeth";
  name: string;
  subtitle: string;
  explanation: string;
}>;

// Debug-only historical summaries. See README.md for scope and reference links.
export const DEBUG_RULERS: readonly DebugRuler[] = [
  {
    id: "cleopatra",
    name: "Клеопатра VII",
    subtitle: "Царица Египта (51–30 годы до н. э.)",
    explanation:
      "Клеопатра VII принадлежала к династии Птолемеев и правила Египтом перед завоеванием страны Римом.",
  },
  {
    id: "caesar",
    name: "Юлий Цезарь",
    subtitle: "Полководец и диктатор Римской республики",
    explanation: "Юлий Цезарь был римским полководцем и диктатором Римской республики.",
  },
  {
    id: "napoleon",
    name: "Наполеон Бонапарт",
    subtitle: "Император французов (1804–1814 и 1815 годы)",
    explanation:
      "Наполеон стал императором французов в 1804 году и правил во Франции в начале XIX века.",
  },
  {
    id: "catherine",
    name: "Екатерина II",
    subtitle: "Императрица России (1762–1796 годы)",
    explanation:
      "Екатерина II стала российской императрицей в 1762 году и правила до своей смерти в 1796 году.",
  },
  {
    id: "peter",
    name: "Пётр I",
    subtitle: "Царь с 1682 года, император с 1721 года",
    explanation: "Пётр I стал русским царём в 1682 году, а в 1721 году принял титул императора.",
  },
  {
    id: "elizabeth",
    name: "Елизавета I",
    subtitle: "Королева Англии и Ирландии (1558–1603 годы)",
    explanation:
      "Елизавета I правила Англией и Ирландией с 1558 по 1603 год и была последней монархиней из династии Тюдоров.",
  },
];

const rulerById = new Map(DEBUG_RULERS.map((ruler) => [ruler.id, ruler]));

const category = (id: string, titleKey: string, order: number) => ({ id, titleKey, order });

function rulerCard(rulerId: DebugRuler["id"], correctCategoryId: string) {
  const ruler = rulerById.get(rulerId);
  if (!ruler) throw new RangeError(`Unknown debug ruler: ${rulerId}`);
  const nameKey = `debug.rulers.${ruler.id}.name`;
  return {
    id: `debug_${ruler.id}`,
    titleKey: nameKey,
    accessibilityKey: nameKey,
    correctCategoryId,
    explanationKey: `debug.rulers.${ruler.id}.explanation`,
    visual: {
      kind: "image" as const,
      assetId: `debug_${ruler.id}`,
      shape: "cutout" as const,
      altKey: `debug.rulers.${ruler.id}.image_alt`,
    },
  };
}

function level(
  id: string,
  order: number,
  titleKey: string,
  subtitleKey: string,
  completionKey: string,
  categories: LevelDefinition["categories"],
  cards: LevelDefinition["cards"],
  difficulty: LevelDefinition["difficulty"],
): LevelDefinition {
  return {
    id,
    packId: "debug_rulers",
    order,
    titleKey,
    subtitleKey,
    difficulty,
    mode: "single_category",
    categories,
    cards,
    completionKey,
  };
}

export const DEBUG_LEVELS: readonly LevelDefinition[] = [
  level(
    "debug_rulers_eras",
    0,
    "debug.levels.eras.title",
    "debug.levels.eras.subtitle",
    "debug.levels.eras.completion",
    [
      category("debug_ancient_world", "debug.categories.ancient_world", 0),
      category("debug_modern_era", "debug.categories.modern_era", 1),
    ],
    [
      rulerCard("cleopatra", "debug_ancient_world"),
      rulerCard("caesar", "debug_ancient_world"),
      rulerCard("napoleon", "debug_modern_era"),
      rulerCard("catherine", "debug_modern_era"),
      rulerCard("peter", "debug_modern_era"),
      rulerCard("elizabeth", "debug_modern_era"),
    ],
    1,
  ),
  level(
    "debug_rulers_regions",
    1,
    "debug.levels.regions.title",
    "debug.levels.regions.subtitle",
    "debug.levels.regions.completion",
    [
      category("debug_russia", "debug.categories.russia", 0),
      category("debug_western_europe", "debug.categories.western_europe", 1),
    ],
    [
      rulerCard("peter", "debug_russia"),
      rulerCard("catherine", "debug_russia"),
      rulerCard("napoleon", "debug_western_europe"),
      rulerCard("elizabeth", "debug_western_europe"),
    ],
    2,
  ),
  level(
    "debug_rulers_people",
    2,
    "debug.levels.people.title",
    "debug.levels.people.subtitle",
    "debug.levels.people.completion",
    [
      category("debug_men", "debug.categories.men", 0),
      category("debug_women", "debug.categories.women", 1),
    ],
    [
      rulerCard("caesar", "debug_men"),
      rulerCard("napoleon", "debug_men"),
      rulerCard("peter", "debug_men"),
      rulerCard("cleopatra", "debug_women"),
      rulerCard("catherine", "debug_women"),
      rulerCard("elizabeth", "debug_women"),
    ],
    2,
  ),
];

export const DEBUG_MANIFEST: ContentManifest = {
  schemaVersion: 1,
  contentVersion: "1.0.0",
  defaultLocale: "ru",
  supportedLocales: ["ru"],
  packs: [
    {
      id: "debug_rulers",
      order: 0,
      titleKey: "debug.pack.title",
      descriptionKey: "debug.pack.description",
      levelIds: DEBUG_LEVELS.map(({ id }) => id),
      accessRule: "free",
    },
  ],
  assets: DEBUG_RULERS.map(({ id }) => ({
    id: `debug_${id}`,
    path: `debug-rulers/${id}.png`,
    mediaType: "image/png",
    width: 1254,
    height: 1254,
  })),
};

export const DEBUG_STRINGS: Readonly<Record<string, string>> = {
  "debug.pack.title": "Знаменитые правители",
  "debug.pack.description": "Три задания с портретами знаменитых правителей.",
  "debug.levels.eras.title": "Из какой эпохи правитель?",
  "debug.levels.eras.subtitle": "Древний мир или Новое время",
  "debug.levels.eras.completion": "Все правители распределены по эпохам.",
  "debug.levels.regions.title": "Где правил этот человек?",
  "debug.levels.regions.subtitle": "Россия или Западная Европа",
  "debug.levels.regions.completion": "Все правители распределены по регионам.",
  "debug.levels.people.title": "Кто перед вами?",
  "debug.levels.people.subtitle": "Мужчины или женщины",
  "debug.levels.people.completion": "Все правители распределены по группам.",
  "debug.categories.ancient_world": "Древний мир",
  "debug.categories.modern_era": "Новое время",
  "debug.categories.russia": "Россия",
  "debug.categories.western_europe": "Западная Европа",
  "debug.categories.men": "Мужчины",
  "debug.categories.women": "Женщины",
  ...Object.fromEntries(
    DEBUG_RULERS.flatMap(({ id, name, subtitle, explanation }) => [
      [`debug.rulers.${id}.name`, name],
      [`debug.rulers.${id}.subtitle`, subtitle],
      [`debug.rulers.${id}.explanation`, explanation],
      [`debug.rulers.${id}.image_alt`, `Портрет: ${name}. ${subtitle}`],
    ]),
  ),
};
