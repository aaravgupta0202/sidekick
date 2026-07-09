# Studio Compiler

Transforms a Studio Project into a valid, schema-conformant Companion Package (`manifest.json`, `layout.json`, compiled `logic.ts` bundle, `capabilities.json`, `permissions.json`, `triggers.json`, `settings.schema.json`), then hands off to `desktop-runtime`'s `signing/` for checksum + signature. See `docs/SEQUENCE_DIAGRAMS.md` §5.
