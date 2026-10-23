# Debug ruler collection

Open `debug.html` or choose **Тестовые уровни** in the main game's footer.
Web builds (including development and preview) and native QA builds include this page;
native release builds exclude it.
The category picker opens **Знаменитые правители**, with three playable sorting levels:

- Ancient world / early modern and modern era: all six portraits.
- Russia / Western Europe: Peter I, Catherine II, Napoleon and Elizabeth I.
- Men / women: all six portraits.

These are debug levels, isolated from the shipped content manifest. Results use
`sortoria.debug.rulers.progress.v1`; physics uses `sortoria.debug.rulers.physics.v1`.
Partial layouts survive navigation within the page; reloading starts a fresh layout.
Each level supports normal drag/throw, alpha hit testing, world-boundary modes, keyboard
movement, answer checking, corrections, replay and the next level. The top **Заново**
action cancels the current interaction and deals a fresh set of loose piles.

## Artwork

Six original 1254 x 1254 transparent PNG busts were generated using built-in `image_gen`.
The exact six prompts are recorded in `artwork.json`; final project assets are in `assets/`.
They share a warm outlined two-dimensional cartoon style and are stylized interpretations,
not historical source portraits. The alpha channel supplies clipping, silhouette shadows and physics.

## Historical content

The summaries intentionally stay brief for a debug collection. References include:

- Elizabeth I, accession and reign: https://www.royal.uk/elizabeth-i
- Napoleon's accession as emperor: https://en.chateauversailles.fr/discover/history/key-dates/napoleon-versailles

## Validation

`test/debug-levels.test.ts` checks schema compatibility and classification. `e2e/debug-levels.spec.ts`
checks topic/level navigation, loaded alpha portraits, correction/completion/replay, isolated progress,
mobile layout, session restoration and saved boundary-mode selection.


Portrait captions are hidden, with accessible names retained for keyboard and assistive use.
Rotation is off by default, including the initial deal, throws, wall impacts, and replay.
The **Вращение** checkbox enables it as an optional experiment and saves the choice with physics settings.

**Выпрямлять** is a separate saved option available when rotation is enabled. If disabled,
a thrown portrait retains its final orientation, including upside-down landings and wall-induced spins.
The stored angle is normalized to an equivalent value in [-180, 180), without visual straightening.
Restart/replay deals fresh piles with small initial tilts when rotation is enabled.


## Small chips and the alphabet

The home screen now has three topics: rulers, colors/shapes, and Russian letters.
`token-catalog.ts` defines five additional tasks with 31-42 pieces:

- 36 red/blue discs, two destinations.
- 42 red/blue/yellow discs, three destinations.
- 31 vowel/consonant letters, two destinations (Ъ and Ь omitted).
- All 33 Russian letters, three destinations (vowels, consonants, signs).
- 36 circles/squares/triangles in a neutral color, three destinations.

`token-art.ts` creates reusable inline SVG assets with exact readable glyphs and transparent
silhouettes. These simple geometric pieces use vector artwork; no raster image model is involved.
Colored pieces share artwork, and each letter uses its own asset. Chips have a 56-58px image box
and a visible touch region about 48px across. Each new deal uses a fresh random seed and creates several loose overlapping piles plus scattered pieces.
Resize scales the existing logical poses without redealing or tidying the tray. Buried pieces are intentionally uncovered by removing those above.

The shared engine/content card limit is now 64 (`MAX_CARDS_PER_LEVEL` in game-contracts).
The renderer derives its column count from the number of categories, supporting three aligned
sorting destinations as well as two. The old 18-card stress fixture remains a separate benchmark.

`e2e/token-levels.spec.ts` covers all five task completions, native touch movement, topic navigation,
320px/393px overlapping piles, stable poses across resize, and unpacking all 42 chips by dragging only exposed pieces.
