/** A Collection: any number per item. Themes, or the projects an item was saved for. */
export default {
  name: 'collection',
  title: 'Collection',
  type: 'document',
  fields: [
    {name: 'name', title: 'Name', type: 'string', validation: (Rule: any) => Rule.required()},
    {name: 'slug', title: 'Slug', type: 'slug', options: {source: 'name'}, validation: (Rule: any) => Rule.required()},
    {name: 'description', title: 'Description', type: 'text', rows: 2, description: 'Private. Never shown on a shared page.'},
    {
      name: 'kind',
      title: 'Kind',
      type: 'string',
      options: {list: [{title: 'Theme', value: 'theme'}, {title: 'Project', value: 'project'}], layout: 'radio'},
      initialValue: 'theme',
    },
    {
      name: 'intro',
      title: 'Introduction',
      type: 'array',
      description: 'Shown on the collection page and to anyone it’s shared with. Easiest to write on the site.',
      of: [
        {
          type: 'block',
          styles: [{title: 'Normal', value: 'normal'}],
          lists: [],
          marks: {
            decorators: [],
            annotations: [
              {
                // An id rather than a reference, so an item can still be deleted; the link then reads as plain words.
                name: 'itemLink',
                title: 'Link to an item',
                type: 'object',
                fields: [{name: 'itemId', title: 'Item ID', type: 'string'}],
              },
            ],
          },
        },
      ],
    },
    {name: 'welcome', title: 'Welcome message', type: 'text', rows: 2, description: 'The first thing a visitor reads.'},
    {
      name: 'order',
      title: 'Order',
      type: 'array',
      of: [{type: 'string'}],
      readOnly: true,
      description: 'Item ids, in the order they were arranged in on the site. Empty: newest first.',
    },
    {
      name: 'share',
      title: 'Share link',
      type: 'object',
      readOnly: true,
      description: 'Set while the collection has a link. The link itself is made from this and the site’s own secret, so it can’t be read here.',
      fields: [
        {name: 'nonce', title: 'Nonce', type: 'string'},
        {name: 'tokenHash', title: 'Token hash', type: 'string'},
        {name: 'createdAt', title: 'Made', type: 'datetime'},
      ],
    },
  ],
  preview: {select: {title: 'name', subtitle: 'description'}},
}
