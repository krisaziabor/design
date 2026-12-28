/**
 * A research brief (shown on /research; the type keeps its original name): a few
 * sentences describing a design problem. Claude (in the web app) turns it into searches
 * in the library and on Mobbin, Are.na and/or museum collections. Mobbin searches run in a scheduled Claude task
 * (scripts/mobbin-bridge.mjs); the others run on the site (app/lib/research-run.ts).
 * Kept results are copied into Sanity so they outlive the sources' image links.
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
    {
      name: 'sources',
      title: 'Sources',
      description: 'Where Claude may search for this brief',
      type: 'array',
      of: [{type: 'string'}],
      options: {list: [{title: 'Library', value: 'library'}, {title: 'Mobbin', value: 'mobbin'}, {title: 'Are.na', value: 'arena'}, {title: 'Museums', value: 'museum'}]},
    },
    {
      name: 'fromNotes',
      title: 'Started from',
      description: 'The library items or notes this brief came from, so Go further can look at their pictures again',
      type: 'array',
      of: [
        {
          type: 'object',
          name: 'mobbinNote',
          fields: [
            {name: 'itemId', title: 'Item', type: 'string'},
            {name: 'noteKey', title: 'Note', description: 'Empty when it started from the item itself', type: 'string'},
            {name: 'snapshot', title: 'Marked area', type: 'image'},
          ],
          preview: {select: {title: 'itemId'}},
        },
      ],
    },
    {
      name: 'feedback',
      title: 'Feedback',
      type: 'array',
      of: [
        {
          type: 'object',
          name: 'mobbinFeedback',
          fields: [
            {name: 'turnKey', title: 'Follow-up', type: 'string'},
            {name: 'rating', type: 'string', options: {list: ['good', 'mixed', 'poor']}},
            {name: 'text', type: 'text', rows: 2},
            {name: 'at', type: 'datetime'},
          ],
          preview: {select: {title: 'rating', subtitle: 'text'}},
        },
      ],
    },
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
            {name: 'source', type: 'string', options: {list: ['library', 'mobbin', 'arena', 'museum']}},
            {name: 'query', type: 'string'},
            {name: 'platform', type: 'string', options: {list: ['ios', 'web']}},
            {name: 'why', title: 'Why', type: 'string'},
            {name: 'trait', title: 'Trait', description: 'Go further: the one thing about the reference this follows', type: 'string'},
            {name: 'leap', title: 'Leap into another field', type: 'boolean'},
            {name: 'turnKey', title: 'Follow-up', type: 'string'},
            {name: 'status', type: 'string', options: {list: STATUS}},
            {name: 'stage', type: 'string', options: {list: ['searching', 'reviewing', 'saving']}},
            {name: 'found', type: 'number'},
            {name: 'kept', type: 'number'},
            {name: 'skipped', type: 'number'},
            {name: 'takeaway', title: 'What the library covers', type: 'text', rows: 3},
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
            {name: 'source', type: 'string', options: {list: ['library', 'mobbin', 'arena', 'museum']}},
            {name: 'mobbinId', title: 'Source id', type: 'string'},
            {name: 'sourceUrl', title: 'Original link', type: 'url'},
            {name: 'context', title: 'Found in', type: 'string'},
            {name: 'maker', title: 'Made by', type: 'string'},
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
