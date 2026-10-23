import type { ContentManifest, LevelDefinition } from "@sortoria/game-contracts";

export type TokenShape = "circle" | "square" | "triangle";
export type TokenColor = "red" | "blue" | "yellow" | "mint" | "cream";

export type TokenArt = Readonly<{
  shape: TokenShape;
  color: TokenColor;
  glyph?: string;
}>;

const colors: readonly TokenColor[] = ["red", "blue", "yellow"];
const letters = [
  { glyph: "А", slug: "a", kind: "vowel" },
  { glyph: "Б", slug: "b", kind: "consonant" },
  { glyph: "В", slug: "v", kind: "consonant" },
  { glyph: "Г", slug: "g", kind: "consonant" },
  { glyph: "Д", slug: "d", kind: "consonant" },
  { glyph: "Е", slug: "ye", kind: "vowel" },
  { glyph: "Ё", slug: "yo", kind: "vowel" },
  { glyph: "Ж", slug: "zh", kind: "consonant" },
  { glyph: "З", slug: "z", kind: "consonant" },
  { glyph: "И", slug: "i", kind: "vowel" },
  { glyph: "Й", slug: "short_i", kind: "consonant" },
  { glyph: "К", slug: "k", kind: "consonant" },
  { glyph: "Л", slug: "l", kind: "consonant" },
  { glyph: "М", slug: "m", kind: "consonant" },
  { glyph: "Н", slug: "n", kind: "consonant" },
  { glyph: "О", slug: "o", kind: "vowel" },
  { glyph: "П", slug: "p", kind: "consonant" },
  { glyph: "Р", slug: "r", kind: "consonant" },
  { glyph: "С", slug: "s", kind: "consonant" },
  { glyph: "Т", slug: "t", kind: "consonant" },
  { glyph: "У", slug: "u", kind: "vowel" },
  { glyph: "Ф", slug: "f", kind: "consonant" },
  { glyph: "Х", slug: "kh", kind: "consonant" },
  { glyph: "Ц", slug: "ts", kind: "consonant" },
  { glyph: "Ч", slug: "ch", kind: "consonant" },
  { glyph: "Ш", slug: "sh", kind: "consonant" },
  { glyph: "Щ", slug: "shch", kind: "consonant" },
  { glyph: "Ъ", slug: "hard_sign", kind: "sign" },
  { glyph: "Ы", slug: "yery", kind: "vowel" },
  { glyph: "Ь", slug: "soft_sign", kind: "sign" },
  { glyph: "Э", slug: "e", kind: "vowel" },
  { glyph: "Ю", slug: "yu", kind: "vowel" },
  { glyph: "Я", slug: "ya", kind: "vowel" },
] as const;

type Letter = (typeof letters)[number];
type LetterKind = Letter["kind"];

const category = (id: string, titleKey: string, order: number) => ({ id, titleKey, order });
const letterCategory: Record<LetterKind, string> = {
  vowel: "debug_letters_vowels",
  consonant: "debug_letters_consonants",
  sign: "debug_letters_signs",
};

const cardsForColorLevel = (palette: readonly TokenColor[], perColor: number) =>
  palette.flatMap((color) =>
    Array.from({ length: perColor }, (_, index) => {
      const cardId = `debug_${color}_${String(index + 1).padStart(2, "0")}`;
      return {
        id: cardId,
        titleKey: `debug.tokens.cards.${color}_${String(index + 1).padStart(2, "0")}.title`,
        accessibilityKey: `debug.tokens.cards.${color}_${String(index + 1).padStart(2, "0")}.title`,
        explanationKey: `debug.tokens.cards.${color}_${String(index + 1).padStart(2, "0")}.explanation`,
        correctCategoryId: `debug_tokens_${color}`,
        visual: {
          kind: "image" as const,
          assetId: `debug_token_${color}`,
          shape: "cutout" as const,
          altKey: `debug.tokens.cards.${color}_${String(index + 1).padStart(2, "0")}.alt`,
        },
      };
    }),
  );

function tokenLevel(
  id: string,
  order: number,
  titleKey: string,
  subtitleKey: string,
  completionKey: string,
  categories: LevelDefinition["categories"],
  cards: LevelDefinition["cards"],
  packId = "debug_tokens",
  difficulty: LevelDefinition["difficulty"] = 1,
): LevelDefinition {
  return {
    id,
    packId,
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

const colorCategories = colors.map((color, order) =>
  category(`debug_tokens_${color}`, `debug.tokens.categories.${color}`, order),
);

function letterCard(letter: Letter) {
  const tokenId = `debug_letter_${letter.slug}`;
  const prefix = `debug.letters.cards.${letter.slug}`;
  return {
    id: tokenId,
    titleKey: `${prefix}.title`,
    accessibilityKey: `${prefix}.title`,
    explanationKey: `${prefix}.explanation`,
    correctCategoryId: letterCategory[letter.kind],
    visual: {
      kind: "image" as const,
      assetId: tokenId,
      shape: "cutout" as const,
      altKey: `${prefix}.alt`,
    },
  };
}

const lettersSound = letters.filter(({ kind }) => kind !== "sign");
const tokenAssets = [
  ...colors.map((color) => ({
    id: `debug_token_${color}`,
    path: `debug-tokens/${color}.svg`,
    mediaType: "image/svg+xml" as const,
    width: 64,
    height: 64,
  })),
  ...(["circle", "square", "triangle"] as const).map((shape) => ({
    id: `debug_token_cream_${shape}`,
    path: `debug-tokens/cream_${shape}.svg`,
    mediaType: "image/svg+xml" as const,
    width: 64,
    height: 64,
  })),
  ...letters.map(({ slug }) => ({
    id: `debug_letter_${slug}`,
    path: `debug-tokens/letters/${slug}.svg`,
    mediaType: "image/svg+xml" as const,
    width: 64,
    height: 64,
  })),
];

export const TOKEN_ART: Readonly<Record<string, TokenArt>> = {
  ...Object.fromEntries(
    colors.map((color) => [`debug_token_${color}`, { shape: "circle", color }]),
  ),
  ...Object.fromEntries(
    (["circle", "square", "triangle"] as const).map((shape) => [
      `debug_token_cream_${shape}`,
      { shape, color: "cream" },
    ]),
  ),
  ...Object.fromEntries(
    letters.map(({ glyph, slug }) => [
      `debug_letter_${slug}`,
      { shape: "square", color: "cream", glyph },
    ]),
  ),
};

const shapeCards = (["circle", "square", "triangle"] as const).flatMap((shape) =>
  Array.from({ length: 12 }, (_, index) => {
    const suffix = String(index + 1).padStart(2, "0");
    const cardId = `debug_shape_${shape}_${suffix}`;
    const prefix = `debug.tokens.shapes.${shape}_${suffix}`;
    return {
      id: cardId,
      titleKey: `${prefix}.title`,
      accessibilityKey: `${prefix}.title`,
      explanationKey: `${prefix}.explanation`,
      correctCategoryId: `debug_shape_${shape}`,
      visual: {
        kind: "image" as const,
        assetId: `debug_token_cream_${shape}`,
        shape: "cutout" as const,
        altKey: `${prefix}.alt`,
      },
    };
  }),
);

export const TOKEN_LEVELS: readonly LevelDefinition[] = [
  tokenLevel(
    "debug_tokens_colors",
    0,
    "debug.tokens.levels.colors.title",
    "debug.tokens.levels.colors.subtitle",
    "debug.tokens.levels.colors.completion",
    [
      category("debug_tokens_red", "debug.tokens.categories.red", 0),
      category("debug_tokens_blue", "debug.tokens.categories.blue", 1),
    ],
    cardsForColorLevel(["red", "blue"], 18),
    "debug_tokens",
    1,
  ),
  tokenLevel(
    "debug_tokens_three_colors",
    1,
    "debug.tokens.levels.three_colors.title",
    "debug.tokens.levels.three_colors.subtitle",
    "debug.tokens.levels.three_colors.completion",
    colorCategories,
    cardsForColorLevel(colors, 14),
    "debug_tokens",
    2,
  ),
  tokenLevel(
    "debug_letters_sounds",
    0,
    "debug.letters.levels.sounds.title",
    "debug.letters.levels.sounds.subtitle",
    "debug.letters.levels.sounds.completion",
    [
      category(letterCategory.vowel, "debug.letters.categories.vowels", 0),
      category(letterCategory.consonant, "debug.letters.categories.consonants", 1),
    ],
    lettersSound.map((letter) => letterCard(letter)),
    "debug_letters",
    2,
  ),
  tokenLevel(
    "debug_letters_alphabet",
    1,
    "debug.letters.levels.alphabet.title",
    "debug.letters.levels.alphabet.subtitle",
    "debug.letters.levels.alphabet.completion",
    [
      category(letterCategory.vowel, "debug.letters.categories.vowels", 0),
      category(letterCategory.consonant, "debug.letters.categories.consonants", 1),
      category(letterCategory.sign, "debug.letters.categories.signs", 2),
    ],
    letters.map((letter) => letterCard(letter)),
    "debug_letters",
    2,
  ),
  tokenLevel(
    "debug_tokens_shapes",
    2,
    "debug.tokens.levels.shapes.title",
    "debug.tokens.levels.shapes.subtitle",
    "debug.tokens.levels.shapes.completion",
    [
      category("debug_shape_circle", "debug.tokens.categories.circle", 0),
      category("debug_shape_square", "debug.tokens.categories.square", 1),
      category("debug_shape_triangle", "debug.tokens.categories.triangle", 2),
    ],
    shapeCards,
    "debug_tokens",
    2,
  ),
];

export const TOKEN_ASSETS = tokenAssets;

export const TOKEN_MANIFEST: ContentManifest = {
  schemaVersion: 1,
  contentVersion: "1.0.0",
  defaultLocale: "ru",
  supportedLocales: ["ru"],
  packs: [
    {
      id: "debug_tokens",
      order: 0,
      titleKey: "debug.tokens.packs.tokens.title",
      descriptionKey: "debug.tokens.packs.tokens.description",
      levelIds: TOKEN_LEVELS.filter(({ packId }) => packId === "debug_tokens").map(({ id }) => id),
      accessRule: "free",
    },
    {
      id: "debug_letters",
      order: 1,
      titleKey: "debug.letters.packs.letters.title",
      descriptionKey: "debug.letters.packs.letters.description",
      levelIds: TOKEN_LEVELS.filter(({ packId }) => packId === "debug_letters").map(({ id }) => id),
      accessRule: "free",
    },
  ],
  assets: TOKEN_ASSETS,
};

const categoryLabels: Readonly<Record<string, string>> = {
  "debug.tokens.categories.red": "Красные",
  "debug.tokens.categories.blue": "Синие",
  "debug.tokens.categories.yellow": "Жёлтые",
  "debug.tokens.categories.circle": "Круги",
  "debug.tokens.categories.square": "Квадраты",
  "debug.tokens.categories.triangle": "Треугольники",
  "debug.letters.categories.vowels": "Гласные",
  "debug.letters.categories.consonants": "Согласные",
  "debug.letters.categories.signs": "Знаки",
};

const tokenStrings: Record<string, string> = {
  "debug.tokens.packs.tokens.title": "Цвет и форма",
  "debug.tokens.packs.tokens.description":
    "Задания с цветными жетонами и геометрическими фигурами.",
  "debug.letters.packs.letters.title": "Русские буквы",
  "debug.letters.packs.letters.description": "Гласные, согласные и знаки русского алфавита.",
  "debug.tokens.levels.colors.title": "Два цвета",
  "debug.tokens.levels.colors.subtitle": "Красный или синий",
  "debug.tokens.levels.colors.completion": "Все жетоны распределены по цветам.",
  "debug.tokens.levels.three_colors.title": "Три цвета",
  "debug.tokens.levels.three_colors.subtitle": "Красный, синий или жёлтый",
  "debug.tokens.levels.three_colors.completion": "Все жетоны распределены по цветам.",
  "debug.tokens.levels.shapes.title": "Какая это фигура?",
  "debug.tokens.levels.shapes.subtitle": "Круг, квадрат или треугольник",
  "debug.tokens.levels.shapes.completion": "Все фигуры распределены по типам.",
  "debug.letters.levels.sounds.title": "Какая это буква?",
  "debug.letters.levels.sounds.subtitle": "Гласная или согласная",
  "debug.letters.levels.sounds.completion": "Все буквы распределены по группам.",
  "debug.letters.levels.alphabet.title": "Группы букв алфавита",
  "debug.letters.levels.alphabet.subtitle": "Гласные, согласные или знаки",
  "debug.letters.levels.alphabet.completion": "Все буквы распределены по группам.",
  ...categoryLabels,
};

const colorNames = {
  red: { adjective: "красного", title: "Красный" },
  blue: { adjective: "синего", title: "Синий" },
  yellow: { adjective: "жёлтого", title: "Жёлтый" },
  mint: { adjective: "мятного", title: "Мятный" },
  cream: { adjective: "кремового", title: "Кремовый" },
} satisfies Record<TokenColor, { adjective: string; title: string }>;
for (const color of colors) {
  const colorName = colorNames[color];
  for (let index = 1; index <= 18; index += 1) {
    const suffix = String(index).padStart(2, "0");
    const prefix = `debug.tokens.cards.${color}_${suffix}`;
    tokenStrings[`${prefix}.title`] = `${colorName.title} жетон ${index}`;
    tokenStrings[`${prefix}.explanation`] = `Это жетон ${colorName.adjective} цвета.`;
    tokenStrings[`${prefix}.alt`] = `${colorName.title} круглый жетон.`;
  }
}

const shapeLabels = { circle: "круг", square: "квадрат", triangle: "треугольник" } as const;
for (const shape of Object.keys(shapeLabels) as (keyof typeof shapeLabels)[]) {
  for (let index = 1; index <= 12; index += 1) {
    const suffix = String(index).padStart(2, "0");
    const prefix = `debug.tokens.shapes.${shape}_${suffix}`;
    const label = shapeLabels[shape];
    tokenStrings[`${prefix}.title`] =
      `${label[0]?.toLocaleUpperCase("ru-RU")}${label.slice(1)} ${index}`;
    tokenStrings[`${prefix}.explanation`] = `Эта фигура — ${label}.`;
    tokenStrings[`${prefix}.alt`] = `Фигура: ${label}.`;
  }
}

for (const letter of letters) {
  const prefix = `debug.letters.cards.${letter.slug}`;
  const kindLabel =
    letter.kind === "vowel" ? "гласная" : letter.kind === "consonant" ? "согласная" : "знак";
  tokenStrings[`${prefix}.title`] = `Буква ${letter.glyph}`;
  tokenStrings[`${prefix}.explanation`] = `Буква ${letter.glyph} — ${kindLabel} русского алфавита.`;
  tokenStrings[`${prefix}.alt`] = `Буква ${letter.glyph} на светлом жетоне.`;
}

export const TOKEN_STRINGS: Readonly<Record<string, string>> = tokenStrings;
