import type { LevelDefinition, LocalizationKey } from "@sortoria/game-contracts";
import type { SessionState } from "@sortoria/game-core";

export type TableCopy = Readonly<{
  incorrectLabel: string;
  trayLabel: string;
  tableLabel: string;
  moveActionLabel?: string;
}>;

export type TableRendererModel = Readonly<{
  level: LevelDefinition;
  session: SessionState;
  copy: TableCopy;
  resolveAsset?(assetId: string): string | undefined;
  localize(key: LocalizationKey): string;
}>;

export interface TableRenderer {
  update(model: TableRendererModel): void;
  dispose(): void;
}
