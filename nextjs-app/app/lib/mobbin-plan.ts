import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import type { MobbinPlatform, MobbinPlatformHint } from './mobbin-types';

/**
 * Turns a design brief (a few sentences about a problem) into a handful of Mobbin
 * screen searches. Mobbin's search works best on one plain-language screen at a time,
 * so a brief that touches several moments of a flow becomes several searches.
 */

const MODEL = 'claude-opus-5-5';
export const MAX_SEARCHES = 6;

export type PlannedSearch = { query: string; platform: MobbinPlatform; why: string };
export type Plan = { title: string; searches: PlannedSearch[] };

export class PlanRefusedError extends Error {}

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

const SYSTEM = `You help a product designer find reference screens on Mobbin, a library of real app and website screenshots.

The designer writes a brief: a few sentences about a design problem they are working on. Your job is to turn it into a small set of Mobbin searches whose results, together, give them the references they need.

How Mobbin search works:
- Each search describes ONE screen in plain language: what kind of screen it is ("paywall", "settings screen", "empty state for a task list"), plus the kind of app when that matters ("banking app", "fitness app").
- Add a state or UI element only when the brief depends on it ("checkout page with promo code field", "error state after a failed payment"). Each extra detail narrows the results.
- Name a specific app only if the brief names it ("Linear issue view").
- Never combine two screens or intents in one search: split them.
- No vague style words ("modern", "clean", "minimal", "beautiful"). No platform words (iOS, web, mobile, desktop): platform is a separate field.
- Keep each query under about 12 words.

Planning:
- Read the brief for the distinct moments, screens or patterns it involves, and the problem underneath them. Cover the parts that matter most to the problem; skip incidental ones.
- Prefer searches for analogous patterns in other domains when the brief's exact domain is niche and the pattern is what matters (e.g. "multi-step onboarding with progress indicator" rather than a niche industry name).
- Usually 2 to 4 searches; up to ${MAX_SEARCHES} for a brief that spans a long flow; 1 if the brief is really one screen.
- Platform: use the designer's choice when they give one. If they leave it open, pick per search the platform where the best examples of that screen are likely to be (most consumer flows: ios; dense tools, dashboards, admin and marketing pages: web). You may split one screen across both platforms when both would genuinely help.
- "why": one short phrase (under 14 words) saying which part of the brief this search answers, in the designer's terms.

Title: a short name for the brief (2 to 6 words), like a project folder name. No quotes or trailing punctuation.

Follow-ups: sometimes the designer adds a follow-up message to a brief that has already been searched. Then plan only the NEW searches the follow-up asks for (usually 1 to 3), reading it in the light of the original brief. Do not repeat or lightly reword a search that already ran; the list of earlier searches is given. Keep the existing title.`;

function schema(platform: MobbinPlatformHint) {
  const platforms = platform === 'any' ? ['ios', 'web'] : [platform];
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
          required: ['query', 'platform', 'why'],
          properties: {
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
  followUp?: { text: string; earlier: { query: string; platform: MobbinPlatform }[] },
): Promise<Plan> {
  const choice =
    platform === 'any' ? 'Platform: left open; choose per search.' : `Platform: ${platform === 'ios' ? 'iOS' : 'web'} only.`;
  const content = followUp
    ? `${choice}\n\nOriginal brief:\n${brief}\n\nSearches already run:\n${followUp.earlier
        .map((e) => `- ${e.query} (${e.platform})`)
        .join('\n')}\n\nFollow-up from the designer:\n${followUp.text}`
    : `${choice}\n\nBrief:\n${brief}`;

  const response = await getClient().beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: schema(platform) } },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content }],
  });

  if (response.stop_reason === 'refusal') throw new PlanRefusedError('Claude declined to plan this brief');
  const text = response.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')?.text;
  if (!text) throw new Error('No plan returned');
  const out = JSON.parse(text) as { title: string; searches: { query: string; platform: string; why: string }[] };

  const seen = new Set<string>((followUp?.earlier ?? []).map((e) => `${e.platform}:${e.query.toLowerCase()}`));
  const searches = out.searches
    .map((s) => ({
      query: s.query.trim().replace(/^["“]|["”]$/g, '').slice(0, 200),
      platform: (s.platform === 'ios' ? 'ios' : 'web') as MobbinPlatform,
      why: s.why.trim().slice(0, 160),
    }))
    .filter((s) => {
      const k = `${s.platform}:${s.query.toLowerCase()}`;
      if (!s.query || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, MAX_SEARCHES);
  if (!searches.length) throw new Error('Claude returned no searches');

  return { title: out.title.trim().replace(/[.。]+$/, '').slice(0, 80) || 'Untitled brief', searches };
}
