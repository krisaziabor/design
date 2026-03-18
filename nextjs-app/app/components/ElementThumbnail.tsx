'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { VideoProcessor } from './VideoProcessor';
import { useVideoProcessing } from './VideoProcessingProvider';
import { useSharedIntersectionObserver } from './useSharedIntersectionObserver';

/* Video indicator on thumbnails: subtle so the image stays primary (tunable) */
const VIDEO_ICON_SIZE = 20;
const VIDEO_ICON_OPACITY = 0.5;
const VIDEO_ICON_OPACITY_HOVER = 0.85;

/* Pin button: top-right on card when signed in and pinning allowed (Interface Craft: tunable) */
const PIN_BUTTON_SIZE = 28;
const PIN_ICON_SIZE = 14;

/* Thumbnail entrance: batches so cards "come in" in visible waves (Interface Craft: tunable) */
const STAGGER_BATCH_SIZE = 5;
const STAGGER_WITHIN_BATCH_MS = 70;
const PAUSE_BETWEEN_BATCHES_MS = 220;

function getThumbnailRevealDelay(index: number): number {
  const batch = Math.floor(index / STAGGER_BATCH_SIZE);
  const withinBatch = index % STAGGER_BATCH_SIZE;
  const batchDuration = STAGGER_BATCH_SIZE * STAGGER_WITHIN_BATCH_MS + PAUSE_BETWEEN_BATCHES_MS;
  return withinBatch * STAGGER_WITHIN_BATCH_MS + batch * batchDuration;
}

function ElementThumbnail({
  element,
  selectedFilter,
  shouldAnimate = false,
  animationIndex = 0,
  gridRevealStartTime = null,
  onElementClick,
  isPinned = false,
  onPinToggle,
  canPin = false,
}: {
  element: any;
  selectedFilter?: { type: 'all' | 'category' | 'subcategory' | 'project'; id?: string };
  shouldAnimate?: boolean;
  animationIndex?: number;
  /** When set, cards use a shared timeline and reveal in batches (row by row). */
  gridRevealStartTime?: number | null;
  /** When set, click opens this element in the side panel instead of navigating (e.g. on home). */
  onElementClick?: (id: string) => void;
  isPinned?: boolean;
  onPinToggle?: (id: string) => void;
  canPin?: boolean;
}) {
  const videoTypes = ['mov', 'mp4', 'gif'];
  const imageTypes = ['jpg', 'jpeg', 'avif', 'heic', 'png', 'webp', 'svg'];

  // Memoize URL generation to prevent unnecessary recalculations
  const { imgUrl, videoUrl, thumbnailUrl, isVideoElement } = useMemo(() => {
    let imgUrl = undefined;
    let videoUrl = undefined;
    let thumbnailUrl = undefined;

    // If fileType is 'url' or 'youtube' or 'pdf' and thumbnail exists, use thumbnail as image
    if (
      (element.fileType === 'url' || element.fileType === 'youtube' || element.fileType === 'pdf') &&
      element.thumbnail &&
      element.thumbnail.asset?._ref
    ) {
      const assetId = element.thumbnail.asset._ref.replace('image-', '').replace(/-jpg/, '');
      imgUrl = `https://cdn.sanity.io/images/${process.env.NEXT_PUBLIC_SANITY_PROJECT_ID}/${process.env.NEXT_PUBLIC_SANITY_DATASET}/${assetId}.jpg`;
    } else if (
      element.file &&
      element.file.asset?._ref &&
      (element.fileType || '').toLowerCase() === 'gif'
    ) {
      // GIFs: always use image, not video
      const assetId = element.file.asset._ref.replace('file-', '').replace(/-.*/, '');
      imgUrl = `https://cdn.sanity.io/files/${process.env.NEXT_PUBLIC_SANITY_PROJECT_ID}/${process.env.NEXT_PUBLIC_SANITY_DATASET}/${assetId}.gif`;
    } else if (
      element.file &&
      element.file.asset?._ref &&
      imageTypes.includes((element.fileType || '').toLowerCase())
    ) {
      const assetId = element.file.asset._ref.replace('file-', '').replace(/-.*/, '');
      const ext = (element.fileType || '').toLowerCase() === 'svg' ? 'svg' : 'jpg';
      imgUrl = `https://cdn.sanity.io/files/${process.env.NEXT_PUBLIC_SANITY_PROJECT_ID}/${process.env.NEXT_PUBLIC_SANITY_DATASET}/${assetId}.${ext}`;
    } else if (
      element.file &&
      element.file.asset?._ref &&
      videoTypes.includes((element.fileType || '').toLowerCase())
    ) {
      // Only mov/mp4/gif (but gif is handled above)
      const fileTypeLower = (element.fileType || '').toLowerCase();
      
      if (fileTypeLower !== 'gif') {
        const assetId = element.file.asset._ref.replace('file-', '').replace(/-.*/, '');
        const ext = element.fileType ? element.fileType.toLowerCase() : 'mp4';
        videoUrl = `https://cdn.sanity.io/files/${process.env.NEXT_PUBLIC_SANITY_PROJECT_ID}/${process.env.NEXT_PUBLIC_SANITY_DATASET}/${assetId}.${ext}`;
        
        // Use thumbnail if available, otherwise fallback to a placeholder
        if (element.thumbnail && element.thumbnail.asset?._ref) {
          const thumbnailAssetId = element.thumbnail.asset._ref.replace('image-', '').replace(/-jpg/, '');
          thumbnailUrl = `https://cdn.sanity.io/images/${process.env.NEXT_PUBLIC_SANITY_PROJECT_ID}/${process.env.NEXT_PUBLIC_SANITY_DATASET}/${thumbnailAssetId}.jpg`;
          imgUrl = thumbnailUrl; // Use thumbnail as the initial image
        } else {
          // Fallback to a video placeholder
          imgUrl = '/video-placeholder.svg';
        }
      }
    } else if (element.file && element.file.asset?._ref) {
      // fallback to .png for non-image fileTypes (legacy logic)
      const assetId = element.file.asset._ref.replace('file-', '').replace(/-.*/, '');
      imgUrl = `https://cdn.sanity.io/files/${process.env.NEXT_PUBLIC_SANITY_PROJECT_ID}/${process.env.NEXT_PUBLIC_SANITY_DATASET}/${assetId}.png`;
    }

    if (!imgUrl && !videoUrl) {
      imgUrl = '/favicon.ico';
    }

    const isVideoElement = videoUrl && !element.fileType?.toLowerCase().includes('gif');

    return { imgUrl, videoUrl, thumbnailUrl, isVideoElement };
  }, [element]);

  const router = useRouter();

  // Video processing and hover logic
  const [mediaLoaded, setMediaLoaded] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [shouldShowAnimation, setShouldShowAnimation] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [canHover, setCanHover] = useState(true); // false until we check

  const containerRef = React.useRef<HTMLDivElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);

  // Only use hover state when the device supports hover (avoids stuck state on touch)
  useEffect(() => {
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    setCanHover(mq.matches);
    const fn = () => setCanHover(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  
  // Use shared intersection observer for better performance
  const [setIntersectionRef, inView] = useSharedIntersectionObserver({
    rootMargin: '100px 0px', // Start loading 100px before element comes into view
  });

  const { isProcessed } = useVideoProcessing();

  // Set up intersection observer
  useEffect(() => {
    setIntersectionRef(containerRef);
  }, [setIntersectionRef]);

  // Handle video ready callback
  const handleVideoReady = useCallback((elementId: string) => {
    if (elementId === element._id) {
      setVideoReady(true);
    }
  }, [element._id]);

  // Handle hover play/pause for processed videos
  useEffect(() => {
    if (videoRef.current && videoReady && isProcessed(element._id)) {
      if (isHovered) {
        videoRef.current.currentTime = 0;
        videoRef.current.play().catch(() => {});
      } else {
        videoRef.current.pause();
        videoRef.current.currentTime = 0;
      }
    }
  }, [isHovered, videoReady, element._id, isProcessed]);

  // Reveal on shared timeline in batches (so you see rows/groups coming in, not one flash)
  useEffect(() => {
    if (!mediaLoaded || !shouldAnimate) return;
    // Wait for parent to set timeline; otherwise we'd all reveal at once on first frame
    if (gridRevealStartTime == null) return;
    const delay = getThumbnailRevealDelay(animationIndex);
    const elapsed = () => Date.now() - gridRevealStartTime;
    if (elapsed() >= delay) {
      setShouldShowAnimation(true);
      return;
    }
    const remaining = delay - elapsed();
    const timer = setTimeout(() => setShouldShowAnimation(true), remaining);
    return () => clearTimeout(timer);
  }, [mediaLoaded, shouldAnimate, animationIndex, gridRevealStartTime]);

  // Memoize href to prevent unnecessary recalculations
  const href = useMemo(() => {
    let url = `/elements/${element._id}`;

    if (selectedFilter && selectedFilter.type !== 'all' && selectedFilter.id) {
      let param = '';
      if (selectedFilter.type === 'category') param = 'category';
      else if (selectedFilter.type === 'subcategory') param = 'subcategory';
      else if (selectedFilter.type === 'project') param = 'project';
      if (param) url += `?${param}=${selectedFilter.id}`;
    }

    return url;
  }, [element._id, selectedFilter]);

  const shouldShowVideo = isVideoElement && videoReady && isProcessed(element._id);

  // Memoize event handlers to prevent unnecessary re-renders (hover only when device supports it)
  const handleMouseEnter = useCallback(() => canHover && setIsHovered(true), [canHover]);
  const handleMouseLeave = useCallback(() => canHover && setIsHovered(false), [canHover]);
  const handleImageLoad = useCallback(() => setMediaLoaded(true), []);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      // Cmd+click / Ctrl+click: open element on its own page (skip side panel)
      if (e.metaKey || e.ctrlKey) {
        e.preventDefault();
        router.push(href);
        return;
      }
      if (onElementClick) {
        e.preventDefault();
        onElementClick(element._id);
      }
    },
    [onElementClick, element._id, href, router]
  );

  const handlePinClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (onPinToggle && canPin) onPinToggle(element._id);
    },
    [onPinToggle, canPin, element._id]
  );

  return (
    <Link href={href} className="block w-full h-full" onClick={handleClick}>
      <div
        ref={containerRef}
        className={`motion-thumbnail relative flex flex-col items-end justify-end group w-full opacity-100 hover:opacity-100 transition-opacity duration-150 ease-out layout-stable ${
          shouldAnimate && !shouldShowAnimation ? '!opacity-0' : ''
        } ${shouldShowAnimation ? 'animate-fade-in' : ''}`}
        style={{ minHeight: '0' }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {/* Pin to top: shown when signed in and pinning allowed (max 5) */}
        {onPinToggle && canPin && (
          <button
            type="button"
            onClick={handlePinClick}
            className="absolute right-0 top-0 m-2 flex items-center justify-center rounded-full bg-black/40 dark:bg-white/40 text-white dark:text-black hover:bg-black/60 dark:hover:bg-white/60 transition-colors duration-150 ease-out"
            style={{ width: PIN_BUTTON_SIZE, height: PIN_BUTTON_SIZE }}
            aria-label={isPinned ? 'Unpin from top' : 'Pin to top'}
          >
            <svg
              width={PIN_ICON_SIZE}
              height={PIN_ICON_SIZE}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={isPinned ? '' : 'opacity-80'}
            >
              <path d="M12 2v10" />
              <path d="M12 12l-4 8h8l-4-8z" />
              <path d="M8 22h8" />
            </svg>
          </button>
        )}
        {/* Always show thumbnail image first */}
        <img
          src={imgUrl}
          alt={element.fileName || element.eagleId}
          className={`motion-thumbnail w-full max-h-[420px] object-contain rounded-none border-none shadow-none bg-transparent transition-opacity duration-200 ease-out will-change-opacity gpu-accelerated ${
            shouldShowVideo && isHovered ? 'opacity-0' : 'opacity-100'
          }`}
          style={{ display: 'block', width: '100%' }}
          onLoad={handleImageLoad}
          loading="lazy"
        />

        {/* Show video when processed and hovered */}
        {shouldShowVideo && (
          <video
            ref={videoRef}
            src={videoUrl}
            className={`motion-thumbnail absolute inset-0 w-full max-h-[420px] object-contain rounded-none border-none shadow-none bg-transparent transition-opacity duration-200 ease-out will-change-opacity gpu-accelerated ${
              isHovered ? 'opacity-100' : 'opacity-0'
            }`}
            muted
            loop
            playsInline
            preload="metadata"
            style={{ display: 'block', width: '100%' }}
          />
        )}

        {/* Video processor: only mount when in (or near) view to limit DOM and network */}
        {isVideoElement && videoUrl && (inView || animationIndex < 16) && (
          <VideoProcessor
            videoUrl={videoUrl}
            elementId={element._id}
            thumbnailUrl={thumbnailUrl}
            inView={inView}
            index={animationIndex}
            onVideoReady={handleVideoReady}
          />
        )}

        {/* Video indicator: subtle so the thumbnail stays primary (Interface Craft: tunable) */}
        {mediaLoaded && isVideoElement && (
          <div
            className="absolute left-0 bottom-0 m-2 flex items-center pointer-events-none"
            aria-hidden
          >
            <img
              src="/video-white.svg"
              alt=""
              width={VIDEO_ICON_SIZE}
              height={VIDEO_ICON_SIZE}
              className="opacity-[var(--video-icon-opacity)] group-hover:opacity-[var(--video-icon-opacity-hover)] transition-opacity duration-150 ease-out"
              style={
                {
                  ['--video-icon-opacity']: VIDEO_ICON_OPACITY,
                  ['--video-icon-opacity-hover']: VIDEO_ICON_OPACITY_HOVER,
                } as React.CSSProperties
              }
            />
          </div>
        )}
      </div>
    </Link>
  );
}

export default ElementThumbnail;
