/**
 * Something saved with the Chrome extension, waiting in Review on the site. Adding it
 * there turns it into an Element and removes this. Changed on the site, not here.
 */
export default {
  name: 'capture',
  title: 'Waiting for review',
  type: 'document',
  readOnly: true,
  fields: [
    {name: 'title', title: 'Title', type: 'string'},
    {name: 'kind', title: 'Kind', type: 'string', options: {list: ['page', 'section', 'picture', 'video', 'link']}},
    {name: 'url', title: 'Page', type: 'url'},
    {name: 'image', title: 'Picture', type: 'image', description: 'The picture itself, a screenshot, a video’s cover, or a link’s preview image'},
    {name: 'file', title: 'Video', type: 'file'},
    {name: 'description', title: 'Description', type: 'text', rows: 3},
    {name: 'siteName', title: 'Site', type: 'string'},
    {
      name: 'creator',
      title: 'Creator',
      type: 'object',
      fields: [
        {name: 'name', title: 'Name', type: 'string'},
        {name: 'handle', title: 'Handle', type: 'string'},
        {name: 'url', title: 'Profile link', type: 'url'},
      ],
    },
    {name: 'mediaUrl', title: 'Original picture, video or preview image', type: 'url'},
    {name: 'posterUrl', title: 'Video cover', type: 'url'},
    {name: 'linked', title: 'Links to another page than the one it was picked on', type: 'boolean'},
    {name: 'original', title: 'Has the original picture', type: 'boolean'},
    {name: 'missed', title: 'The original couldn’t be copied', type: 'boolean'},
    {name: 'reducedTo', title: 'Saved at a smaller size', type: 'number'},
    {name: 'status', title: 'Status', type: 'string', options: {list: ['filing', 'ready']}},
    {
      name: 'filingFailed',
      title: 'Why Claude couldn’t file it',
      type: 'string',
      options: {
        list: [
          {title: 'Out of credit', value: 'credit'},
          {title: 'Spending limit reached', value: 'limit'},
          {title: 'Busy or unreachable', value: 'busy'},
          {title: 'Declined', value: 'declined'},
          {title: 'Something went wrong', value: 'other'},
        ],
      },
    },
    {name: 'section', title: 'Section', type: 'string'},
    // Plain ids, not references, so a Type or Collection can still be deleted while something waits.
    {name: 'typeId', title: 'Type', type: 'string'},
    {name: 'resourceGroup', title: 'Resources group', type: 'string'},
    {name: 'collectionIds', title: 'Collections', type: 'array', of: [{type: 'string'}]},
    {name: 'reason', title: 'Claude’s note', type: 'text', rows: 3},
    {name: 'note', title: 'Note', type: 'text', rows: 3},
    {name: 'touched', title: 'Edited by hand', type: 'boolean'},
    {name: 'capturedAt', title: 'Saved', type: 'datetime'},
    {name: 'filingSince', title: 'Filing since', type: 'datetime'},
    {name: 'removedAt', title: 'Removed', type: 'datetime', description: 'Deleted for good a day after this'},
  ],
  orderings: [{title: 'Newest', name: 'newest', by: [{field: 'capturedAt', direction: 'desc'}]}],
  preview: {select: {title: 'title', subtitle: 'url', media: 'image'}},
}
