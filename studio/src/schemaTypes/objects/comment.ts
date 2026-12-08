/**
 * A note on an element: text, an area of the image (or of a paused video frame, with its
 * time), colors picked from it, or any mix. The site writes these; Studio shows them.
 */
export default {
  name: 'comment',
  title: 'Comment',
  type: 'object',
  fields: [
    {
      name: 'text',
      title: 'Text',
      type: 'text',
      description: 'Optional when the note has an area or colors.',
    },
    {
      name: 'region',
      title: 'Area',
      type: 'object',
      description: 'A box on the media, as fractions (0–1) of its width and height.',
      fields: [
        {name: 'x', type: 'number'},
        {name: 'y', type: 'number'},
        {name: 'w', type: 'number'},
        {name: 'h', type: 'number'},
      ],
    },
    {
      name: 'time',
      title: 'Video time (seconds)',
      type: 'number',
    },
    {
      name: 'colors',
      title: 'Colors',
      type: 'array',
      of: [{type: 'string'}],
      description: 'Hex colors picked from the media.',
    },
    {
      name: 'snapshot',
      title: 'Snapshot',
      type: 'image',
      description: 'The marked area, cropped when the note was left.',
    },
    {
      name: 'dateAdded',
      title: 'Date Added',
      type: 'datetime',
      validation: (Rule: any) => Rule.required(),
    },
    {
      name: 'dateEdited',
      title: 'Date Edited',
      type: 'datetime',
    },
    {
      name: 'parentElement',
      title: 'Parent Element',
      type: 'reference',
      to: [{type: 'elements'}],
    },
  ],
  preview: {
    select: {title: 'text', media: 'snapshot', colors: 'colors'},
    prepare: ({title, media, colors}: {title?: string; media?: unknown; colors?: string[]}) => ({
      title: title || (colors?.length ? colors.join(' ') : 'Marked area'),
      media,
    }),
  },
}
