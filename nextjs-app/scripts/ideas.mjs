#!/usr/bin/env node
// Ideas left on the site (press i anywhere), for working through on this computer.
//
//   node scripts/ideas.mjs               # open and in-progress ideas, oldest first
//   node scripts/ideas.mjs --all         # every idea, done ones too
//   node scripts/ideas.mjs --doing <id>  # move one to In progress when work starts on it
//   node scripts/ideas.mjs --done <id>   # tick one off once it's shipped
//
// Reads Sanity settings from nextjs-app/.env.
import nextEnv from '@next/env';
import { createClient } from '@sanity/client';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

nextEnv.loadEnvConfig(join(dirname(fileURLToPath(import.meta.url)), '..'));
const env = process.env;
const client = createClient({
  projectId: env.NEXT_PUBLIC_SANITY_PROJECT_ID,
  dataset: env.NEXT_PUBLIC_SANITY_DATASET,
  apiVersion: '2024-10-28',
  useCdn: false,
  token: env.SANITY_API_WRITE_TOKEN || env.SANITY_API_READ_TOKEN,
});

const args = process.argv.slice(2);

if (args[0] === '--doing') {
  const id = args[1];
  if (!id?.startsWith('idea-')) throw new Error('Usage: --doing <idea id>');
  await client.patch(id).set({ status: 'doing' }).unset(['doneAt']).commit();
  console.log(`Moved ${id} to In progress.`);
} else if (args[0] === '--done') {
  const id = args[1];
  if (!id?.startsWith('idea-')) throw new Error('Usage: --done <idea id>');
  await client.patch(id).set({ status: 'done', doneAt: new Date().toISOString() }).commit();
  console.log(`Marked ${id} done.`);
} else {
  const all = args.includes('--all');
  const ideas = await client.fetch(
    `*[_type == "idea" && !(_id in path("drafts.**")) ${all ? '' : '&& coalesce(status, "open") != "done"'}] | order(createdAt asc) {
      _id, text, kind, page, status, createdAt
    }`,
  );
  if (!ideas.length) console.log(all ? 'No ideas yet.' : 'No open ideas.');
  const label = { done: ', done', doing: ', in progress' };
  for (const i of ideas) {
    console.log(`\n[${i.kind ?? 'feature'}${label[i.status] ?? ''}] ${i.createdAt?.slice(0, 10)}  ${i.page ?? ''}  (${i._id})`);
    console.log(i.text);
  }
}
