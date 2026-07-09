# Companion Studio (post-MVP, Beta phase)

No-code visual builder for Companions: drag-and-drop canvas, phone preview, logic graph, variable editor, theme editor, asset manager, QR test, one-click publish. See `docs/ARCHITECTURE.md` §12 and `docs/UX_WIREFRAMES.md` §4.

Studio does not write runtime-consumable files directly:

```
Studio Project (project/)  →  Compiler (compiler/)  →  Companion Package  →  Runtime
```

This guarantees every Companion the Runtime ever loads — hand-authored or Studio-built — went through the same validation/signing path (`docs/PACKAGE_FORMAT.md`).
