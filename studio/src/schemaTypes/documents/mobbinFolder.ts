/** A folder for Mobbin searches. */
export default {
  name: 'mobbinFolder',
  title: 'Mobbin folder',
  type: 'document',
  fields: [{name: 'name', title: 'Name', type: 'string', validation: (Rule: any) => Rule.required()}],
}
