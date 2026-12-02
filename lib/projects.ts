/**
 * lib/projects.ts — portfolio content types & categories (client-safe)
 *
 * Projects are managed in the Keystatic CMS (admin at /keystatic); each is a
 * YAML file in content/projects/. Reading them happens server-side in
 * lib/projects.server.ts (getProjects) — kept separate so this module, which
 * client components import for types and CATEGORIES, never pulls in Node fs.
 */

export type Category = 'vfx' | 'color' | 'motion' | 'ai' | 'editing' | 'graphic' | '3d';
export type Ratio    = 'portrait' | 'landscape' | 'square';
export type FilterId = Category | 'all';

export interface Project {
  id:        string;
  title:     string;
  desc?:     string;
  cat:       Category;
  /** Brand/client this was made for; powers the Work-page brand filter. */
  brand?:    string;
  ratio:     Ratio;
  videoUrl?: string;
  /** Direct .mp4 of the raw/before plate. When set with afterVideoUrl, the modal shows a before/after slider. */
  beforeVideoUrl?: string;
  /** Direct .mp4 of the final/after composite, paired with beforeVideoUrl. */
  afterVideoUrl?: string;
  thumbnail?: string;
  /** Direct 720p MP4 (Bunny). Played muted on grid-card hover and natively in the
   *  modal (much faster to start than the iframe player). Derived from the thumbnail
   *  or the video URL. */
  directVideoUrl?: string;
  /** Slideshow images. First image is used as the grid thumbnail unless `thumbnail` overrides it. */
  images?: string[];
  /** Optional quick-facts shown in the project modal, e.g. 'After Effects + Blender'. */
  tools?: string;
  /** Optional year shown in the project modal. */
  year?: number;
  /** When true, hidden from the public site but still editable in the CMS / /manage. */
  hidden?: boolean;
  /** Reference / guide for production, not a finished published work; shown with a "Guidance" badge. */
  guidance?: boolean;
}

/**
 * A project's own shareable page. It opens the Work grid with the project's
 * popup up, and carries that project's link preview (thumbnail + title).
 */
export const projectPath = (id: string) => `/p/${id}`;

/** One clip of the auto-built showreel (Home → Watch Showreel when no reel video is set). */
export interface ReelClip {
  id:      string;
  /** Direct 720p MP4 (Bunny). */
  src:     string;
  poster?: string;
  /** Brand, or the project title for personal work. */
  label:   string;
  /** Category label, e.g. "Motion Graphics". */
  cat:     string;
}

/** `slug` is the pretty URL segment for /work/<slug>. 'All' has none (it's /work). */
export const CATEGORIES: { id: FilterId; label: string; slug?: string }[] = [
  { id: 'all',     label: 'All' },
  { id: 'vfx',     label: 'VFX',             slug: 'vfx' },
  { id: 'color',   label: 'Color Grading',   slug: 'color-grading' },
  { id: 'motion',  label: 'Motion Graphics', slug: 'motion-graphics' },
  { id: 'ai',      label: 'AI Video',        slug: 'ai-video' },
  { id: 'editing', label: 'Video Editing',   slug: 'video-editing' },
  { id: 'graphic', label: 'Graphic Design',  slug: 'graphic-design' },
  { id: '3d',      label: '3D',              slug: '3d' },
];
