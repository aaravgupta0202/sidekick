# Sidekick — Release Artifacts

## `binaries/`

Windows builds, built directly from source via `npx tauri build`:

- `Sidekick Desktop Runtime.exe` / `Sidekick_0.1.0_x64_en-US.msi` / `Sidekick_0.1.0_x64-setup.exe` — the background desktop engine (WebSocket + local marketplace-install server).
- `Companion Studio.exe` / `Companion Studio_0.1.0_x64_en-US.msi` / `Companion Studio_0.1.0_x64-setup.exe` — the Companion editor app.
- No `.apk` yet — mobile builds require an Expo account login (EAS cloud build) that couldn't be done in this environment. See `binaries/build_instructions.txt` for the exact one-command path once you're logged in.

Rebuild instructions (for any future source changes) are in `binaries/build_instructions.txt`.

## `marketplace/`

- `frontend/` — the marketplace web app (Vite + React + Supabase client). Deploy to **Netlify**: point it at this folder, build command `npm run build`, publish directory `dist` (already configured in `netlify.toml`). Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables in the Netlify dashboard before the first build — see `.env.example`.
- No `backend/` folder — the frontend talks to Supabase directly (auth, Postgres, storage) with no intermediate server. That's a complete, working setup on its own; a Render-hosted backend can be added later if a real server-side need comes up (e.g. webhooks, admin actions needing a service-role key). Run `supabase_setup.sql` (repo root) against your Supabase project to create the schema/policies/storage buckets before pointing the frontend at it.

## Not included

- `example-companions/`, `companion-sdk/`, and the rest of the dev source stay in the main repo — this folder is release artifacts only.
