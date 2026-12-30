# Disha's Evening Reset 🎀

A maximum-cute, whimsical pink scrapbook web app where Disha opens the link and taps a button immediately to get a cozy evening break idea — **zero login, real-time sync across phone & laptop**, installable as a phone app (**PWA**), and backed by **Cloud Firestore** on the **Firebase Spark (free) plan**.

- **Live App:** https://disha-s-evening-reset.web.app
- **GitHub Repo:** https://github.com/Dishaj0403/Disha-s-evening-reset

## What's Inside

- **Tilted Polaroid Idea Card** with washi tape, bow & flower stickers, sticky notes, ribbon dividers, bouncy animations, and rotating evening greetings.
- **4 Categories & 23 Pre-tagged Starter Ideas** (plus **3 streak-locked bonus rewards**!):
  - **Low Energy (8):** Reading, Journalling, Skincare, Movie, Cartoons, Board games, Cards, Dress up
  - **Creative (8):** Pipe cleaner craft, Crochet, Paint, Draw, Crayonssss, Glitter doodles, Let's make something with clay, Quilling
  - **Physical Activities (6):** Walking, Rope jumping, Dancing, Stretching, Running, Cycling
  - **Why categorize everything? (1):** Calling a friend
  - **Streak Treasure Chest (3 bonus rewards — stay unlocked permanently once earned!):**
    - 🥐 **At-home café date & pastries** (3-day streak)
    - 🧁 **Baking** (5-day streak)
    - 🧺 **Golden-hour picnic & Polaroids** (7-day streak)
- **Cooldowns:** Completed ideas rest on a **3-day default cooldown** (editable `0–7d` per idea) so suggestions stay fresh, with a 1-tap **"Pick from resting slips"** override if every matching slip is resting.
- **Firestore-Enforced Session Lifecycle (`jars/disha-main/sessions`):**
  - `SUGGESTED → STARTED → COMPLETED | SKIPPED` (plus flexible `SUGGESTED → COMPLETED`)
  - Terminal `COMPLETED` and `SKIPPED` sessions cannot be modified or deleted — invalid transitions are rejected server-side by `firestore.rules`.
- **Sunday Weekly Recap (Spark-Free):**
  - Automated every **Sunday at 8:00 PM IST** via [`.github/workflows/sunday-recap.yml`](.github/workflows/sunday-recap.yml) running [`scripts/generate-sunday-recap.mjs`](scripts/generate-sunday-recap.mjs).
  - Displayed in-app on the **Sunday Weekly Recap** scrapbook postcard (with a manual **Save / Refresh recap** button too).
- **Time Chips, Edit Modal, Cozy Calendar & PWA:** Filter by `Any time` / `Quick · 15m` / `Cozy · 30m+`, edit any slip's cooldown/streak lock/note, stamp hearts on the monthly calendar, and install on iPhone & Android with offline caching.

## Commands

```powershell
npm.cmd install
npm.cmd run dev
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
node scripts/generate-sunday-recap.mjs --dry-run
firebase.cmd deploy --only "hosting,firestore"
```
