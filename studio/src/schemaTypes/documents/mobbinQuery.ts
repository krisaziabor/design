/**
 * A Mobbin search. Queued from the website, run by a scheduled Claude task on the
 * personal Mac (scripts/mobbin-bridge.mjs), results copied into Sanity so they outlive
 * Mobbin's 30-day image links.
 */
export default {
  name: 'mobbinQuery',
  title: 'Mobbin search',
  type: 'document',
  fields: [
    {name: 'query', title: 'Query', type: 'string', validation: (Rule: any) => Rule.required()},
    {name: 'platform', title: 'Platform', type: 'string', options: {list: ['ios', 'web'], layout: 'radio'}},
    {
      name: 'status',
      title: 'Status',
      type: 'string',
      options: {list: ['queued', 'running', 'done', 'failed']},
      initialValue: 'queued',
    },
    {name: 'error', title: 'Error', type: 'string'},
    {name: 'pinned', title: 'Pinned', type: 'boolean', initialValue: false},
    {name: 'folder', title: 'Folder', type: 'reference', to: [{type: 'mobbinFolder'}]},
    {name: 'requestedAt', title: 'Requested', type: 'datetime'},
    {name: 'startedAt', title: 'Started', type: 'datetime'},
    {name: 'completedAt', title: 'Completed', type: 'datetime'},
    {name: 'openedAt', title: 'Last opened', type: 'datetime'},
    {
      name: 'results',
      title: 'Results',
      type: 'array',
      of: [
        {
          type: 'object',
          name: 'mobbinResult',
          fields: [
            {name: 'mobbinId', type: 'string'},
            {name: 'appName', type: 'string'},
            {name: 'platform', type: 'string'},
            {name: 'mobbinUrl', type: 'url'},
            {name: 'image', type: 'image'},
            {name: 'savedElement', type: 'reference', to: [{type: 'elements'}], weak: true},
          ],
          preview: {select: {title: 'appName', media: 'image'}},
        },
      ],
    },
  ],
  preview: {select: {title: 'query', subtitle: 'status'}},
}
