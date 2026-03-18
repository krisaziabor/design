export default {
  name: 'arenaSimilarity',
  title: 'Are.na Similarity',
  type: 'document',
  __experimental_omnisearch_visibility: false,
  fields: [
    {
      name: 'domainKey',
      title: 'Domain Key',
      type: 'string',
      validation: (Rule: any) => Rule.required(),
      readOnly: true,
    },
    {
      name: 'displayDomain',
      title: 'Display Domain',
      type: 'string',
    },
    {
      name: 'sourceUrls',
      title: 'Source URLs',
      type: 'array',
      of: [{ type: 'string' }],
    },
    {
      name: 'status',
      title: 'Status',
      type: 'string',
      options: {
        list: ['idle', 'queued', 'processing', 'complete', 'failed'],
      },
      initialValue: 'idle',
    },
    {
      name: 'watchList',
      title: 'Watch List',
      type: 'boolean',
      initialValue: false,
    },
    {
      name: 'blocks',
      title: 'Blocks',
      type: 'array',
      of: [
        {
          type: 'object',
          fields: [
            { name: 'id', type: 'number', title: 'Block ID' },
            { name: 'title', type: 'string', title: 'Title' },
            { name: 'sourceUrl', type: 'string', title: 'Source URL' },
          ],
        },
      ],
    },
    {
      name: 'channels',
      title: 'Channels',
      type: 'array',
      of: [
        {
          type: 'object',
          fields: [
            { name: 'slug', type: 'string', title: 'Slug' },
            { name: 'title', type: 'string', title: 'Title' },
            { name: 'matchCount', type: 'number', title: 'Match Count' },
          ],
        },
      ],
    },
    {
      name: 'rankedSites',
      title: 'Ranked Sites',
      type: 'array',
      of: [
        {
          type: 'object',
          fields: [
            { name: 'url', type: 'string', title: 'URL' },
            { name: 'host', type: 'string', title: 'Host' },
            { name: 'count', type: 'number', title: 'Count' },
            { name: 'inexact', type: 'boolean', title: 'Inexact' },
          ],
        },
      ],
    },
    {
      name: 'job',
      title: 'Job State',
      type: 'object',
      fields: [],
    },
    {
      name: 'computedAt',
      title: 'Computed At',
      type: 'datetime',
    },
    {
      name: 'lastRunAt',
      title: 'Last Run At',
      type: 'datetime',
    },
    {
      name: 'lastError',
      title: 'Last Error',
      type: 'text',
    },
  ],
}
