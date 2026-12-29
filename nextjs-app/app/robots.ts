import type { MetadataRoute } from 'next';

/** Apps that show a preview of a pasted link, and check here before they do. */
const PREVIEWS = ['Twitterbot', 'facebookexternalhit', 'LinkedInBot', 'Slackbot', 'Slackbot-LinkExpanding', 'Discordbot', 'TelegramBot', 'WhatsApp'];

/** Nothing here is for search engines. A pasted link may show its title and the sign-in page's designs, never what it holds. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: PREVIEWS, allow: ['/$', '/signin$', '/s/', '/opengraph-image.jpg'], disallow: ['/', '/s/*/media/'] },
      { userAgent: '*', disallow: '/' },
    ],
  };
}
