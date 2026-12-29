/** What every collection page has in common. One document, `collectionPages`, edited on the site. */
export const collectionPages = {
  name: 'collectionPages',
  title: 'Collection pages',
  type: 'document',
  fields: [
    {
      name: 'layout',
      title: 'Designs and resources',
      type: 'string',
      options: {
        list: [
          {title: 'Together: designs, then resources', value: 'together'},
          {title: 'Tabs', value: 'tabs'},
          {title: 'Mixed in one grid', value: 'mixed'},
        ],
        layout: 'radio',
      },
    },
    {name: 'footer', title: 'Footer', type: 'text', rows: 4, description: 'At the foot of every shared collection.'},
  ],
  preview: {prepare: () => ({title: 'Collection pages'})},
}
