import { config, collection, singleton, fields } from '@keystatic/core';

export default config({
  // Defaults to local-filesystem editing so the site always builds. Set the
  // public flag NEXT_PUBLIC_KEYSTATIC_GITHUB=true (plus the three KEYSTATIC_*
  // GitHub App vars) on Vercel to switch to GitHub mode, where saving in the
  // admin commits to the repo and triggers a deploy. See SETUP-CMS.md.
  storage:
    process.env.NEXT_PUBLIC_KEYSTATIC_GITHUB === 'true'
      ? { kind: 'github', repo: 'aravian69/Aravian-Portfolio' }
      : { kind: 'local' },

  ui: {
    brand: { name: 'Aravian Portfolio' },
  },

  collections: {
    projects: collection({
      label: 'Projects',
      path: 'content/projects/*',
      format: { data: 'yaml' },
      slugField: 'title',
      columns: ['title', 'cat'],
      schema: {
        hidden: fields.checkbox({
          label: 'Hide from site',
          description: 'When on, this project is hidden from the public site (Work grid). It stays in the CMS so you can show it again anytime.',
          defaultValue: false,
        }),
        guidance: fields.checkbox({
          label: 'Guidance for production',
          description: 'Tick this if the piece is a reference / guide for production and not a finished, published work. The card shows a "Guidance" badge on its thumbnail so visitors can tell the two apart. Untick it when the final version is published.',
          defaultValue: false,
        }),
        title: fields.slug({
          name: { label: 'Title', validation: { isRequired: true } },
          slug: {
            label: 'ID (filename)',
            description: 'Unique id, e.g. mg27. Used as the filename.',
          },
        }),
        cat: fields.select({
          label: 'Category',
          options: [
            { label: 'VFX', value: 'vfx' },
            { label: 'Color Grading', value: 'color' },
            { label: 'Motion Graphics', value: 'motion' },
            { label: 'AI Video', value: 'ai' },
            { label: 'Video Editing', value: 'editing' },
            { label: 'Graphic Design', value: 'graphic' },
            { label: '3D', value: '3d' },
          ],
          defaultValue: 'motion',
        }),
        brand: fields.text({
          label: 'Brand / Client',
          description: 'The brand this was made for (e.g. Le Minerale). Powers the brand filter on the Work page. Leave blank for personal work.',
        }),
        ratio: fields.select({
          label: 'Orientation',
          options: [
            { label: 'Portrait (vertical)', value: 'portrait' },
            { label: 'Landscape (horizontal)', value: 'landscape' },
            { label: 'Square', value: 'square' },
          ],
          defaultValue: 'portrait',
        }),
        desc: fields.text({ label: 'Short description', description: 'e.g. "Motion Graphics 07"' }),
        thumbnailUpload: fields.image({
          label: 'Thumbnail — upload',
          description: 'Upload a thumbnail image directly here. If set, it is used instead of the URL below. Best way to set a custom grid image without touching Bunny.',
          directory: 'public/uploads/thumbnails',
          publicPath: '/uploads/thumbnails',
        }),
        thumbnail: fields.url({
          label: 'Thumbnail — URL (alternative)',
          description: 'Or paste an image URL (e.g. a Bunny .../thumbnail.jpg). Used only when no image is uploaded above. Bunny URLs here also power the hover preview.',
        }),
        // Pick the content type, then only the fields for that type appear.
        media: fields.conditional(
          fields.select({
            label: 'Content type',
            description: 'What this project shows when opened. Pick one and fill the fields that appear.',
            options: [
              { label: 'Normal video', value: 'video' },
              { label: 'Image gallery', value: 'gallery' },
              { label: 'Before / After comparison', value: 'comparison' },
            ],
            defaultValue: 'video',
          }),
          {
            video: fields.object({
              videoUrl: fields.url({
                label: 'Video URL',
                description: 'Bunny player link (or any embed). Plays in the modal.',
              }),
            }),
            gallery: fields.object({
              images: fields.array(
                fields.url({ label: 'Image URL' }),
                { label: 'Images', description: 'One or more frames. A single image is fine (the thumbnail also works on its own).', itemLabel: (p) => p.value || 'Image' }
              ),
            }),
            comparison: fields.object({
              beforeVideoUrl: fields.url({
                label: 'Before video (.mp4)',
                description:
                  'Raw / green-screen plate, or the ungraded (log) footage for a colour grade, as a DIRECT .mp4 link (Bunny → enable "MP4 Fallback"). For a grade, set the category to Color Grading and that filter appears on the Work page by itself.',
              }),
              afterVideoUrl: fields.url({
                label: 'After video (.mp4)',
                description: 'Final composite as a DIRECT .mp4 link, same length / size / fps as the Before video.',
              }),
            }),
          }
        ),
        tools: fields.text({ label: 'Tools used', description: 'Optional, e.g. "After Effects + Blender"' }),
        year: fields.integer({ label: 'Year', description: 'Optional' }),
      },
    }),
  },

  singletons: {
    home: singleton({
      label: 'Home page',
      path: 'content/home',
      format: { data: 'yaml' },
      schema: {
        showreelUrl: fields.url({
          label: 'Showreel video URL',
          description:
            'The video shown in the "Watch Showreel" popup. Paste a Bunny / YouTube / Vimeo embed (player) URL. Leave blank to use the automatic showreel below instead.',
        }),
        reelClips: fields.array(
          fields.relationship({ label: 'Project', collection: 'projects' }),
          {
            label: 'Automatic showreel clips',
            description:
              'Easier: use the visual Showreel Picker at /reel (thumbnails, hover to play, drag to reorder, preview). Used while the showreel URL above is blank: "Watch Showreel" plays about 3 seconds of each project here, in this order. Leave empty and the site picks ~10 varied clips for you. Only video projects hosted on Bunny can play.',
            itemLabel: (p) => p.value ?? 'Pick a project',
          }
        ),
      },
    }),

    work: singleton({
      label: 'Work page',
      path: 'content/work',
      format: { data: 'yaml' },
      schema: {
        hiddenCategories: fields.multiselect({
          label: 'Hide these filter buttons',
          description:
            'Tick a discipline to remove its filter button from the Work page. Categories with no projects are already hidden automatically, so you only need this to hide one that DOES have work.',
          options: [
            { label: 'VFX', value: 'vfx' },
            { label: 'Color Grading', value: 'color' },
            { label: 'Motion Graphics', value: 'motion' },
            { label: 'AI Video', value: 'ai' },
            { label: 'Video Editing', value: 'editing' },
            { label: 'Graphic Design', value: 'graphic' },
            { label: '3D', value: '3d' },
          ],
          defaultValue: [],
        }),
      },
    }),

    about: singleton({
      label: 'About page',
      path: 'content/about',
      format: { data: 'yaml' },
      schema: {
        portraitUrl: fields.url({
          label: 'Portrait image URL',
          description: 'Optional. A vertical photo works best. It appears faded into the right side of the page, behind your name.',
        }),
        skills: fields.text({
          label: 'Skills line (top-left)',
          defaultValue: 'VFX · Color Grading · Motion Graphics · AI Video · Graphic Design',
        }),
        clients: fields.text({
          label: 'Selected clients (top-right)',
          defaultValue: 'Le Minerale · Ichitan · Charm · Teh Celup Sosro · Amway · Tugu Insurance · Makuku · Mowilex',
        }),
        toolkit: fields.text({
          label: 'Toolkit (bottom-left)',
          defaultValue: 'After Effects · Blender · DaVinci Resolve · Photoshop',
        }),
        bio: fields.text({
          label: 'Bio paragraph (bottom-right)',
          multiline: true,
          defaultValue:
            'I craft visual stories that blur the line between reality and imagination. Every frame I touch is treated as art. Based in Jakarta, available for projects worldwide.',
        }),
      },
    }),

    contact: singleton({
      label: 'Contact page',
      path: 'content/contact',
      format: { data: 'yaml' },
      schema: {
        email: fields.text({
          label: 'Email',
          description: 'Shown as the big email link.',
          defaultValue: 'azizaravian@gmail.com',
        }),
        whatsapp: fields.text({
          label: 'WhatsApp number',
          description: 'Country code + number, digits only (e.g. 6281234567890). Leave blank to hide the WhatsApp button.',
          defaultValue: '',
        }),
        whatsappMessage: fields.text({
          label: 'WhatsApp starter message',
          description:
            'Pre-typed in the chat when someone taps WhatsApp on the Contact page (they can edit it before sending). The "Ask about this" button on a project writes its own message naming that project.',
          defaultValue: 'Hi Aziz, I saw your portfolio and I have a project in mind.',
        }),
        instagram: fields.text({
          label: 'Instagram handle',
          description: 'Without the @ (e.g. aziizaravian). Leave blank to hide the Instagram button.',
          defaultValue: 'aziizaravian',
        }),
        availabilityNote: fields.text({
          label: 'Availability note',
          description: 'The line next to the green dot.',
          defaultValue: 'Available for projects, usually replies within a day',
        }),
        location: fields.text({
          label: 'Location / timezone',
          defaultValue: 'Jakarta, Indonesia · GMT+7',
        }),
      },
    }),
  },
});
