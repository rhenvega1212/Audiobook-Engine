# Murder by the Glass — Audiobook Production Workflow

A step-by-step guide for working through **Murder by the Glass** (Wine Lover's Mysteries / Michele Scott) in the Audiobook Engine.

This document explains the **layers** of production: first getting every line assigned to the right speaker (the **attribution layer**), then everything that comes after (cleanup, casting, pronunciation, listening, and export).

---

## What you're building

By the end of this process, the book will have:

1. Every line tagged with the correct **speaker**
2. Back matter and junk removed or skipped
3. Every character **cast** with an ElevenLabs voice
4. Pronunciations checked
5. Audio previewed in **Listen** mode
6. Final **MP3 files** or **CSV scripts** exported for distribution

The app tracks progress automatically. On the book page you'll see a status badge that moves from **needs casting** → **reviewing** → **ready for export** → **exported**.

---

## Before you start

### Use the deployed app

Work in the **production Vercel app** (the URL Michele shares), not a local dev server. That way your corrections save to the shared database and everyone on the team sees the same book.

### Series prep (Wine Lover's Mysteries)

Murder by the Glass is part of the **Wine Lover's Mysteries** series. Series characters carry over from book to book.

Before uploading, confirm in **Characters** (`/characters`) that recurring cast members are set up:

| Character | What to check |
|-----------|---------------|
| Nikki Sands | Role, aliases, voice assigned |
| Derek | Role, aliases, voice assigned |
| Isabel | Role, aliases, voice assigned |
| Narrator | Role, aliases, voice assigned |
| Other series regulars | Same |

**Aliases matter.** The analyze step is blocked until every character with role `narrator`, `protagonist`, `series_regular`, or `recurring` has at least one alias (or a two-word canonical name like "Nikki Sands" where the first name counts).

Also check **Settings** (`/settings`) for:

- Pen name: **Michele Scott**
- Series: **Wine Lover's Mysteries**
- **Pronunciation dictionary** — winery names, places, recurring terms (Napa, St. Helena, etc.)

---

## Layer 1 — Attribution (who is speaking?)

Attribution is the foundation. Every line in the manuscript gets a **speaker label** (Nikki, Derek, Narrator, etc.). The engine does a first pass automatically; you fix what it gets wrong.

### Step 1.1 — Upload the manuscript

1. Go to **Books** → **+ New Book** (`/books/new`)
2. Select pen name and series
3. Title: **Murder by the Glass**
4. Upload the **`.docx`** manuscript
5. Click **Upload & analyze**
6. Keep the tab open for 1–2 minutes while it runs

**What happens automatically on upload:**

```
Word file uploaded
    ↓
Rules engine tags every line with a speaker + confidence score
    ↓
AI cast discovery creates any missing named characters
    ↓
AI batch review runs on dialogue lines
    ↓
You land on Review lines
```

Lines the engine isn't fully confident about get a **flag** and go into your review queue.

### Step 1.2 — Review flagged lines

Open **Review lines** (`/books/{bookId}/review`).

This is a one-at-a-time queue for **flagged lines only**. For each line:

- Check the speaker assignment
- Change it if wrong
- Press **Confirm** (or Enter) to mark it reviewed

**Shortcuts:**

- **Enter** — confirm current speaker
- **S** — open Speaker studio for surrounding context
- **A** — run AI batch review on remaining flagged lines

Work through until the flagged count on the book page reaches **zero**.

### Step 1.3 — Speaker studio (full-book pass)

Open **Speaker studio** (`/books/{bookId}/manuscript`).

This is the main workbench for attribution. You see every line with:

- Line number
- Speaker dropdown
- Voice link
- The line text

**Common tasks:**

| Task | How |
|------|-----|
| Change one line's speaker | Use the speaker dropdown on that line |
| Bulk change speakers | Checkbox-select lines → toolbar → apply speaker |
| Fix a typo | **Double-click** the line text to edit inline |
| Jump to a chapter | Use the chapter sidebar or "Jump to" dropdown |
| See only problem lines | Check **Flagged only**, or open `?flagged=1` |
| Run AI on remaining lines | **Review lines with AI** (preview before applying) |
| Merge / split / reorder lines | Select lines → toolbar actions, or drag the grip handle |

**Tips:**

- Click **Show controls** for search, speaker filter, and jump-to-line
- Single-click a line to focus it; double-click text to edit
- **Undo** (⌘/Ctrl+Z) works — the book page also has restore points
- Turn off **Compact view** if you need to edit individual lines

### Step 1.4 — How corrections teach the system

Every time you **change a speaker** in Speaker studio (or bulk-edit), the app records an **attribution correction**:

- What the engine assigned (wrong)
- What you assigned (right)
- The line text and surrounding context
- Which series it belongs to

These corrections are stored per series. Over time they help the AI get better on Wine Lover's books. **Fix speakers normally — you're building training data.**

> **Do not re-import from Word** after you've done manual corrections unless you intend to start attribution over. Re-import wipes all tagged lines and rebuilds from scratch.

### Attribution layer — done when

- [ ] Flagged line count = **0** on the book page
- [ ] Spot-check a few chapters in Speaker studio — speakers look right
- [ ] No duplicate junk characters (see Layer 2)

---

## Layer 2 — Manuscript cleanup

Open **Manuscript editor** (`/books/{bookId}/cleanup`).

This is a document-style view for removing material that shouldn't be in the audiobook:

- Recipes
- "Also by Michele Scott" lists
- Acknowledgments / back matter
- Duplicate chapter headings
- Any paragraphs that aren't part of the story

**Two ways to handle unwanted text:**

| Action | Effect |
|--------|--------|
| **Skip export** | Line stays in the studio but is omitted from MP3/CSV export |
| **Delete** | Line is removed entirely |

Click a paragraph to edit its text in place (same as Speaker studio, but grouped by paragraph).

### Cleanup layer — done when

- [ ] Recipes and back matter removed or skipped
- [ ] Chapter headings look correct
- [ ] No stray junk paragraphs in the narrative

---

## Layer 3 — Characters & voice casting

Go back to the **book page** (`/books/{bookId}`).

The **Detected characters** table shows everyone who appears in this book:

| Badge | Meaning |
|-------|---------|
| **Cast** | Voice assigned — good to go |
| **Needs voice** | Character exists but no ElevenLabs voice yet |
| **New** | Auto-detected this book — may need review |
| **Possible alias** | Might be a duplicate of an existing character |

**Common tasks:**

| Task | How |
|------|-----|
| Cast a voice | Click **Cast** → pick from ElevenLabs voice library |
| Merge duplicates | **Actions** → Merge into the correct library character |
| Rename a character | **Actions** → Rename (updates all their lines) |
| Delete a junk character | **Actions** → Delete (lines become UNKNOWN) |

Series regulars (Nikki, Derek, etc.) should already have voices from prior books. Guest characters appearing for the first time in Murder by the Glass will need casting.

You can also manage characters globally at **Characters** (`/characters`).

### Casting layer — done when

- [ ] Every character in the Detected characters table shows **Cast**
- [ ] No duplicate characters (two "Linas", Griffin + Griffin Last Name, etc.)
- [ ] Book status moves past **needs casting**

---

## Layer 4 — Pronunciation

Open **Pronunciation & proofread** (`/books/{bookId}/pronunciation`).

The series dictionary (from Settings) auto-applies pronunciations to export text. This page lets you:

- See which lines have dictionary hits
- Override spoken text on specific lines (how ElevenLabs should read a word)

Focus on:

- Winery and vineyard names
- Character names the dictionary might miss
- Unusual words in dialogue

### Pronunciation layer — done when

- [ ] Spot-checked lines with proper nouns
- [ ] Any bad pronunciations overridden

---

## Layer 5 — Listen (audio QA)

Open **Listen** (`/books/{bookId}/listen`).

Hear the manuscript read with the cast voices. Use this to catch:

- Wrong speaker assignments you missed
- Voices that don't fit a character
- Pacing or pronunciation issues

Navigate by chapter. You can filter by speaker (e.g. `?speaker=Nikki`).

If something sounds wrong, go back to Speaker studio or Characters to fix it, then re-listen.

### Listen layer — done when

- [ ] Sampled at least the opening chapters
- [ ] Main characters sound right
- [ ] No obvious mis-attributions caught by ear

---

## Layer 6 — Export & produce

When casting is complete and flagged lines are cleared, the book status becomes **ready for export**.

### Option A — CSV for ElevenLabs Studio

**Export CSV** (`/books/{bookId}/export`)

Generates:

- ElevenLabs Studio script (speaker + text per line)
- Casting sheet (character → voice mapping)

Use this if you're doing final audio production inside ElevenLabs Studio.

### Option B — MP3 files (platform-ready)

**Export / Downloads** (`/books/{bookId}/downloads`)

- Per-chapter MP3 files
- CSV scripts ZIP

**Produce audiobook** (`/books/{bookId}/produce`)

- Full package: chapter MP3s + opening/closing credits ZIP

> MP3 rendering runs **in your browser**. Keep the tab open until it finishes.

### Export layer — done when

- [ ] MP3s or CSV downloaded
- [ ] Book status shows **exported**
- [ ] Spot-listened to exported audio

---

## Full checklist (Murder by the Glass)

Copy this and work top to bottom:

### Setup
- [ ] Logged into the production app
- [ ] Wine Lover's series characters have aliases + voices
- [ ] Pronunciation dictionary has key winery/place names

### Layer 1 — Attribution
- [ ] Uploaded `.docx` and analyze completed
- [ ] Review lines queue cleared (0 flagged)
- [ ] Full pass in Speaker studio — speakers correct
- [ ] Junk/duplicate characters cleaned up

### Layer 2 — Cleanup
- [ ] Recipes / back matter removed or skipped
- [ ] Chapter structure looks right

### Layer 3 — Casting
- [ ] All detected characters cast
- [ ] No duplicate character rows

### Layer 4 — Pronunciation
- [ ] Proper nouns spot-checked
- [ ] Line overrides added where needed

### Layer 5 — Listen
- [ ] Opening chapters listened
- [ ] Main cast voices approved

### Layer 6 — Export
- [ ] MP3s or CSV exported
- [ ] Final audio spot-checked

---

## Quick reference — pages & routes

| What you need | Page name | Route |
|---------------|-----------|-------|
| All books | Books | `/dashboard` |
| Upload new book | + New Book | `/books/new` |
| Book home / status | *(book title)* | `/books/{bookId}` |
| Fix speakers (main tool) | Speaker studio | `/books/{bookId}/manuscript` |
| Flagged line queue | Review lines | `/books/{bookId}/review` |
| Remove back matter | Manuscript editor | `/books/{bookId}/cleanup` |
| Cast voices | Book page + Characters | `/books/{bookId}`, `/characters` |
| Pronunciations | Pronunciation & proofread | `/books/{bookId}/pronunciation` |
| Hear the book | Listen | `/books/{bookId}/listen` |
| CSV export | Export CSV | `/books/{bookId}/export` |
| MP3 download | Export | `/books/{bookId}/downloads` |
| Full MP3 package | Produce audiobook | `/books/{bookId}/produce` |
| Series settings | Settings | `/settings` |
| Character library | Characters | `/characters` |
| Voice library | Voices | `/voices` |

---

## Important warnings

### Re-import wipes your work

**Re-import from Word** on the book page deletes all tagged lines and rebuilds from the original stored file. You lose:

- Speaker corrections
- Line splits/merges
- Cleanup deletions
- Review confirmations

Only re-import if you need a completely fresh attribution pass. Save a **restore point** first if you're unsure.

### There is no "upload revised docx" button

Re-import always uses the **original file** stored at upload time. If the manuscript changed materially, coordinate with Michele for a new book upload.

### Shared workspace

Everyone on the team sees the same books. Refresh the page if someone else was editing at the same time.

### Keep tabs open during long operations

Upload/analyze, AI review, and MP3 rendering can take minutes. Don't close the browser tab mid-process.

---

## How the attribution layers work (under the hood)

For reference — you don't need to configure any of this, but it helps to understand what the engine is doing:

```
┌─────────────────────────────────────────────────────────┐
│  LAYER 1a — Rules engine (automatic, on upload)         │
│  Tags every line: speaker, confidence, flag_reason      │
│  Detects chapters, creates guest characters             │
└──────────────────────────┬──────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────┐
│  LAYER 1b — AI cast discovery (automatic)               │
│  Reads manuscript, pre-creates named characters           │
└──────────────────────────┬──────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────┐
│  LAYER 1c — AI batch review (automatic + manual)        │
│  Claude re-checks dialogue against Word source          │
│  Preview before apply; respects human-reviewed lines    │
└──────────────────────────┬──────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────┐
│  LAYER 1d — Human correction (you)                    │
│  Review lines → Speaker studio → attribution_corrections  │
│  Corrections stored per series for future learning      │
└──────────────────────────┬──────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────┐
│  LAYERS 2–6 — Cleanup → Cast → Pronounce → Listen → Export │
└─────────────────────────────────────────────────────────┘
```

**Target accuracy:** ~90% of dialogue correct on first pass after rules + AI. Your corrections on the remaining ~10% are expected and valuable.

---

## Getting help

- **Report issue** button (bottom-right of every page) — sends a bug report to the admin inbox
- Stuck on a step? Note the book page URL and what you were trying to do
- For re-import, revised manuscripts, or voice library changes — check with Michele first

---

*Last updated: July 2026 — reflects Speaker studio layout improvements, inline text editing, and attribution correction capture.*
