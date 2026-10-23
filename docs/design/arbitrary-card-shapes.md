# Cards shaped by image transparency

Use `visual.shape: "cutout"` with an image asset in the content manifest.
PNG and WebP alpha, including holes and disconnected islands, define the visible object.
No manual polygon or rectangular background is required.

## Adding artwork

1. Put the image in `packages/game-content/content/assets/` and add its ID, relative `assets/...` path,
   media type, width and height to the manifest. Production web and native builds bundle these assets.
2. Reference that ID in the card's existing `visual` object with `kind: "image"`, `shape: "cutout"`
   and a localized `altKey`. The accessible title and movement action remain available.
3. The renderer's `resolveAsset(assetId)` supplies the image URL. Production gameplay wires this
   from the manifest; fixtures/custom views can supply their own resolver.

```json
"visual": {
  "kind": "image",
  "assetId": "leaf",
  "shape": "cutout",
  "altKey": "cards.leaf.alt"
}
```

## Behavior

- Artwork retains its aspect ratio. The image defines both the object and its shadow.
- A cached alpha mask (longest side at most 192 pixels, alpha threshold 32/255) supplies a native
  SVG clip path. Transparent padding, holes and gaps pass pointer input to the card beneath.
  Keyboard focus and the accessible card action remain on the button.
- In bounce mode, a convex hull of the mask defines contact with the flat world walls.
  The mask supplies the center of mass and moment of inertia, assuming uniform density.
  Holes and concavities remain accurate at mask resolution for hit testing; a convex hull suffices
  for flat wall collisions. Card-to-card collision simulation is outside the current mechanism.
- Surface placement and destination selection still use the card's enclosing image box.
- An asset loads and is analyzed once per renderer. Loading, empty or unreadable artwork retains
  the text card. Cross-origin artwork requires CORS permission for canvas alpha access.
- If loading finishes while a card is held or flying, its visual/physical shape stays frozen
  until the drag finishes. Regrabbing preserves that same shape.

## Preview and validation

Open `/renderer.html?cutout=1&boundary=bounce` in the web development build. The leaf has an
internal hole and a separate small island, with a normal card beneath for click-through checks.
`imageError=1` exercises loading fallback and `imageSlow=1` supports the delayed-load test.

Unit tests cover holes, islands, alpha thresholds, contour extents, mass properties and wall
impulses. Browser tests exercise native hit testing, keyboard focus, clone/shadow preservation,
regrabbing and loading errors/races.
