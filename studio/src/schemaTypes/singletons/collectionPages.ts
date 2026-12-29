/** What every collection page has in common. One document, `collectionPages`, edited on the site. */
export const collectionPages = {
  name: 'collectionPages',
  title: 'Collection pages',
  type: 'document',
  fields: [
    {name: 'letter', title: 'Letter', type: 'text', rows: 4, description: 'Above the signature, at the top of every shared collection.'},
  ],
  preview: {prepare: () => ({title: 'Collection pages'})},
}
