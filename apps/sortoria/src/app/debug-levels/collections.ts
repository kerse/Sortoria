import type { LevelDefinition } from "@sortoria/game-contracts";
import { DEBUG_LEVELS, DEBUG_MANIFEST, DEBUG_STRINGS } from "./catalog.js";
import { TOKEN_LEVELS, TOKEN_MANIFEST, TOKEN_STRINGS } from "./token-catalog.js";

export const ALL_DEBUG_LEVELS = [...DEBUG_LEVELS, ...TOKEN_LEVELS];
export const PLAYTEST_STRINGS = { ...DEBUG_STRINGS, ...TOKEN_STRINGS };
export const PLAYTEST_MANIFEST = {
  ...DEBUG_MANIFEST,
  packs: [...DEBUG_MANIFEST.packs, ...TOKEN_MANIFEST.packs].map((pack, order) => ({
    ...pack,
    order,
  })),
  assets: [...DEBUG_MANIFEST.assets, ...TOKEN_MANIFEST.assets],
};
export const DEBUG_TOPICS = [
  {
    id: "rulers",
    packId: "debug_rulers",
    title: "Знаменитые правители",
    eyebrow: "ИСТОРИЯ",
    description: "Шесть лиц из истории. Три способа навести порядок.",
    preview: ["cleopatra", "napoleon", "elizabeth"],
  },
  {
    id: "tokens",
    packId: "debug_tokens",
    title: "Цвет и форма",
    eyebrow: "МЕЛКИЕ ФИШКИ",
    description: "Много маленьких фишек. Раздели по цвету или найди одинаковые формы.",
    preview: ["debug_token_red", "debug_token_blue", "debug_token_yellow"],
  },
  {
    id: "letters",
    packId: "debug_letters",
    title: "Русские буквы",
    eyebrow: "АЛФАВИТ",
    description: "Буквы на маленьких плитках: гласные, согласные и два особых знака.",
    preview: ["debug_letter_a", "debug_letter_zh", "debug_letter_yo"],
  },
] as const;
export type DebugTopic = (typeof DEBUG_TOPICS)[number];
export function topicForLevel(level: LevelDefinition): DebugTopic {
  return DEBUG_TOPICS.find(({ packId }) => packId === level.packId) ?? DEBUG_TOPICS[0];
}
export function levelsForTopic(topic: DebugTopic): readonly LevelDefinition[] {
  return ALL_DEBUG_LEVELS.filter(({ packId }) => packId === topic.packId);
}
