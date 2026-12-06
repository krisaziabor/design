/**
 * A Mobbin brief: a few sentences describing a design problem. Claude (in the web app)
 * turns it into several Mobbin searches; a scheduled Claude task on the personal Mac
 * runs them (scripts/mobbin-bridge.mjs), notes why each screen fits the brief, and
 * copies the screens into Sanity so they outlive Mobbin's 30-day image links.
 */
const STATUS = ['queued', 'running', 'done', 'failed', 'stopped']

export default {
  name: 'mobbinBrief',
  title: 'Mobbin brief',
  type: 'document',
  fields: [
    {name: 'title', title: 'Title', type: 'string'},
    {name: 'brief', title: 'Brief', type: 'text', rows: 5, validation: (Rule: any) => Rule.required()},
    {name: 'platform', title: 'Platform', type: 'string', options: {list: ['ios', 'web', 'any'], layout: 'radio'}},
    {name: 'summary', title: 'What was found', type: 'text', rows: 4},
    {name: 'pinned', title: 'Pinned', type: 'boolean', initialValue: false},
    {name: 'folder', title: 'Folder', type: 'reference', to: [{type: 'mobbinFolder'}]},
    {name: 'requestedAt', title: 'Requested', type: 'datetime'},
    {
      name: 'turns',
      title: 'Follow-ups',
      type: 'array',
      of: [
        {
          type: 'object',
          name: 'mobbinTurn',
          fields: [
            {name: 'text', type: 'text', rows: 3},
            {name: 'at', type: 'datetime'},
          ],
          preview: {select: {title: 'text'}},
        },
      ],
    },
    {
      name: 'events',
      title: 'Activity',
      type: 'array',
      of: [
        {
          type: 'object',
          name: 'mobbinEvent',
          fields: [
            {name: 'at', type: 'datetime'},
            {name: 'text', type: 'string'},
            {name: 'searchKey', type: 'string'},
          ],
          preview: {select: {title: 'text', subtitle: 'at'}},
        },
      ],
    },
    {
      name: 'searches',
      title: 'Searches',
      type: 'array',
      of: [
        {
          type: 'object',
          name: 'mobbinSearch',
          fields: [
            {name: 'query', type: 'string'},
            {name: 'platform', type: 'string', options: {list: ['ios', 'web']}},
            {name: 'why', title: 'Why', type: 'string'},
            {name: 'turnKey', title: 'Follow-up', type: 'string'},
            {name: 'status', type: 'string', options: {list: STATUS}},
            {name: 'stage', type: 'string', options: {list: ['searching', 'reviewing', 'saving']}},
            {name: 'found', type: 'number'},
            {name: 'kept', type: 'number'},
            {name: 'skipped', type: 'number'},
            {name: 'error', type: 'string'},
            {name: 'requestedAt', type: 'datetime'},
            {name: 'startedAt', type: 'datetime'},
            {name: 'completedAt', type: 'datetime'},
          ],
          preview: {select: {title: 'query', subtitle: 'status'}},
        },
      ],
    },
    {
      name: 'results',
      title: 'Results',
      type: 'array',
      of: [
        {
          type: 'object',
          name: 'mobbinResult',
          fields: [
            {name: 'searchKey', type: 'string'},
            {name: 'mobbinId', type: 'string'},
            {name: 'appName', type: 'string'},
            {name: 'platform', type: 'string'},
            {name: 'mobbinUrl', type: 'url'},
            {name: 'note', title: 'Why it fits', type: 'string'},
            {name: 'image', type: 'image'},
            {name: 'savedElement', type: 'reference', to: [{type: 'elements'}], weak: true},
          ],
          preview: {select: {title: 'appName', subtitle: 'note', media: 'image'}},
        },
      ],
    },
  ],
  preview: {select: {title: 'title', subtitle: 'brief'}},
}
