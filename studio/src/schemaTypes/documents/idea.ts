/** A note left from the site for later: a feature, a fix, some polish. */
export default {
  name: 'idea',
  title: 'Idea',
  type: 'document',
  fields: [
    {name: 'text', title: 'Text', type: 'text', rows: 4, validation: (Rule: any) => Rule.required()},
    {
      name: 'kind',
      title: 'Kind',
      type: 'string',
      options: {list: ['feature', 'fix', 'polish'], layout: 'radio'},
      initialValue: 'feature',
    },
    {name: 'page', title: 'Page', type: 'string', description: 'Where it was written'},
    {name: 'status', title: 'Status', type: 'string', options: {list: [{title: 'Open', value: 'open'}, {title: 'In progress', value: 'doing'}, {title: 'Done', value: 'done'}], layout: 'radio'}, initialValue: 'open'},
    {name: 'createdAt', title: 'Created', type: 'datetime'},
    {name: 'doneAt', title: 'Done', type: 'datetime'},
  ],
  orderings: [{title: 'Newest', name: 'newest', by: [{field: 'createdAt', direction: 'desc'}]}],
  preview: {select: {title: 'text', subtitle: 'status'}},
}
