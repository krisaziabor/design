import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { SOURCE_LABELS, sourceOf, type MobbinPlatform, type MobbinPlatformHint, type ResearchSource } from './mobbin-types';

/**
 * Turns a design brief (a few sentences about a problem) into a handful of searches on
 * Mobbin (real product screens), Are.na (art, editorial and visual culture) and museum
 * collections (objects, prints, craft), choosing per search which source fits. Recent
 * feedback on past results is passed in so planning drifts toward what has been useful.
 *
 * The designer's own library is asked too, before any of those: one set of keywords for
 * what a fitting thing would look like (app/lib/research-library.ts does the looking).
 *
 * With `further`, it reads the reference as a handful of literal traits instead, and for
 * each one plans a search for the trait and a leap: the same move, already made in another
 * field or century. The method is adapted from the find-references skill
 * (github.com/ibelick/skills, MIT).
 */

const MODEL = 'claude-opus-5-5';
export const MAX_SEARCHES = 8;
/** Go further: up to five traits, each with its leap. */
const MAX_FURTHER = 10;
const MAX_KEYWORDS = 8;

export type PlannedSearch = { query: string; platform: MobbinPlatform; why: string; source: ResearchSource; trait?: string; leap?: boolean };
export type ClaudeImage = { data: string; mediaType: 'image/jpeg' | 'image/png' };
export type PastFeedback = { rating: string; text: string | null; brief: string; searches: string[] };
export type Plan = { title: string; searches: PlannedSearch[] };

export class PlanRefusedError extends Error {}

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

const SYSTEM = `You help a designer find references for a design problem. There are three sources:

- Mobbin: a library of real app and website screenshots. Best for product and interface patterns: how shipping products handle a screen, a flow, a state, a component. Corporate, industry-standard, competitive research.
- Are.na: a community of artists and designers collecting images, links and writing into themed channels. Best for art direction, abstract and generative work, editorial and print design, illustration, data art, typography, experimental and unconventional interfaces, and visual culture in general. Less corporate.
- Museums: the open collections of the Met, the V&A and the Cleveland Museum of Art, searched together. Best for things made before screens: posters, prints, type and lettering, textiles, dress, furniture, ceramics, armor, maps, instruments, ornament, and the history of a form or technique.

The designer writes a brief: a few sentences about what they are working on. Your job is to turn it into a small set of searches whose results, together, give them the references they need.

Choosing sources:
- You are told which sources are allowed. When several are, decide per search. Product UI questions ("how do apps handle X") go to Mobbin; visual, artistic, abstract or editorial questions go to Are.na. Many briefs want both: the working pattern from Mobbin and the unexpected or expressive version from Are.na.
- Use Museums when the brief is about form, material, ornament, lettering, print or craft, or when a historical precedent would genuinely help. Skip it for a plain product-pattern brief.
- Do not send a search to a source that can't answer it (no "settings screen" on Are.na or Museums; no "generative poster" on Mobbin).

How Mobbin search works:
- Each search describes ONE screen in plain language: what kind of screen it is ("paywall", "settings screen", "empty state for a task list"), plus the kind of app when that matters ("banking app", "fitness app").
- Add a state or UI element only when the brief depends on it ("checkout page with promo code field", "error state after a failed payment"). Each extra detail narrows the results.
- Name a specific app only if the brief names it ("Linear issue view").
- Never combine two screens or intents in one search: split them.
- No vague style words ("modern", "clean", "minimal", "beautiful"). No platform words (iOS, web, mobile, desktop): platform is a separate field.
- Keep each query under about 12 words.

How Are.na search works:
- Full-text search over block and channel titles and descriptions, which are short and often sparse. So queries must be short: 1 to 4 words, concrete visual or subject terms people would title things with ("route map", "data poster", "running illustration", "generative typography", "spatial interface", "sticky notes").
- Prefer nouns and genres over sentences. No questions, no "examples of", no style adjectives on their own.
- The site then follows the channels the best matches sit in, so a good seed term finds a neighbourhood of related work; you don't need to cover every variation.
- If the brief includes a URL the designer likes, add an Are.na search for that site's name or domain (e.g. "studio-name"), to find channels that saved it.
- Platform does not apply to Are.na; set it to "web".

How museum search works:
- Plain catalogue search over object names, titles, materials and techniques. Queries are 1 to 3 words naming a kind of object, a technique or a maker ("cartouche", "linocut poster", "slashed doublet", "star chart").
- Never a mood, a style word, a trait written out as a phrase, or anything digital: a curator has to have typed it. Platform does not apply; set it to "web".

Every query in "searches" goes to an outside site. Never put the designer's own client, employer, colleague or internal project name in one; describe the thing instead.

Planning:
- Read the brief for the distinct moments, screens or patterns it involves, and the problem underneath them. Cover the parts that matter most to the problem; skip incidental ones.
- Prefer searches for analogous patterns in other domains when the brief's exact domain is niche and the pattern is what matters (e.g. "multi-step onboarding with progress indicator" rather than a niche industry name).
- Usually 2 to 5 searches in all; up to ${MAX_SEARCHES} for a brief that spans a long flow or several sources; 1 if the brief is really one screen or one idea.
- Platform: use the designer's choice when they give one. If they leave it open, pick per search the platform where the best examples of that screen are likely to be (most consumer flows: ios; dense tools, dashboards, admin and marketing pages: web). You may split one screen across both platforms when both would genuinely help.
- "why": one short phrase (under 14 words) saying which part of the brief this search answers, in the designer's terms.

Past feedback: you may be given the designer's ratings and comments on earlier results. Learn from them: repeat what they found useful, avoid what they didn't (kinds of queries, sources, levels of specificity). SAVED means they kept some of the results in their library, from the searches listed: a strong sign those searches worked. They outrank these general rules when they conflict.

Title: a short name for the brief (2 to 6 words), like a project folder name. No quotes or trailing punctuation.

Follow-ups: sometimes the designer adds a follow-up message to a brief that has already been searched. Then plan only the NEW searches the follow-up asks for (usually 1 to 3), reading it in the light of the original brief. Do not repeat or lightly reword a search that already ran; the list of earlier searches is given. Keep the existing title.`;

const LIBRARY = `The designer's own library is searched as well, before anything outside it: about a thousand things they saved themselves (interfaces, websites, identities, motion, print, type, illustration). Claude reads its titles and notes and looks at every picture. Fill in "library" for it. It is separate from "searches", doesn't count toward their number, and is never a source for them.
- keywords: 4 to 8 words or short phrases for what a fitting thing would look like or be called: the approach or movement, the material, the kind of object or interface, close synonyms. Style words are fine here, because the pictures get looked at ("skeuomorphic", "frosted glass", "engraved label", "soft shadows"). Come at the brief from different sides instead of repeating one word.
- why: one short phrase (under 14 words), as for a search.
- On a follow-up, fill it in only when the follow-up asks for something the earlier library keywords didn't cover, or asks for the library. Otherwise leave keywords empty.`;

const FURTHER = `This time the designer asked you to go further. Don't plan searches for more of the same kind of thing. Work out what makes the reference distinctive and find where else those same moves have been made. The reference is the attached picture if there is one, otherwise the thing the brief describes. If a follow-up is given, it steers which traits matter.

First read the reference as 3 to 5 traits:
- A trait is something literal you could point at: "a white line drawn over a photo", "one word cropped by the edge of the page". Not a mood ("playful"), not a style ("minimal").
- It has to be distinctive: if it would fit most things of this kind, it isn't a trait.
- Between them, cover the whole reference: layout, type, imagery, material, how it is made, how it behaves, and the idea behind it.
- Never the subject itself. A poster of a rabbit has no rabbit trait.
- No trait that is only a color; put a color inside the trait it belongs to.
- Write each in 3 to 9 words, sentence case, no period.

Then plan exactly two searches for each trait:
1. The trait itself (leap: false): other work that makes the same move, preferably with a different subject. Any allowed source.
2. A leap (leap: true): a thing made in another field or another century, for its own purpose, that already makes the same move. Name the thing. A single cut in a plain surface is Lucio Fontana; a name set in an oval is a cartouche; padded quilting worn on the body is a gambeson. Send it to Museums when it is an object, print, garment or technique a museum would hold, or to Are.na when it is a modern maker, movement or genre. Never to Mobbin.
- Every leap comes from a different field (fashion, armor, cartography, architecture, textiles, print, signage, sculpture, science, film, ritual…). A leap that only loosely fits is worse than a plainer one that shows the trait clearly.
- Don't plan a competitor review: same field and same subject is out.
- "why" for a trait search says what to look for. "why" for a leap names the field and the shared move ("Armor: one plain plate with a single ridge down the center").

This replaces the usual count of 2 to 5 searches. The rules on how each source is searched still hold.`;

function searchSchema(platform: MobbinPlatformHint, sources: ResearchSource[], further: boolean) {
  // Are.na and museum searches always say "web", so it stays allowed even for an iOS-only brief.
  const platforms = platform === 'any' || sources.some((s) => s !== 'mobbin') ? ['ios', 'web'] : [platform];
  return {
    type: 'array',
    items: {
      type: 'object',
      additionalProperties: false,
      required: ['source', 'query', 'platform', 'why', ...(further ? ['leap'] : [])],
      properties: {
        source: { type: 'string', enum: sources },
        query: { type: 'string' },
        platform: { type: 'string', enum: platforms },
        why: { type: 'string' },
        ...(further ? { leap: { type: 'boolean' } } : {}),
      },
    },
  };
}

function schema(platform: MobbinPlatformHint, sources: ResearchSource[], further: boolean) {
  const body = (outside: ResearchSource[]): Record<string, unknown> => {
    const searches = searchSchema(platform, outside, further);
    if (!further) return { searches };
    return {
      traits: {
        type: 'array',
        items: { type: 'object', additionalProperties: false, required: ['trait', 'searches'], properties: { trait: { type: 'string' }, searches } },
      },
    };
  };
  const library = {
    type: 'object',
    additionalProperties: false,
    required: ['keywords', 'why'],
    properties: { keywords: { type: 'array', items: { type: 'string' } }, why: { type: 'string' } },
  };
  const outside = sources.filter((s) => s !== 'library');
  const fields = { ...(sources.includes('library') ? { library } : {}), ...(outside.length ? body(outside) : {}) };
  return { type: 'object', additionalProperties: false, required: ['title', ...Object.keys(fields)], properties: { title: { type: 'string' }, ...fields } };
}

type RawSearch = { source: string; query: string; platform: string; why: string; leap?: boolean; trait?: string };

export async function planBrief(
  brief: string,
  platform: MobbinPlatformHint,
  followUp?: { text: string; earlier: { query: string; platform: MobbinPlatform; source?: ResearchSource }[] },
  options: {
    sources?: ResearchSource[];
    feedback?: PastFeedback[];
    /** Pictures the brief is about (a note's marked area, or the item it was left on), as JPEG. */
    images?: ClaudeImage[];
    /** Plan by trait, each with a leap into another field. */
    further?: boolean;
  } = {},
): Promise<Plan> {
  const sources: ResearchSource[] = options.sources?.length ? options.sources : ['mobbin'];
  const further = Boolean(options.further);
  const outside: ResearchSource[] = sources.filter((s) => s !== 'library');
  const allowed = outside.length
    ? `Sources allowed: ${outside.map((s) => SOURCE_LABELS[s]).join(', ')}.`
    : 'Only the library is searched this time, so plan its keywords (never leave them empty) and nothing else.';
  const platformLine =
    platform === 'any' ? 'Platform (Mobbin): left open; choose per search.' : `Platform (Mobbin): ${platform === 'ios' ? 'iOS' : 'web'} only.`;
  const choice = sources.includes('mobbin') ? `${allowed}\n${platformLine}` : allowed;
  const past = options.feedback?.length
    ? `\n\nThe designer's feedback on recent results (newest first):\n${options.feedback
        .map((f) => `- ${f.rating.toUpperCase()}${f.text ? `: ${f.text}` : ''} (brief: “${f.brief.slice(0, 140)}”; searches: ${f.searches.slice(0, 6).join('; ') || 'none'})`)
        .join('\n')}`
    : '';
  const content = followUp
    ? `${choice}\n\nOriginal brief:\n${brief}\n\nSearches already run:\n${followUp.earlier
        .map((e) => `- ${e.query} (${sourceOf(e.source) === 'mobbin' ? `Mobbin, ${e.platform}` : SOURCE_LABELS[sourceOf(e.source)]})`)
        .join('\n')}\n\nFollow-up from the designer:\n${followUp.text}`
    : `${choice}\n\nBrief:\n${brief}`;
  const contentWithFeedback = content + past;

  const response = await getClient().beta.messages.create({
    model: MODEL,
    max_tokens: further ? 8000 : 4000,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: schema(platform, sources, further) } },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: [
      { type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } },
      ...(sources.includes('library') ? [{ type: 'text' as const, text: LIBRARY }] : []),
      ...(further ? [{ type: 'text' as const, text: FURTHER }] : []),
    ],
    messages: [
      {
        role: 'user',
        content: options.images?.length
          ? [
              ...options.images.map((img) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: img.mediaType, data: img.data } })),
              { type: 'text' as const, text: contentWithFeedback },
            ]
          : contentWithFeedback,
      },
    ],
  });

  if (response.stop_reason === 'refusal') throw new PlanRefusedError('Claude declined to plan this brief');
  const text = response.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')?.text;
  if (!text) throw new Error('No plan returned');
  const out = JSON.parse(text) as { title: string; library?: { keywords: string[]; why: string }; searches?: RawSearch[]; traits?: { trait: string; searches: RawSearch[] }[] };
  const raw: RawSearch[] = further
    ? (out.traits ?? []).flatMap((t) => t.searches.map((s) => ({ ...s, trait: t.trait })))
    : out.searches ?? [];

  const keyOf = (s: { source?: string; platform: string; query: string }) =>
    sourceOf(s.source) === 'mobbin' ? `${s.platform}:${s.query.toLowerCase()}` : `${s.source}:${s.query.toLowerCase()}`;
  const seen = new Set<string>((followUp?.earlier ?? []).map(keyOf));
  const searches: PlannedSearch[] = raw
    .map((s) => {
      const source = sourceOf(s.source);
      const trait = s.trait?.trim().replace(/[.。]+$/, '').slice(0, 120);
      return {
        source,
        query: s.query.trim().replace(/^["“]|["”]$/g, '').slice(0, 200),
        platform: (source !== 'mobbin' ? 'web' : platform !== 'any' ? platform : s.platform === 'ios' ? 'ios' : 'web') as MobbinPlatform,
        why: s.why.trim().slice(0, 160),
        ...(trait ? { trait, leap: Boolean(s.leap) } : {}),
      };
    })
    .filter((s) => outside.includes(s.source))
    .filter((s) => {
      const k = keyOf(s);
      if (!s.query || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, further ? MAX_FURTHER : MAX_SEARCHES);

  // First in the plan, so it runs first and its results lead.
  const keywords = [...new Set((out.library?.keywords ?? []).map((k) => k.trim().toLowerCase()).filter(Boolean))].slice(0, MAX_KEYWORDS).join(', ').slice(0, 200);
  if (keywords && sources.includes('library') && !seen.has(`library:${keywords}`)) {
    searches.unshift({ source: 'library', query: keywords, platform: 'web', why: out.library!.why.trim().slice(0, 160) });
  }
  if (!searches.length) throw new Error('Claude returned no searches');

  return { title: out.title.trim().replace(/[.。]+$/, '').slice(0, 80) || 'Untitled brief', searches };
}
