/**
 * Someone with a share link asking to see it for longer, or again. It belongs to the browser
 * it was sent from; approving it (in Review on the site) lets that browser in for another 24
 * hours. Answer it on the site, not here.
 */
export default {
  name: 'shareRequest',
  title: 'Access request',
  type: 'document',
  readOnly: true,
  fields: [
    {name: 'share', title: 'Link', type: 'reference', to: [{type: 'shareLink'}], weak: true},
    {name: 'name', title: 'Name', type: 'string'},
    {name: 'note', title: 'What it’s for', type: 'text', rows: 2},
    {name: 'status', title: 'Status', type: 'string', options: {list: ['pending', 'approved', 'declined']}},
    {name: 'askedAt', title: 'Asked', type: 'datetime'},
    {name: 'decidedAt', title: 'Answered', type: 'datetime'},
    {name: 'openedAt', title: 'Opened again', type: 'datetime'},
    {name: 'viewUntil', title: 'Viewable until', type: 'datetime'},
    {name: 'viewerHash', title: 'Viewer', type: 'string', hidden: true},
  ],
  orderings: [{title: 'Newest', name: 'newest', by: [{field: 'askedAt', direction: 'desc'}]}],
  preview: {select: {title: 'name', subtitle: 'status'}},
}
