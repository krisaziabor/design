# Design library

A private, single-owner design library. Next.js app in `nextjs-app/`, Sanity Studio in `studio/`. Deployed by Vercel from `main`.

## Every push to main

Add an entry to the top of `nextjs-app/app/lib/changelog.ts` in the same commit as the change. Write it for the person using the site: what they can now do or will notice, in plain sentences. Skip internal-only changes (refactors, scripts). If an entry for today already covers related work, add to its `changes` instead of starting a new one.

## Ideas

Ideas left on the site (press `i` on any page) are stored as `idea` documents in Sanity and listed at `/ideas`. To read them here:

```bash
node nextjs-app/scripts/ideas.mjs
```

When work starts on one, move it to In progress with `node nextjs-app/scripts/ideas.mjs --doing <id>`. When it's shipped, tick it off with `--done <id>`.

## Schema changes

Changes under `studio/src/schemaTypes` need `cd studio && npm run deploy` to show in Studio. The site reads and writes new fields without it.

## Design system

The rules the site follows (tokens, type, motion, patterns, keys, writing) live in `nextjs-app/app/lib/design-system.ts`, shown at `/colophon?tab=design-system` and exported from there as Markdown. When a change alters one of those rules, update that file in the same commit.
