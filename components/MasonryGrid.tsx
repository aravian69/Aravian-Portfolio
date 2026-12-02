'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import { createPortal } from 'react-dom';
import { CATEGORIES, type Category, Project, projectPath } from '@/lib/projects';
import { HUE_ORDER } from '@/lib/hueOrder';
import { ASPECT_RATIO } from '@/lib/aspectRatio';
import BeforeAfterVideo from '@/components/BeforeAfterVideo';
import BrandSelect from '@/components/BrandSelect';

// Fallback ratios for items whose thumbnail couldn't be measured.
const RATIO_FALLBACK: Record<string, number> = { portrait: 0.5625, square: 1, landscape: 1.778 };
// A card is "wide" (spans two columns) at/above this ratio.
const WIDE_THRESHOLD = 1.15;
const aspectOf = (item: Project) => ASPECT_RATIO[item.id] ?? RATIO_FALLBACK[item.ratio] ?? 0.5625;


/** Where "Ask about this" sends people: WhatsApp when a number is set, email otherwise. */
export interface Inquiry {
  /** Digits only; empty when no WhatsApp number is set. */
  whatsapp: string;
  email: string;
}

function askHref(inquiry: Inquiry, project: Project, url: string) {
  const text = `Hi Aziz, I saw "${project.title}" on your portfolio and I'd like to talk about a project like it.\n${url}`;
  return inquiry.whatsapp
    ? `https://wa.me/${inquiry.whatsapp}?text=${encodeURIComponent(text)}`
    : `mailto:${inquiry.email}?subject=${encodeURIComponent(`Project enquiry: ${project.title}`)}&body=${encodeURIComponent(text)}`;
}

// A horizontal swipe at least this long (px), and clearly more sideways than
// vertical, steps to the next / previous item on touch screens.
const SWIPE_MIN = 50;
// Native video controls sit along the bottom of the frame; a swipe starting
// there is scrubbing, not navigating.
const VIDEO_CONTROLS_H = 56;

function ProjectModal({
  project,
  inquiry,
  position,
  onStep,
  onClose,
}: {
  project: Project;
  inquiry?: Inquiry;
  /** Where this project sits in the grid's current (filtered) order. */
  position?: { index: number; total: number };
  /** Move to the next (1) or previous (-1) project in that order. */
  onStep?: (dir: 1 | -1) => void;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // The project's own page (/p/<id>) rather than the address bar, so the link
  // unfurls in WhatsApp / Instagram / X with this project's thumbnail + title.
  const shareUrl = `${window.location.origin}${projectPath(project.id)}`;

  // Native share sheet where available (phones), copy-link elsewhere.
  const share = async () => {
    const url = shareUrl;
    const data = {
      title: `${project.title} — Abdul Aziz`,
      text: project.desc ? `${project.title} · ${project.desc}` : project.title,
      url,
    };
    if (navigator.share) {
      try { await navigator.share(data); } catch { /* user dismissed */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch { /* clipboard unavailable */ }
  };

  const compare = project.beforeVideoUrl && project.afterVideoUrl
    ? { before: project.beforeVideoUrl, after: project.afterVideoUrl }
    : null;
  const slides = project.images && project.images.length > 0 ? project.images : null;
  // Native video sizes to its own aspect ratio; the wrapper shrink-wraps it.
  const showFitVideo = !compare && !!project.directVideoUrl;

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  // Move focus into the dialog on open, restore it to the trigger on close.
  // Keyed on `mounted`: the first render returns null, so the Close button
  // only exists once mounted flips true.
  useEffect(() => {
    if (!mounted) return;
    const prevFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => prevFocused?.focus?.();
  }, [mounted]);

  useEffect(() => {
    setSlideIdx(0);
  }, [project.id]);

  // One set of controls for everything: a gallery steps through its images
  // first, then carries on to the neighbouring project.
  const canStep = !!onStep && !!position && position.total > 1;
  const nextIsSlide = !!slides && slideIdx < slides.length - 1;
  const prevIsSlide = !!slides && slideIdx > 0;
  const goNext = () => {
    if (nextIsSlide) setSlideIdx(slideIdx + 1);
    else if (canStep) onStep!(1);
    else if (slides) setSlideIdx(0);
  };
  const goPrev = () => {
    if (prevIsSlide) setSlideIdx(slideIdx - 1);
    else if (canStep) onStep!(-1);
    else if (slides) setSlideIdx(slides.length - 1);
  };
  const hasNav = canStep || (!!slides && slides.length > 1);

  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    touchStart.current = null;
    // Only single-finger swipes; a second finger (pinch-zoom) cancels.
    if (!t || e.touches.length > 1) return;
    const el = e.target as HTMLElement;
    // Leave the before/after slider's drag and the video scrub bar alone.
    const video = el.closest('video');
    const onScrubBar = video && t.clientY > video.getBoundingClientRect().bottom - VIDEO_CONTROLS_H;
    touchStart.current = el.closest('.ba-wrap') || onScrubBar ? null : { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    const t = e.changedTouches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) goNext(); else goPrev();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
      // Trap Tab focus within the dialog's controls.
      if (e.key === 'Tab') {
        const focusables = overlayRef.current?.querySelectorAll<HTMLElement>('a[href], button');
        if (!focusables || focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // goNext / goPrev close over the current slide and project, so re-bind
    // whenever they change.
  }, [onClose, goNext, goPrev]);

  if (!mounted) return null;

  const target = document.getElementById('modal-root') ?? document.body;

  return createPortal(
    <div
      ref={overlayRef}
      className="modal-overlay open"
      role="dialog"
      aria-modal="true"
      aria-label={`${project.title}${project.desc ? ` — ${project.desc}` : ''}`}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onTouchStart={hasNav ? onTouchStart : undefined}
      onTouchEnd={hasNav ? onTouchEnd : undefined}
    >
      {canStep && (
        <div className="modal-count" aria-live="polite">
          {position!.index + 1} / {position!.total}
        </div>
      )}
      {hasNav && (
        <>
          <button
            type="button"
            className="modal-nav modal-nav-prev"
            onClick={goPrev}
            aria-label={prevIsSlide ? 'Previous image' : 'Previous project'}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <button
            type="button"
            className="modal-nav modal-nav-next"
            onClick={goNext}
            aria-label={nextIsSlide ? 'Next image' : 'Next project'}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </>
      )}
      <div
        key={project.id}
        className={`modal-inner project-modal-inner${
          showFitVideo ? ' project-modal-fit' : project.ratio === 'portrait' ? ' project-modal-portrait' : ''
        }`}
      >
        {compare ? (
          <BeforeAfterVideo
            beforeSrc={compare.before}
            afterSrc={compare.after}
            portrait={project.ratio === 'portrait'}
          />
        ) : project.directVideoUrl ? (
          // Native video: starts immediately (no iframe-player bootstrap) and is
          // usually already cached from the grid-card hover. Sizes to its own
          // aspect ratio (16:9, 4:5, square, vertical) — no forced shape.
          <video
            src={project.directVideoUrl}
            poster={project.thumbnail ?? undefined}
            className="project-modal-video"
            controls
            autoPlay
            playsInline
          />
        ) : project.videoUrl ? (
          <iframe
            src={project.videoUrl}
            title={`${project.title}${project.desc ? ` — ${project.desc}` : ''}`}
            className={`project-modal-iframe${project.ratio === 'portrait' ? ' project-modal-iframe-portrait' : ''}`}
            allow="autoplay; fullscreen"
            allowFullScreen
          />
        ) : slides ? (
          <div className="project-modal-slideshow">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={slides[slideIdx]}
              alt={`${project.title} — ${slideIdx + 1} of ${slides.length}`}
              className={`project-modal-image${project.ratio === 'portrait' ? ' project-modal-image-portrait' : ''}`}
              key={slides[slideIdx]}
              loading="lazy"
              decoding="async"
            />
            <div className="slideshow-counter">
              {slideIdx + 1} / {slides.length}
            </div>
          </div>
        ) : project.thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={project.thumbnail}
            alt={`${project.title}${project.desc ? ` — ${project.desc}` : ''}`}
            className={`project-modal-image${project.ratio === 'portrait' ? ' project-modal-image-portrait' : ''}`}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="project-modal-thumb">
            <div className="project-modal-placeholder">
              <span className="project-modal-cat">{project.cat}</span>
              <span className="project-modal-label">● {project.title}</span>
              <span className="project-modal-sub">Drop your embed or media here</span>
            </div>
          </div>
        )}
      </div>
      <div className="project-modal-meta">
        <span className="project-modal-title">{project.title}</span>
        <ul className="project-modal-facts">
          <li>{CATEGORIES.find((c) => c.id === project.cat)?.label ?? project.cat}</li>
          {project.guidance && <li>Guidance for production</li>}
          {project.desc && <li>{project.desc}</li>}
          {project.tools && <li>{project.tools}</li>}
          {project.year && <li>{project.year}</li>}
        </ul>
      </div>
      <div className="modal-actions">
        {inquiry && (
          <a
            className="modal-close modal-ask"
            href={askHref(inquiry, project, shareUrl)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {inquiry.whatsapp ? 'Ask about this on WhatsApp' : 'Ask about this'}
          </a>
        )}
        <button className="modal-close modal-share" onClick={share}>
          {copied ? (
            <>✓ &nbsp; Copied</>
          ) : (
            <>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M22 2L11 13" />
                <path d="M22 2l-7 20-4-9-9-4 20-7z" />
              </svg>
              &nbsp; Share
            </>
          )}
        </button>
        <button ref={closeRef} className="modal-close" onClick={onClose}>✕ &nbsp; Close</button>
      </div>
    </div>,
    target
  );
}

// ── Layout constants ──────────────────────────────────────────────────────
const CARD_STAGGER_MS    = 35;   // animation delay per card
// Cap the stagger so the entrance finishes in <1s instead of dragging across all
// ~95 cards (which kept the compositor busy for 5s and made the cursor lag on
// open). Cards past the cap share the max delay — they're off-screen anyway.
const CARD_STAGGER_CAP   = 14;
const TILT_PERSPECTIVE   = 700;  // px
const TILT_MULTIPLIER    = 3.5;  // deg
const TILT_SCALE         = 1.015;
const HUE_FALLBACK       = 9999; // ids missing from HUE_ORDER sort to the end

const brandSlug = (b: string) => b.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

// Breakpoint → column count
const COL_BREAKPOINTS: [number, number][] = [
  [480,  2],
  [768,  3],
  [1100, 4],
  [1440, 5],
];

export default function MasonryGrid({
  projects,
  initialFilter = 'all',
  hiddenCategories = [],
  inquiry,
}: {
  projects: Project[];
  initialFilter?: string;
  /** Category ids whose filter button is manually hidden in the CMS. */
  hiddenCategories?: string[];
  inquiry?: Inquiry;
}) {
  const [activeFilter, setActiveFilter] = useState(initialFilter);
  const [activeBrand, setActiveBrand] = useState('');
  const [selected, setSelected] = useState<Project | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useRef(false);

  // Distinct brands present, plus a slug map so a brand is shareable in the URL
  // (?brand=le-minerale). Built from the data, so new brands appear on their own.
  const brands = useMemo(() => {
    const set = new Map<string, string>(); // slug -> display
    for (const p of projects) {
      if (p.brand) set.set(brandSlug(p.brand), p.brand);
    }
    return [...set.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [projects]);

  // Detect reduced-motion once so hover video-previews can be skipped for it.
  useEffect(() => {
    reduceMotion.current = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }, []);

  // Deep-linkable filters at pretty paths (/work/ai-video). The initial filter
  // comes from the route (SSR); keep in sync with back/forward, and honour a
  // legacy ?cat= query on first load so older shared links still resolve.
  useEffect(() => {
    const fromPath = () => {
      const slug = window.location.pathname.split('/').filter(Boolean)[1];
      return CATEGORIES.find((c) => c.slug === slug)?.id ?? 'all';
    };
    const legacyQuery = new URLSearchParams(window.location.search).get('cat');
    if (fromPath() === 'all' && legacyQuery && CATEGORIES.some((c) => c.id === legacyQuery)) {
      setActiveFilter(legacyQuery);
    }
    // ?p=<id> deep-links straight to a project's modal (shared video links).
    // …and so does a project's own page, /p/<id>.
    const projectFromUrl = () => {
      const pid =
        window.location.pathname.match(/^\/p\/([^/]+)/)?.[1] ??
        new URLSearchParams(window.location.search).get('p');
      return pid ? projects.find((pr) => pr.id === pid) ?? null : null;
    };
    const linked = projectFromUrl();
    if (linked) setSelected(linked);
    // ?brand=<slug> is shareable ("all my Le Minerale work").
    const brandFromUrl = () => new URLSearchParams(window.location.search).get('brand') ?? '';
    setActiveBrand(brandFromUrl());
    const onPop = () => {
      setActiveFilter(fromPath());
      setActiveBrand(brandFromUrl());
      setSelected(projectFromUrl());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Build the filter URL from category (pretty path) + brand (query), preserving
  // an open project (?p=). pushState keeps the grid mounted so filtering is instant.
  const pushUrl = (catId: string, brandSlugVal: string) => {
    const slug = CATEGORIES.find((c) => c.id === catId)?.slug;
    const u = new URL(slug && catId !== 'all' ? `/work/${slug}` : '/work', window.location.origin);
    if (brandSlugVal) u.searchParams.set('brand', brandSlugVal);
    const pid = new URLSearchParams(window.location.search).get('p');
    if (pid) u.searchParams.set('p', pid);
    window.history.pushState({}, '', u.pathname + u.search);
  };

  const selectFilter = (id: string) => { setActiveFilter(id); pushUrl(id, activeBrand); };
  const selectBrand = (slug: string) => { setActiveBrand(slug); pushUrl(activeFilter, slug); };

  // Opening a project appends ?p=<id> so that exact video is shareable;
  // closing strips it. Back/forward then reopen/close the modal naturally.
  const openProject = (item: Project) => {
    setSelected(item);
    const u = new URL(window.location.href);
    u.searchParams.set('p', item.id);
    window.history.pushState({ p: item.id }, '', u);
  };
  const closeProject = () => {
    // Opened from the grid: step back off the ?p= entry (popstate then clears
    // the selection), so Back afterwards leaves the page instead of reopening.
    if (window.history.state?.p) {
      window.history.back();
      return;
    }
    // Landed on a shared link (/p/<id> or ?p=): there's no grid entry to
    // return to, so turn this entry into the plain grid in place.
    setSelected(null);
    const u = new URL(window.location.href);
    u.searchParams.delete('p');
    if (u.pathname.startsWith('/p/')) u.pathname = '/work';
    window.history.replaceState({}, '', u);
  };

  // Scroll to top of grid area whenever a filter changes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeFilter, activeBrand]);

  // Expose the active category so CSS can shift the page ambiance per filter
  // (subtle glow hue behind the header — range reads as depth, not scatter).
  useEffect(() => {
    document.documentElement.dataset.workCat = activeFilter;
    return () => { delete document.documentElement.dataset.workCat; };
  }, [activeFilter]);

  // Which filter buttons to show. Two rules, manual wins:
  //  1. Ticked in the CMS ("Hide these filter buttons") → always hidden.
  //  2. Otherwise show it if it has work (a discipline reappears on its own
  //     once its first project is published), keeping the active one visible
  //     so a deep link doesn't leave an orphaned selection.
  const visibleCategories = useMemo(() => {
    const withWork = new Set(projects.map((p) => p.cat));
    const hidden = new Set(hiddenCategories);
    return CATEGORIES.filter((c) => {
      if (c.id === 'all') return true;
      if (hidden.has(c.id)) return false;
      return withWork.has(c.id as Category) || c.id === activeFilter;
    });
  }, [projects, activeFilter, hiddenCategories]);

  // Order is precomputed in lib/hueOrder.ts (see scripts/compute-hues.mjs), so
  // it's identical on the server and client and never changes after mount —
  // the grid paints its final order on first render, no async re-sort flash.
  const filtered = useMemo(() => {
    const base = projects.filter(
      (p) =>
        (activeFilter === 'all' || p.cat === activeFilter) &&
        (!activeBrand || (p.brand && brandSlug(p.brand) === activeBrand))
    );
    return [...base].sort(
      (a, b) => (HUE_ORDER[a.id] ?? HUE_FALLBACK) - (HUE_ORDER[b.id] ?? HUE_FALLBACK)
    );
  }, [activeFilter, activeBrand, projects]);

  // Next / previous inside the popup follow the grid as it's currently
  // filtered and ordered, wrapping at the ends. The URL follows along in place
  // (replaceState), so Back still closes the popup rather than walking back
  // through every project seen.
  const selectedIdx = selected ? filtered.findIndex((p) => p.id === selected.id) : -1;
  const stepProject = (dir: 1 | -1) => {
    if (selectedIdx < 0) return;
    const next = filtered[(selectedIdx + dir + filtered.length) % filtered.length];
    setSelected(next);
    const u = new URL(window.location.href);
    if (u.pathname.startsWith('/p/')) u.pathname = projectPath(next.id);
    else u.searchParams.set('p', next.id);
    window.history.replaceState(window.history.state?.p ? { p: next.id } : {}, '', u);
  };

  // Lazily apply thumbnail backgrounds as cards approach the viewport, so a
  // grid of ~90 items doesn't request every image up front.
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const thumbs = grid.querySelectorAll<HTMLElement>('[data-bg]');
    const reveal = (el: HTMLElement) => {
      if (el.dataset.bg) el.style.backgroundImage = `url(${el.dataset.bg})`;
    };
    if (!('IntersectionObserver' in window)) {
      thumbs.forEach(reveal);
      return;
    }
    const io = new IntersectionObserver((entries, obs) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { reveal(e.target as HTMLElement); obs.unobserve(e.target); }
      });
    }, { rootMargin: '400px' });
    thumbs.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, [filtered]);

  // Pinterest-style column-based masonry: each item is absolutely positioned
  // into the column (or pair of columns, for landscape) with the lowest
  // current top edge. Truly gap-free for mixed-width / mixed-height items.
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;

    const colsForWidth = (w: number) => {
      const match = COL_BREAKPOINTS.find(([bp]) => w <= bp);
      return match ? match[1] : 6;
    };

    const apply = () => {
      const cs = getComputedStyle(grid);
      const padL = parseFloat(cs.paddingLeft) || 0;
      const padR = parseFloat(cs.paddingRight) || 0;
      const padT = parseFloat(cs.paddingTop) || 0;
      const innerW = grid.clientWidth - padL - padR;
      const gap = 14;

      const cols = colsForWidth(grid.clientWidth);
      const colW = (innerW - gap * (cols - 1)) / cols;
      const heights = new Array(cols).fill(0);

      // Landscape / square items get span-2 (big), portraits stay span-1.
      // Separate writes from reads to avoid layout thrashing: set every width
      // first, read all heights in one batch, then position. Heights stay valid
      // because item height depends only on width (CSS aspect-ratio), not on
      // where the item is placed.
      const items = [...grid.querySelectorAll<HTMLElement>('.masonry-item')];
      const spans = items.map((el) =>
        Math.min(el.classList.contains('masonry-item-landscape') ? 2 : 1, cols)
      );
      items.forEach((el, i) => {
        const span = spans[i];
        el.style.width = `${colW * span + gap * (span - 1)}px`;
      });
      const measuredHeights = items.map((el) => el.offsetHeight);
      items.forEach((el, i) => {
        const span = spans[i];

        let bestCol = 0;
        let bestH = Infinity;
        for (let c = 0; c <= cols - span; c++) {
          const h = Math.max(...heights.slice(c, c + span));
          if (h < bestH) { bestH = h; bestCol = c; }
        }

        el.style.left = `${padL + bestCol * (colW + gap)}px`;
        el.style.top = `${padT + bestH}px`;

        const newH = bestH + measuredHeights[i] + gap;
        for (let c = bestCol; c < bestCol + span; c++) heights[c] = newH;
      });

      // No backfill: a masonry's ragged bottom edge reads as organic, while
      // filler "coming soon" tiles read as missing content.
      const maxH = Math.max(...heights);
      const totalH = maxH - gap;
      grid.style.height = `${padT + Math.max(0, totalH) + (parseFloat(cs.paddingBottom) || 0)}px`;
    };

    // Reveal with the card animation (page load, filter change, resize).
    grid.classList.remove('is-laid');
    grid.style.visibility = 'hidden';
    void grid.offsetHeight; // force a reflow so the browser registers the removal
    apply();
    grid.style.visibility = ''; // clear inline override so the CSS rule on .is-laid takes over
    grid.classList.add('is-laid');

    const ro = new ResizeObserver(() => {
      // Skip repositioning during theme transitions — causes jitter on the work page
      if (document.documentElement.classList.contains('theme-transitioning')) return;
      apply();
    });
    ro.observe(grid);
    grid.querySelectorAll<HTMLElement>('.item-thumb').forEach((t) => ro.observe(t));

    return () => ro.disconnect();
  }, [filtered]);

  // Thumbnails are applied lazily by the IntersectionObserver effect above, so
  // the grid doesn't fire ~90 image requests on first paint. Height comes from
  // aspect-ratio in CSS, so deferring the image never shifts the layout.
  function thumbSrc(item: Project) {
    return item.thumbnail ?? item.images?.[0] ?? null;
  }

  return (
    <>
      <div className="filter-row">
        <div className="filter-tabs">
          {visibleCategories.map(({ id, label }) => (
            <button
              key={id}
              className={`filter-tab${activeFilter === id ? ' active' : ''}`}
              onClick={() => selectFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {brands.length > 0 && (
          <BrandSelect brands={brands} value={activeBrand} onChange={selectBrand} />
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="placeholder-grid">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="placeholder-tile">
              <div className="item-media">
                <div className="item-caption">
                  <div className="item-cat">More work soon</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div
          className="masonry-grid"
          ref={gridRef}
          style={{ visibility: 'hidden' }}
        >
          {filtered.map((item, idx) => (
            <div
              key={`${activeFilter}-${item.id}`}
              className={`masonry-item${aspectOf(item) >= WIDE_THRESHOLD ? ' masonry-item-landscape' : ''}`}
              style={{ animationDelay: `${Math.min(idx, CARD_STAGGER_CAP) * CARD_STAGGER_MS}ms` }}
              role="button"
              tabIndex={0}
              aria-label={`Open ${item.title}${item.desc ? ` — ${item.desc}` : ''} (${item.cat})`}
              onClick={() => openProject(item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProject(item); }
              }}
              onMouseEnter={(e) => {
                // Play the real 720p footage on hover so the card shows sharp
                // motion. Loads lazily on first hover (src set on demand); the
                // thumbnail poster covers the brief buffer with no flash.
                if (reduceMotion.current) return;
                const vid = e.currentTarget.querySelector<HTMLVideoElement>('.item-thumb-video');
                const src = vid?.dataset.src;
                if (!vid || !src) return;
                if (!vid.src) vid.src = src;
                vid.classList.add('is-playing');
                vid.play().catch(() => {});
              }}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const dx = ((e.clientX - rect.left) / rect.width  - 0.5) * 2;
                const dy = ((e.clientY - rect.top)  / rect.height - 0.5) * 2;
                e.currentTarget.style.transform =
                  `perspective(${TILT_PERSPECTIVE}px) rotateX(${-dy * TILT_MULTIPLIER}deg) rotateY(${dx * TILT_MULTIPLIER}deg) scale(${TILT_SCALE})`;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = '';
                const vid = e.currentTarget.querySelector<HTMLVideoElement>('.item-thumb-video');
                if (vid) { vid.classList.remove('is-playing'); vid.pause(); }
              }}
            >
              <div className="item-media">
                <div
                  className={`item-thumb ${item.ratio}`}
                  data-bg={thumbSrc(item) ?? undefined}
                  style={{
                    aspectRatio: String(aspectOf(item)),
                    ...(thumbSrc(item)
                      ? { backgroundSize: 'cover', backgroundPosition: 'center' }
                      : { background: 'var(--surface)' }),
                  }}
                />
                {/* Blurred duplicate — masked to bottom, creates gradient-blur effect */}
                <div
                  className="item-thumb-blur"
                  data-bg={thumbSrc(item) ?? undefined}
                  style={thumbSrc(item) ? undefined : { background: 'var(--surface)' }}
                />
                {item.directVideoUrl && (
                  <video
                    className="item-thumb-video"
                    data-src={item.directVideoUrl}
                    poster={thumbSrc(item) ?? undefined}
                    muted
                    loop
                    playsInline
                    preload="none"
                    aria-hidden="true"
                  />
                )}
                {item.beforeVideoUrl && item.afterVideoUrl && (
                  <div className="item-ba-badge" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="5" width="18" height="14" rx="2" />
                      <line x1="12" y1="5" x2="12" y2="19" />
                      <polyline points="7 10 5 12 7 14" />
                      <polyline points="17 10 19 12 17 14" />
                    </svg>
                    <span>Before / After</span>
                  </div>
                )}
                {item.guidance && (
                  <div className="item-guide-badge" aria-hidden="true">Guidance</div>
                )}
                {item.images && item.images.length > 1 && (
                  <div className="item-stack-badge" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="3" width="14" height="14" rx="2" />
                      <rect x="7" y="7" width="14" height="14" rx="2" />
                    </svg>
                    <span>{item.images.length}</span>
                  </div>
                )}
                <div className="item-caption">
                  <div className="item-cat">{CATEGORIES.find((c) => c.id === item.cat)?.label ?? item.cat}</div>
                  <div className="item-title">{item.title}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {filtered.length > 0 && (
        <div className="grid-endnote">
          <span className="grid-endnote-dot" aria-hidden="true" />
          More work soon
        </div>
      )}

      {selected && (
        <ProjectModal
          project={selected}
          inquiry={inquiry}
          position={selectedIdx >= 0 ? { index: selectedIdx, total: filtered.length } : undefined}
          onStep={stepProject}
          onClose={closeProject}
        />
      )}
    </>
  );
}
