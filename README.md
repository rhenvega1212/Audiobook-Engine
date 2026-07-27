# Audiobook Engine

Internal production tool for Michele Scott's audiobook catalog — character detection, voice casting, and ElevenLabs CSV export.

## Setup

1. Copy `.env.local.example` to `.env.local` and fill in Supabase, ElevenLabs, and Anthropic keys.
2. Set `ADMIN_EMAILS` to your email (comma-separated for multiple admins) to access **Team access** in the sidebar.
2. Run SQL migrations in `supabase/migrations/` via Supabase SQL Editor (in order).
3. `npm install`
4. `npm run dev` — open http://localhost:3000

## Seed Wine Lover's cast

After migrations `20250523000002_seed_wine_lovers.sql`:

```bash
npm run seed:voices
```

Requires `ELEVENLABS_API_KEY` in `.env.local`. Matches ElevenLabs display names by prefix (e.g. `Eliza` → `Eliza - Elegant & Lovely`).

## Maintenance scripts

```bash
# End-to-end workflow test (uses manuscript in ~/Downloads)
npx tsx scripts/workflow-test.ts

# Remove mis-parsed character rows from Wine Lover's Mysteries
npx tsx scripts/cleanup-junk-characters.ts
```

## Deploy (Vercel)

1. Import repo to Vercel.
2. Set environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ELEVENLABS_API_KEY`, **`ANTHROPIC_API_KEY`** (required for AI attribution; not read from `.env.local` on deploy).
3. Optional: `ANTHROPIC_MODEL=claude-sonnet-4-6`
4. Add production URL to Supabase Auth redirect URLs (`/auth/callback`). Password reset emails use the same callback with `next=/auth/update-password`.
5. Run migration `supabase/migrations/20250529000001_book_ai_budget.sql` in Supabase SQL Editor.

**Anthropic credits:** reload at [console.anthropic.com](https://console.anthropic.com) → Billing. Per-book spend is estimated in the app (default $500 cap, editable on each book).

**Re-analyze existing books** (rebuilds tagged lines):

```bash
npx tsx scripts/reanalyze-all-books.ts --dry-run
npx tsx scripts/reanalyze-all-books.ts
```

## Docs

- [docs/MURDER_BY_THE_GLASS_WORKFLOW.md](docs/MURDER_BY_THE_GLASS_WORKFLOW.md) — step-by-step production guide for collaborators
- [BUILD_SPEC.md](BUILD_SPEC.md) — features and API
- [BRAND.md](BRAND.md) — design system
