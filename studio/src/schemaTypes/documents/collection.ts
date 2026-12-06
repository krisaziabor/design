/** A Collection: any number per item. Themes, or the projects an item was saved for. */
export default {
  name: 'collection',
  title: 'Collection',
  type: 'document',
  fields: [
    {name: 'name', title: 'Name', type: 'string', validation: (Rule: any) => Rule.required()},
    {name: 'slug', title: 'Slug', type: 'slug', options: {source: 'name'}, validation: (Rule: any) => Rule.required()},
    {name: 'description', title: 'Description', type: 'text', rows: 2},
    {
      name: 'kind',
      title: 'Kind',
      type: 'string',
      options: {list: [{title: 'Theme', value: 'theme'}, {title: 'Project', value: 'project'}], layout: 'radio'},
      initialValue: 'theme',
    },
  ],
  preview: {select: {title: 'name', subtitle: 'description'}},
}
