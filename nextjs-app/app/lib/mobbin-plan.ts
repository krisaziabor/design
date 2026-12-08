import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import type { MobbinPlatform, MobbinPlatformHint, ResearchSource } from './mobbin-types';

/**
 * Turns a design brief (a few sentences about a problem) into a handful of searches on
 * Mobbin (real product screens) and/or Are.na (art, editorial and visual culture),
 * choosing per search which source fits. Recent feedback on past results is passed in
 * so planning drifts toward what has been useful.
 */

const MODEL = 'claude-opus-5-5';
export const MAX_SEARCHES = 8;

export type PlannedSearch = { query: string; platform: MobbinPlatform; why: string; source: ResearchSource };
export type PastFeedback = { rating: string; text: string | null; brief: string; searches: string[] };
export type Plan = { title: string; searches: PlannedSearch[] };

export class PlanRefusedError extends Error {}

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

const SYSTEM = `You help a designer find references for a design problem. There are two sources:

- Mobbin: a library of real app and website screenshots. Best for product and interface patterns: how shipping products handle a screen, a flow, a state, a component. Corporate, industry-standard, competitive research.
- Are.na: a community of artists and designers collecting images, links and writing into themed channels. Best for art direction, abstract and generative work, editorial and print design, illustration, data art, typography, experimental and unconventional interfaces, and visual culture in general. Less corporate.

The designer writes a brief: a few sentences about what they are working on. Your job is to turn it into a small set of searches whose results, together, give them the references they need.

Choosing sources:
- You are told which sources are allowed. When both are, decide per search. Product UI questions ("how do apps handle X") go to Mobbin; visual, artistic, abstract or editorial questions go to Are.na. Many briefs want both: the working pattern from Mobbin and the unexpected or expressive version from Are.na.
- Do not send a search to a source that can't answer it (no "settings screen" on Are.na; no "generative poster" on Mobbin).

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

Planning:
- Read the brief for the distinct moments, screens or patterns it involves, and the problem underneath them. Cover the parts that matter most to the problem; skip incidental ones.
- Prefer searches for analogous patterns in other domains when the brief's exact domain is niche and the pattern is what matters (e.g. "multi-step onboarding with progress indicator" rather than a niche industry name).
- Usually 2 to 5 searches in all; up to ${MAX_SEARCHES} for a brief that spans a long flow or both sources; 1 if the brief is really one screen or one idea.
- Platform: use the designer's choice when they give one. If they leave it open, pick per search the platform where the best examples of that screen are likely to be (most consumer flows: ios; dense tools, dashboards, admin and marketing pages: web). You may split one screen across both platforms when both would genuinely help.
- "why": one short phrase (under 14 words) saying which part of the brief this search answers, in the designer's terms.

Past feedback: you may be given the designer's ratings and comments on earlier results. Learn from them: repeat what they found useful, avoid what they didn't (kinds of queries, sources, levels of specificity). They outrank these general rules when they conflict.

Title: a short name for the brief (2 to 6 words), like a project folder name. No quotes or trailing punctuation.

Follow-ups: sometimes the designer adds a follow-up message to a brief that has already been searched. Then plan only the NEW searches the follow-up asks for (usually 1 to 3), reading it in the light of the original brief. Do not repeat or lightly reword a search that already ran; the list of earlier searches is given. Keep the existing title.`;

function schema(platform: MobbinPlatformHint, sources: ResearchSource[]) {
  // Are.na searches always say "web", so it stays allowed even for an iOS-only brief.
  const platforms = platform === 'any' || sources.includes('arena') ? ['ios', 'web'] : [platform];
  return {
    type: 'object',
    additionalProperties: false,
    required: ['title', 'searches'],
    properties: {
      title: { type: 'string' },
      searches: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['source', 'query', 'platform', 'why'],
          properties: {
            source: { type: 'string', enum: sources },
            query: { type: 'string' },
            platform: { type: 'string', enum: platforms },
            why: { type: 'string' },
          },
        },
      },
    },
  };
}

export async function planBrief(
  brief: string,
  platform: MobbinPlatformHint,
  followUp?: { text: string; earlier: { query: string; platform: MobbinPlatform; source?: ResearchSource }[] },
  options: {
    sources?: ResearchSource[];
    feedback?: PastFeedback[];
    /** Pictures the brief is about (a note's marked area, or the item it was left on), as JPEG. */
    images?: { data: string; mediaType: 'image/jpeg' | 'image/png' }[];
  } = {},
): Promise<Plan> {
  const sources: ResearchSource[] = options.sources?.length ? options.sources : ['mobbin'];
  const allowed = `Sources allowed: ${sources.map((s) => (s === 'arena' ? 'Are.na' : 'Mobbin')).join(' and ')}.`;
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
        .map((e) => `- ${e.query} (${e.source === 'arena' ? 'Are.na' : `Mobbin, ${e.platform}`})`)
        .join('\n')}\n\nFollow-up from the designer:\n${followUp.text}`
    : `${choice}\n\nBrief:\n${brief}`;
  const contentWithFeedback = content + past;

  const response = await getClient().beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: schema(platform, sources) } },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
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
  const out = JSON.parse(text) as { title: string; searches: { source: string; query: string; platform: string; why: string }[] };

  const keyOf = (s: { source?: string; platform: string; query: string }) =>
    s.source === 'arena' ? `arena:${s.query.toLowerCase()}` : `${s.platform}:${s.query.toLowerCase()}`;
  const seen = new Set<string>((followUp?.earlier ?? []).map(keyOf));
  const searches = out.searches
    .map((s) => {
      const source: ResearchSource = s.source === 'arena' && sources.includes('arena') ? 'arena' : 'mobbin';
      return {
        source,
        query: s.query.trim().replace(/^["“]|["”]$/g, '').slice(0, 200),
        platform: (source === 'arena' ? 'web' : platform !== 'any' ? platform : s.platform === 'ios' ? 'ios' : 'web') as MobbinPlatform,
        why: s.why.trim().slice(0, 160),
      };
    })
    .filter((s) => (s.source === 'mobbin' ? sources.includes('mobbin') : true))
    .filter((s) => {
      const k = keyOf(s);
      if (!s.query || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, MAX_SEARCHES);
  if (!searches.length) throw new Error('Claude returned no searches');

  return { title: out.title.trim().replace(/[.。]+$/, '').slice(0, 80) || 'Untitled brief', searches };
}
