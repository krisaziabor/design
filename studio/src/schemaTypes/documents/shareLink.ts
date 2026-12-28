/**
 * A one-time link to a single item or research page, made from the site (Share… in its menu).
 * The first browser to press View claims it and can see it for 24 hours; nobody
 * else can. Unopened links expire after 7 days. Only a hash of the link is stored, so
 * the link itself can't be recovered from here.
 */
export default {
  name: 'shareLink',
  title: 'Share link',
  type: 'document',
  readOnly: true,
  fields: [
    {name: 'item', title: 'Item', type: 'reference', to: [{type: 'elements'}], weak: true},
    {name: 'brief', title: 'Research', type: 'reference', to: [{type: 'mobbinBrief'}], weak: true},
    {name: 'withBrief', title: 'Includes the brief', type: 'boolean'},
    {name: 'tokenHash', title: 'Link hash', type: 'string', hidden: true},
    {name: 'createdAt', title: 'Created', type: 'datetime'},
    {name: 'expiresAt', title: 'Expires if unopened', type: 'datetime'},
    {name: 'openedAt', title: 'Opened', type: 'datetime'},
    {name: 'viewerHash', title: 'Viewer', type: 'string', hidden: true},
    {name: 'viewUntil', title: 'Viewable until', type: 'datetime'},
    {name: 'revokedAt', title: 'Revoked', type: 'datetime'},
  ],
  orderings: [{title: 'Newest', name: 'newest', by: [{field: 'createdAt', direction: 'desc'}]}],
  preview: {
    select: {title: 'item.fileName', research: 'brief.title', url: 'item.url', openedAt: 'openedAt', revokedAt: 'revokedAt', createdAt: 'createdAt'},
    prepare: ({title, research, url, openedAt, revokedAt, createdAt}: Record<string, string | undefined>) => ({
      title: title || research || url || 'Item',
      subtitle: revokedAt ? 'Revoked' : openedAt ? `Opened ${openedAt.slice(0, 10)}` : `Made ${createdAt?.slice(0, 10) ?? ''}`,
    }),
  },
}
