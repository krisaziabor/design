/**
 * A library Type: exactly one per item. The definition fields drive the hover cards
 * and the Dictionary page in the app, so editing them here updates the site.
 */
export default {
  name: 'libraryType',
  title: 'Type',
  type: 'document',
  fields: [
    {name: 'name', title: 'Name', type: 'string', validation: (Rule: any) => Rule.required()},
    {name: 'slug', title: 'Slug', type: 'slug', options: {source: 'name'}, validation: (Rule: any) => Rule.required()},
    {name: 'order', title: 'Order', type: 'number', description: 'Position in filters and the Dictionary'},
    {name: 'summary', title: 'Summary', type: 'string', description: 'One line, shown on hover'},
    {name: 'unit', title: 'Unit', type: 'string', description: 'What one item of this Type is'},
    {name: 'verb', title: 'Someone…', type: 'string', description: 'visits / operates / looks at…'},
    {name: 'referenceFor', title: 'You’d reference it for', type: 'text', rows: 2},
    {name: 'examples', title: 'Examples', type: 'array', of: [{type: 'string'}]},
  ],
  orderings: [{title: 'Order', name: 'order', by: [{field: 'order', direction: 'asc'}]}],
  preview: {select: {title: 'name', subtitle: 'summary'}},
}
