export default {
  name: 'elements',
  title: 'Elements',
  type: 'document',
  fields: [
    {
      name: 'fileName',
      title: 'File Name',
      type: 'string',
      validation: Rule => Rule.required()
    },
    {
      name: 'fileType',
      title: 'File Type',
      type: 'string',
      validation: Rule => Rule.required()
    },
    {
      name: 'eagleId',
      title: 'Eagle ID',
      type: 'string',
      description: 'ID of the element in Eagle',
      validation: Rule => Rule.required()
    },
    {
      name: 'thumbnail',
      title: 'Thumbnail',
      type: 'image',
      description: 'Thumbnail preview of the element'
    },
    {
      name: 'file',
      title: 'File (PDF or other)',
      type: 'file',
      options: {
        accept: 'application/pdf'
      },
      description: 'Upload a PDF or other file type here.'
    },
    {
      name: 'image',
      title: 'Image',
      type: 'image',
      options: {
        hotspot: true
      },
      description: 'Upload an image here (JPG, PNG, etc.)'
    },
    {
      name: 'fileUploaded',
      title: 'File Uploaded',
      type: 'boolean',
      description: 'Indicates if the file has been uploaded to Sanity',
      initialValue: false
    },
    {
      name: 'colors',
      title: 'Colors',
      type: 'array',
      of: [{ type: 'string' }],
      description: 'Extracted colors from the design'
    },
    {
      name: 'url',
      title: 'URL',
      type: 'string',
      description: 'URL of the element in Eagle'
    },
    {
      name: 'libraryType',
      title: 'Type',
      type: 'reference',
      to: [{ type: 'libraryType' }],
      description: 'Exactly one. See the Dictionary for definitions.',
    },
    {
      name: 'collections',
      title: 'Collections',
      type: 'array',
      of: [{ type: 'reference', to: [{ type: 'collection' }] }],
    },
    {
      name: 'section',
      title: 'Section',
      type: 'string',
      options: { list: [{ title: 'Library', value: 'library' }, { title: 'Resources', value: 'resources' }], layout: 'radio' },
      initialValue: 'library',
    },
    {
      name: 'resourceGroup',
      title: 'Resources group',
      type: 'string',
      options: { list: ['Galleries', 'Tools', 'Reading', 'Learning', 'References', 'Docs'] },
      hidden: ({ parent }: any) => parent?.section !== 'resources',
    },
    {
      name: 'mainCategory',
      title: 'Main Category',
      type: 'reference',
      to: [{ type: 'category' }],
      validation: Rule => Rule.required()
    },
    {
      name: 'caption',
      title: 'Caption',
      type: 'string',
      description: 'Caption of the element'
    },
    {
      name: 'look',
      title: 'How it looks',
      type: 'text',
      rows: 3,
      description: 'Written by Claude from the picture (or a video’s frames), so searching finds it. Can be corrected; it’s only written again if the picture changes.',
    },
    { name: 'lookOf', title: 'Described from', type: 'string', readOnly: true, hidden: true },
    { name: 'lookFrames', title: 'Frames described', type: 'number', readOnly: true, hidden: true },
    { name: 'lookAt', title: 'Described', type: 'datetime', readOnly: true, hidden: true },
    {
      name: 'links',
      title: 'More links',
      type: 'array',
      of: [{ type: 'url' }],
      description: 'Other places to find it, beside the main source link: the case study, the designer’s site, a thread about it.',
      validation: (Rule) => Rule.max(12),
    },
    {
      name: 'reducedTo',
      title: 'Saved at a smaller size',
      type: 'number',
      description: 'Set when the source has a sharper video than the one saved here: the saved copy’s short side in pixels (720 for 720p).',
    },
    {
      name: 'onSignIn',
      title: 'Show on the sign-in page',
      type: 'boolean',
      description: 'Anyone can see its picture there, or watch it if it’s a video.',
    },
    {
      name: 'signInPlace',
      title: 'Place on the sign-in page',
      type: 'object',
      description: 'Set by arranging the page on the site.',
      readOnly: true,
      hidden: ({ document }) => !document?.onSignIn,
      fields: [
        { name: 'column', title: 'Column', type: 'number' },
        { name: 'row', title: 'Row', type: 'number' },
      ],
    },
    {
      name: 'stackOrder',
      title: 'Place in its stack',
      type: 'number',
      description: 'Items from the same source show as one stack. 0 is the cover; set by arranging the stack on the site.',
    },
    {
      name: 'creator',
      title: 'Creator',
      type: 'object',
      description: 'Who made it: the account behind an X video, a YouTube channel, an article’s author. Filled in from the link when saved.',
      fields: [
        { name: 'name', title: 'Name', type: 'string' },
        { name: 'handle', title: 'Handle', type: 'string', description: 'With the @' },
        { name: 'url', title: 'Profile link', type: 'url' },
      ],
    },
    {
      name: 'claudeNote',
      title: 'Claude’s note',
      type: 'text',
      rows: 3,
      description: 'What Claude wrote about this element when it was added (why it was filed this way, or why it fits a Mobbin brief)'
    },
    {
      name: 'tags',
      title: 'Tags',
      type: 'array',
      of: [{ type: 'string' }],
      options: {
        layout: 'tags'
      }
    },
    {
      name: 'subCategories',
      title: 'Subcategories',
      type: 'array',
      of: [{ type: 'reference', to: [{ type: 'subcategory' }] }]
    },
    {
      name: 'connectedProjects',
      title: 'Connected Projects',
      type: 'array',
      of: [{ type: 'reference', to: [{ type: 'project' }] }]
    },
    {
      name: 'comments',
      title: 'Comments',
      type: 'array',
      of: [{ type: 'comment' }]
    },
    {
      name: 'dateAdded',
      title: 'Date Added',
      type: 'datetime',
      validation: Rule => Rule.required()
    },
    {
      name: 'dateUpdated',
      title: 'Date Updated',
      type: 'datetime',
      validation: Rule => Rule.required()
    }
  ],
  preview: {
    select: {
      title: 'fileName',
      subtitle: 'fileType',
      media: 'file'
    }
  }
}