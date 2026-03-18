'use client';

import React, { useMemo, useRef, useEffect, useState } from 'react';
import ElementThumbnail from './ElementThumbnail';

interface VirtualizedGridProps {
  elements: any[];
  selectedFilter?: { type: 'all' | 'category' | 'subcategory' | 'project'; id?: string };
  shouldAnimate?: boolean;
  columns?: number;
  itemHeight?: number;
  itemWidth?: number;
  gap?: number;
}

export function VirtualizedGrid({
  elements,
  selectedFilter,
  shouldAnimate = false,
  columns = 5,
  itemHeight = 420,
  itemWidth = 200,
  gap = 16,
}: VirtualizedGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);

  // Calculate grid dimensions
  const gridWidth = useMemo(() => {
    return columns * itemWidth + (columns - 1) * gap;
  }, [columns, itemWidth, gap]);

  const totalHeight = useMemo(() => {
    const rows = Math.ceil(elements.length / columns);
    return rows * itemHeight + (rows - 1) * gap;
  }, [elements.length, columns, itemHeight, gap]);

  // Calculate visible range
  const visibleRange = useMemo(() => {
    const startRow = Math.floor(scrollTop / (itemHeight + gap));
    const endRow = Math.ceil((scrollTop + viewportHeight) / (itemHeight + gap));
    
    const startIndex = Math.max(0, startRow * columns);
    const endIndex = Math.min(elements.length, (endRow + 1) * columns);
    
    return { startIndex, endIndex };
  }, [scrollTop, viewportHeight, itemHeight, gap, columns, elements.length]);

  // Handle scroll events
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  };

  // Update viewport height on resize
  useEffect(() => {
    const updateViewportHeight = () => {
      if (containerRef.current) {
        setViewportHeight(containerRef.current.clientHeight);
      }
    };

    updateViewportHeight();
    window.addEventListener('resize', updateViewportHeight);
    return () => window.removeEventListener('resize', updateViewportHeight);
  }, []);

  // Calculate item position
  const getItemStyle = (index: number) => {
    const row = Math.floor(index / columns);
    const col = index % columns;
    
    return {
      position: 'absolute' as const,
      top: row * (itemHeight + gap),
      left: col * (itemWidth + gap),
      width: itemWidth,
      height: itemHeight,
    };
  };

  // Get visible elements
  const visibleElements = useMemo(() => {
    return elements.slice(visibleRange.startIndex, visibleRange.endIndex);
  }, [elements, visibleRange.startIndex, visibleRange.endIndex]);

  return (
    <div
      ref={containerRef}
      className="relative overflow-auto"
      style={{ height: '100vh' }}
      onScroll={handleScroll}
    >
      <div
        className="relative"
        style={{
          width: gridWidth,
          height: totalHeight,
        }}
      >
        {visibleElements.map((element, index) => {
          const actualIndex = visibleRange.startIndex + index;
          return (
            <div
              key={element._id}
              style={getItemStyle(actualIndex)}
            >
              <ElementThumbnail
                element={element}
                selectedFilter={selectedFilter}
                shouldAnimate={shouldAnimate}
                animationIndex={actualIndex}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
} 