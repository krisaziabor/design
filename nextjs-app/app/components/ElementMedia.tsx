'use client';

import React from 'react';
import VideoViewer from '@/app/components/VideoViewer';
import { urlForImage } from '@/sanity/lib/utils';

export default function ElementMedia({ element }: { element: any }) {
  const videoTypes = ['mov', 'mp4'];
  const fileType = (element.fileType || '').toLowerCase();
  let fileUrl: string | undefined;

  if (
    element.file &&
    element.file.asset?._ref &&
    (videoTypes.includes(fileType) || fileType === 'gif')
  ) {
    const assetId = element.file.asset._ref.replace('file-', '').replace(/-.*/, '');
    const ext = fileType;
    fileUrl = `https://cdn.sanity.io/files/${process.env.NEXT_PUBLIC_SANITY_PROJECT_ID}/${process.env.NEXT_PUBLIC_SANITY_DATASET}/${assetId}.${ext}`;
  }

  if (fileType === 'youtube' && element.url) {
    const match = element.url.match(/(?:youtube\.com\/.*[?&]v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    const videoId = match ? match[1] : null;
    if (videoId) {
      const embedUrl = `https://www.youtube.com/embed/${videoId}`;
      return (
        <div className="w-full flex justify-center">
          <iframe
            width="800"
            height="450"
            src={embedUrl}
            title="YouTube video player"
            frameBorder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="rounded max-w-full max-h-[70vh]"
          />
        </div>
      );
    }
    return (
      <div className="mt-4 p-4 rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 text-default-light dark:text-default-dark text-sm font-[family-name:var(--font-albragrotesk)]">
        This link could not be loaded as a video.
        {typeof process !== 'undefined' && process.env.NODE_ENV === 'development' && (
          <code className="mt-2 block break-all text-xs opacity-80">{element.url}</code>
        )}
      </div>
    );
  }

  if (fileType === 'gif' && fileUrl) {
    return (
      <img
        src={fileUrl}
        alt={element.fileName || 'GIF'}
        className="max-w-full max-h-[70vh] rounded"
        style={{ display: 'block', margin: '0 auto' }}
      />
    );
  }

  if (fileUrl && videoTypes.includes(fileType)) {
    return <VideoViewer videoUrl={fileUrl} />;
  }

  if (fileUrl) {
    return (
      <div className="mt-4 p-4 rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 text-default-light dark:text-default-dark text-sm font-[family-name:var(--font-albragrotesk)]">
        This type of media could not be displayed.
        {typeof process !== 'undefined' && process.env.NODE_ENV === 'development' && (
          <code className="mt-2 block break-all text-xs opacity-80">{fileUrl}</code>
        )}
      </div>
    );
  }

  if (fileType === 'url' && element.file && element.file.asset?._ref) {
    const assetRef = element.file.asset._ref;
    if (assetRef.startsWith('image-')) {
      const imageUrl = urlForImage(element.file)?.width(1200).height(800).url();
      if (imageUrl) {
        return (
          <div>
            <img src={imageUrl} alt={element.fileName || 'URL Image'} className="mb-4" />
          </div>
        );
      }
    } else if (assetRef.startsWith('file-')) {
      const assetId = assetRef.replace('file-', '').replace(/-.*/, '');
      const extMatch = assetRef.match(/-([a-z0-9]+)$/i);
      const ext = extMatch ? extMatch[1] : 'png';
      const imageExts = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'heic'];
      if (imageExts.includes(ext.toLowerCase())) {
        const url = `https://cdn.sanity.io/files/${process.env.NEXT_PUBLIC_SANITY_PROJECT_ID}/${process.env.NEXT_PUBLIC_SANITY_DATASET}/${assetId}.${ext}`;
        return (
          <div>
            <img src={url} alt={element.fileName || 'URL File'} className="mb-4" />
          </div>
        );
      }
    }
  }

  if (fileType === 'svg' && element.file && element.file.asset?._ref) {
    const assetRef = element.file.asset._ref;
    if (assetRef.startsWith('file-')) {
      const assetId = assetRef.replace('file-', '').replace(/-.*/, '');
      const url = `https://cdn.sanity.io/files/${process.env.NEXT_PUBLIC_SANITY_PROJECT_ID}/${process.env.NEXT_PUBLIC_SANITY_DATASET}/${assetId}.svg`;
      return (
        <div className="pt-8">
          <img src={url} alt={element.fileName || 'SVG File'} className="mb-4" />
        </div>
      );
    }
  }

  const genericImageTypes = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'heic', 'svg'];
  if (
    genericImageTypes.includes(fileType) &&
    element.file &&
    element.file.asset?._ref
  ) {
    const assetRef = element.file.asset._ref;
    if (assetRef.startsWith('file-')) {
      const assetId = assetRef.replace('file-', '').replace(/-.*/, '');
      const extMatch = assetRef.match(/-([a-z0-9]+)$/i);
      const ext = extMatch ? extMatch[1] : fileType;
      const url = `https://cdn.sanity.io/files/${process.env.NEXT_PUBLIC_SANITY_PROJECT_ID}/${process.env.NEXT_PUBLIC_SANITY_DATASET}/${assetId}.${ext}`;
      return (
        <div>
          <img
            src={url}
            alt={element.fileName || `${ext.toUpperCase()} File`}
            className="mb-4"
          />
        </div>
      );
    }
  }

  if (fileType === 'pdf' && element.file && element.file.asset?._ref) {
    const assetRef = element.file.asset._ref;
    if (assetRef.startsWith('file-')) {
      const assetId = assetRef.replace('file-', '').replace(/-.*/, '');
      const url = `https://cdn.sanity.io/files/${process.env.NEXT_PUBLIC_SANITY_PROJECT_ID}/${process.env.NEXT_PUBLIC_SANITY_DATASET}/${assetId}.pdf`;
      return (
        <div className="w-full flex justify-center">
          <iframe
            src={url}
            title={element.fileName || 'PDF File'}
            width="800"
            height="1000"
            style={{ width: '100%', maxWidth: 800, minHeight: 600 }}
            allowFullScreen
          />
        </div>
      );
    }
  }

  return (
    <div className="mt-4 p-4 rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 text-default-light dark:text-default-dark text-sm font-[family-name:var(--font-albragrotesk)]">
      This type of content is not supported for preview.
      {typeof process !== 'undefined' && process.env.NODE_ENV === 'development' && (
        <pre className="mt-2 text-xs text-gray-500 dark:text-gray-400 overflow-auto max-h-40">
          {JSON.stringify(
            { file: element.file, assetRef: element.file?.asset?._ref, fileType },
            null,
            2
          )}
        </pre>
      )}
    </div>
  );
}
