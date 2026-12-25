import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import type { FilingFailure } from '@/app/lib/capture-types';
import { DECIDING_ORDER, DICTIONARY_INTRO, RESOURCE_GROUP_DEFS, RESOURCES_TEST, TIE_BREAKERS } from '@/app/lib/dictionary';
import { RESOURCE_GROUPS } from '@/app/lib/library-types';
import type { TaxonomyCollection, TaxonomyType } from './taxonomy';

/**
 * Files a new item with Claude: section, Type (or Resources group), Collections and a
 * clean title, using the same rubric as the Dictionary. Suggestions only; the owner
 * confirms or changes them before anything is saved.
 */

const MODEL = 'claude-opus-5-5';

export type SuggestInput = {
  title: string;
  url: string | null;
  host: string | null;
  siteName: string | null;
  author: string | null;
  description: string | null;
  fileName: string | null;
  /** 'image' | 'video' | 'gif' | 'pdf' | 'link' */
  mediaKind: string;
  /** Set when the designer added this from the Resources page. */
  addedFrom?: 'resources' | null;
  image: { data: string; mediaType: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' } | null;
};

export type Suggestion = {
  section: 'library' | 'resources';
  typeSlug: string | null;
  resourceGroup: string | null;
  collectionSlugs: string[];
  title: string;
  reason: string;
};

export function isSuggestConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic();
  return client;
}

function rubric(types: TaxonomyType[], themes: TaxonomyCollection[]) {
  const typeLines = types
    .map((t) =>
      [
        `### ${t.name} (slug: ${t.slug})`,
        t.summary && `Summary: ${t.summary}`,
        t.unit && `Unit: ${t.unit}`,
        t.verb && `Someone ${t.verb}`,
        t.referenceFor && `You'd reference it for: ${t.referenceFor}`,
        t.examples.length > 0 && `Examples: ${t.examples.join(', ')}`,
      ]
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n\n');

  return `You file new items into a private design-inspiration library owned by a product designer.

${DICTIONARY_INTRO}

## Types

${typeLines}

## Deciding, in order (the first that fits wins)

${DECIDING_ORDER.map((d, i) => `${i + 1}. ${d.question} → ${d.type}`).join('\n')}

## Tie-breakers

${TIE_BREAKERS.map((t) => `- ${t.case}: ${t.rule}`).join('\n')}

## Resources (not a Type)

${RESOURCES_TEST}
Groups: ${RESOURCE_GROUPS.map((g) => `${g} (${RESOURCE_GROUP_DEFS[g]})`).join('; ')}.
A resource gets section "resources", a resourceGroup, and type "none".
An item to look at for ideas gets section "library", a type, and resourceGroup "none".

## Collections (themes that cut across Types)

${themes.map((c) => `- ${c.name} (slug: ${c.slug})${c.description ? `: ${c.description}` : ''}`).join('\n') || '(none yet)'}

Add a Collection only when the item clearly belongs to that theme. Most items get zero or one; never more than three.

## Title

Write a short, plain title (2 to 8 words) naming what the item is, e.g. "Linear issue view", "Stripe Press homepage", "Kinetic type poster series". Use the product, studio or site name when known. No quotes, hashtags, emoji or trailing punctuation.

## Reason

One sentence, under 20 words, saying why this Type (or group) fits, in terms of the rubric. Plain and specific.`;
}

function schema(types: TaxonomyType[], themes: TaxonomyCollection[]) {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['section', 'type', 'resourceGroup', 'collections', 'title', 'reason'],
    properties: {
      section: { type: 'string', enum: ['library', 'resources'] },
      type: { type: 'string', enum: [...types.map((t) => t.slug), 'none'] },
      resourceGroup: { type: 'string', enum: [...RESOURCE_GROUPS, 'none'] },
      collections: { type: 'array', items: { type: 'string', enum: themes.map((c) => c.slug) } },
      title: { type: 'string' },
      reason: { type: 'string' },
    },
  };
}

export class SuggestRefusedError extends Error {}

/** What kind of failure it was, for Review to explain. The error itself is only for the server log. */
export function filingFailureOf(e: unknown): FilingFailure {
  if (e instanceof SuggestRefusedError) return 'declined';
  if (e instanceof Anthropic.APIConnectionError) return 'busy';
  if (!(e instanceof Anthropic.APIError)) return 'other';
  if (e.status === 402) return 'credit';
  if (e.errorCode === 'enforced_spend_limit_reached' || e.errorCode === 'contract_spend_limit_reached') return 'limit';
  if (e.status === 400) {
    // Both of these come as an ordinary 400 with no code, so the wording is all there is to
    // tell them apart by. If it changes, they read as 'other' and can still be tried again.
    if (/credit balance/i.test(e.apiMessage ?? '')) return 'credit';
    if (/API usage limits/i.test(e.apiMessage ?? '')) return 'limit';
  }
  if (e.status === 429 || (e.status ?? 0) >= 500) return 'busy';
  return 'other';
}

export async function suggestFiling(
  input: SuggestInput,
  types: TaxonomyType[],
  collections: TaxonomyCollection[],
): Promise<Suggestion> {
  const themes = collections.filter((c) => c.kind === 'theme');
  const details = [
    `Title as found: ${input.title || '(none)'}`,
    input.url && `URL: ${input.url}`,
    input.siteName && `Site: ${input.siteName}`,
    input.author && `Author: ${input.author}`,
    input.fileName && `File name: ${input.fileName}`,
    `Saved as: ${input.mediaKind}`,
    input.description && `Description: ${input.description.slice(0, 1200)}`,
    input.addedFrom === 'resources' &&
      'Added from the Resources page: the designer most likely means it as a resource. File it under the library only if it is plainly visual reference.',
  ]
    .filter(Boolean)
    .join('\n');

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (input.image) {
    content.push({ type: 'image', source: { type: 'base64', media_type: input.image.mediaType, data: input.image.data } });
  }
  content.push({
    type: 'text',
    text: `File this item.${input.image ? ' The image is what was saved (or its preview).' : ' No image is available.'}\n\n${details}`,
  });

  const response = await getClient().beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    // Classification against a fixed rubric: low effort keeps it quick.
    output_config: { effort: 'low', format: { type: 'json_schema', schema: schema(types, themes) } },
    // On a safety decline, re-run on Anthropic's recommended fallback model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: [{ type: 'text', text: rubric(types, themes), cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content }],
  });

  if (response.stop_reason === 'refusal') throw new SuggestRefusedError('Claude declined to file this item');
  const text = response.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')?.text;
  if (!text) throw new Error('No suggestion returned');
  const out = JSON.parse(text) as {
    section: 'library' | 'resources';
    type: string;
    resourceGroup: string;
    collections: string[];
    title: string;
    reason: string;
  };

  const section = out.section === 'resources' ? 'resources' : 'library';
  return {
    section,
    typeSlug: section === 'library' && out.type !== 'none' ? out.type : null,
    resourceGroup: section === 'resources' && out.resourceGroup !== 'none' ? out.resourceGroup : null,
    collectionSlugs: [...new Set(out.collections)].slice(0, 3),
    title: out.title.trim().replace(/[.。]+$/, ''),
    reason: out.reason.trim(),
  };
}
