export const MAX_CARDS_PER_LEVEL = 64;

export type Identifier = string;
export type Locale = string;
export type LocalizationKey = string;
export type LogicalCoordinate = number;

export type Placement = Readonly<{
  containerId: Identifier;
  x: LogicalCoordinate;
  y: LogicalCoordinate;
  z: number;
}>;

export type FocalPoint = Readonly<{ x: number; y: number }>;

export type Visual = Readonly<{
  kind: "image";
  assetId: Identifier;
  shape: "rectangle" | "circle" | "portrait" | "flag" | "cutout";
  focalPoint?: FocalPoint | undefined;
  altKey: LocalizationKey;
}>;

export type CardDefinition = Readonly<{
  id: Identifier;
  titleKey: LocalizationKey;
  shortTitleKey?: LocalizationKey | undefined;
  correctCategoryId: Identifier;
  explanationKey: LocalizationKey;
  accessibilityKey?: LocalizationKey | undefined;
  visual?: Visual | undefined;
}>;

export type CategoryDefinition = Readonly<{
  id: Identifier;
  titleKey: LocalizationKey;
  order: number;
  visualTheme?: string | undefined;
}>;

export type LevelDefinition = Readonly<{
  id: Identifier;
  packId: Identifier;
  order: number;
  titleKey: LocalizationKey;
  subtitleKey?: LocalizationKey | undefined;
  difficulty: 1 | 2 | 3 | 4 | 5;
  mode: "single_category";
  categories: readonly CategoryDefinition[];
  cards: readonly CardDefinition[];
  completionKey: LocalizationKey;
}>;

export type PackDefinition = Readonly<{
  id: Identifier;
  order: number;
  titleKey: LocalizationKey;
  descriptionKey: LocalizationKey;
  levelIds: readonly Identifier[];
  accessRule: "free";
  artRef?: Identifier | undefined;
}>;

export type AssetDefinition = Readonly<{
  id: Identifier;
  path: string;
  mediaType: "image/png" | "image/webp" | "image/svg+xml";
  width: number;
  height: number;
}>;

export type ContentManifest = Readonly<{
  schemaVersion: 1;
  contentVersion: string;
  defaultLocale: Locale;
  supportedLocales: readonly Locale[];
  packs: readonly PackDefinition[];
  assets: readonly AssetDefinition[];
}>;

/** Marker retained until gameplay implementation starts in CORE-01. */
export type FoundationContract = Readonly<{ version: 1 }>;
