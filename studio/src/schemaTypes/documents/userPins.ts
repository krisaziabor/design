export default {
  name: 'userPins',
  title: 'User Pins',
  type: 'document',
  __experimental_omnisearch_visibility: false,
  fields: [
    {
      name: 'userId',
      title: 'User ID',
      type: 'string',
      description: 'Clerk user ID',
      readOnly: true,
    },
    {
      name: 'pinnedIds',
      title: 'Pinned Element IDs',
      type: 'array',
      of: [{ type: 'string' }],
      description: 'Up to 5 element IDs pinned to the top of the gallery',
      validation: (Rule: any) => Rule.max(5),
    },
  ],
}
