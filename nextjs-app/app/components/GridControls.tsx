'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';

export type SortOption = 
  | 'shuffle'
  | 'dateAdded-desc'
  | 'dateAdded-asc'
  | 'dateUpdated-desc'
  | 'dateUpdated-asc'
  | 'fileName-asc'
  | 'fileName-desc'
  | 'fileType-asc'
  | 'fileType-desc';

interface GridControlsProps {
  elements: any[];
  onSortedElements: (sortedElements: any[]) => void;
  isLoading: boolean;
}

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'shuffle', label: 'Shuffle' },
  { value: 'dateAdded-desc', label: 'Newest First' },
  { value: 'dateAdded-asc', label: 'Oldest First' },
  { value: 'dateUpdated-desc', label: 'Recently Updated' },
  { value: 'dateUpdated-asc', label: 'Least Recently Updated' },
  { value: 'fileName-asc', label: 'Name (A-Z)' },
  { value: 'fileName-desc', label: 'Name (Z-A)' },
  { value: 'fileType-asc', label: 'Type (A-Z)' },
  { value: 'fileType-desc', label: 'Type (Z-A)' },
];

const SESSION_KEY = 'grid-initial-shuffle-done';
const SORT_PREFERENCE_KEY = 'grid-sort-preference';

function seededShuffle<T>(array: T[], seed: number): T[] {
  const result = [...array];
  let currentSeed = seed;
  
  const random = () => {
    currentSeed = (currentSeed * 9301 + 49297) % 233280;
    return currentSeed / 233280;
  };
  
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  
  return result;
}

function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function sortElements(elements: any[], sortOption: SortOption): any[] {
  if (sortOption === 'shuffle') {
    return shuffleArray(elements);
  }
  
  const sorted = [...elements];
  
  switch (sortOption) {
    case 'dateAdded-desc':
      return sorted.sort((a, b) => 
        new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime()
      );
    case 'dateAdded-asc':
      return sorted.sort((a, b) => 
        new Date(a.dateAdded).getTime() - new Date(b.dateAdded).getTime()
      );
    case 'dateUpdated-desc':
      return sorted.sort((a, b) => 
        new Date(b.dateUpdated || b.dateAdded).getTime() - new Date(a.dateUpdated || a.dateAdded).getTime()
      );
    case 'dateUpdated-asc':
      return sorted.sort((a, b) => 
        new Date(a.dateUpdated || a.dateAdded).getTime() - new Date(b.dateUpdated || b.dateAdded).getTime()
      );
    case 'fileName-asc':
      return sorted.sort((a, b) => 
        (a.fileName || '').localeCompare(b.fileName || '')
      );
    case 'fileName-desc':
      return sorted.sort((a, b) => 
        (b.fileName || '').localeCompare(a.fileName || '')
      );
    case 'fileType-asc':
      return sorted.sort((a, b) => 
        (a.fileType || '').localeCompare(b.fileType || '')
      );
    case 'fileType-desc':
      return sorted.sort((a, b) => 
        (b.fileType || '').localeCompare(a.fileType || '')
      );
    default:
      return sorted;
  }
}

export default function GridControls({ elements, onSortedElements, isLoading }: GridControlsProps) {
  const [currentSort, setCurrentSort] = useState<SortOption>('shuffle');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const initialShuffleRef = useRef<any[] | null>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    const savedSort = sessionStorage.getItem(SORT_PREFERENCE_KEY) as SortOption | null;
    const hasInitialShuffle = sessionStorage.getItem(SESSION_KEY);
    
    if (savedSort && SORT_OPTIONS.some(opt => opt.value === savedSort)) {
      setCurrentSort(savedSort);
    } else if (!hasInitialShuffle) {
      setCurrentSort('shuffle');
    }
    
    setIsInitialized(true);
  }, []);

  useEffect(() => {
    if (!isInitialized || elements.length === 0 || isLoading) return;
    
    const hasInitialShuffle = sessionStorage.getItem(SESSION_KEY);
    
    if (!hasInitialShuffle && currentSort === 'shuffle') {
      const sessionSeed = Date.now();
      const shuffled = seededShuffle(elements, sessionSeed);
      initialShuffleRef.current = shuffled;
      onSortedElements(shuffled);
      sessionStorage.setItem(SESSION_KEY, 'true');
      sessionStorage.setItem(SORT_PREFERENCE_KEY, 'shuffle');
    } else if (currentSort === 'shuffle' && initialShuffleRef.current) {
      onSortedElements(initialShuffleRef.current);
    } else {
      const sorted = sortElements(elements, currentSort);
      onSortedElements(sorted);
    }
  }, [elements, currentSort, isInitialized, isLoading, onSortedElements]);

  const handleSortChange = useCallback((option: SortOption) => {
    setCurrentSort(option);
    setIsDropdownOpen(false);
    
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(SORT_PREFERENCE_KEY, option);
    }
    
    if (option === 'shuffle') {
      const shuffled = shuffleArray(elements);
      initialShuffleRef.current = shuffled;
      onSortedElements(shuffled);
    } else {
      const sorted = sortElements(elements, option);
      onSortedElements(sorted);
    }
  }, [elements, onSortedElements]);

  const handleReshuffle = useCallback(() => {
    const shuffled = shuffleArray(elements);
    initialShuffleRef.current = shuffled;
    onSortedElements(shuffled);
    setCurrentSort('shuffle');
    
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(SORT_PREFERENCE_KEY, 'shuffle');
    }
  }, [elements, onSortedElements]);

  const currentLabel = SORT_OPTIONS.find(opt => opt.value === currentSort)?.label || 'Sort';

  if (isLoading) {
    return null;
  }

  return (
    <div className="w-full flex items-center justify-between mb-4 font-[family-name:var(--font-albragrotesk)]">
      <div className="flex items-center gap-3">
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className="flex items-center gap-2 text-sm text-default-light dark:text-default-dark hover:text-selected-light dark:hover:text-selected-dark transition-colors cursor-pointer"
            aria-haspopup="listbox"
            aria-expanded={isDropdownOpen}
          >
            <span>{currentLabel}</span>
            <svg 
              width="12" 
              height="12" 
              viewBox="0 0 12 12" 
              fill="none" 
              xmlns="http://www.w3.org/2000/svg"
              className={`transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`}
            >
              <path 
                d="M3 4.5L6 7.5L9 4.5" 
                stroke="currentColor" 
                strokeWidth="1.5" 
                strokeLinecap="round" 
                strokeLinejoin="round"
              />
            </svg>
          </button>
          
          {isDropdownOpen && (
            <div 
              className="absolute top-full left-0 mt-1 bg-white dark:bg-black border border-default-light dark:border-default-dark rounded shadow-lg z-20 min-w-[180px]"
              role="listbox"
            >
              {SORT_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  onClick={() => handleSortChange(option.value)}
                  className={`w-full text-left px-3 py-2 text-sm transition-colors cursor-pointer ${
                    currentSort === option.value 
                      ? 'text-selected-light dark:text-selected-dark bg-gray-50 dark:bg-gray-900' 
                      : 'text-default-light dark:text-default-dark hover:text-selected-light dark:hover:text-selected-dark hover:bg-gray-50 dark:hover:bg-gray-900'
                  }`}
                  role="option"
                  aria-selected={currentSort === option.value}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}
        </div>
        
        {currentSort === 'shuffle' && (
          <button
            onClick={handleReshuffle}
            className="flex items-center gap-1 text-sm text-default-light dark:text-default-dark hover:text-selected-light dark:hover:text-selected-dark transition-colors cursor-pointer"
            title="Reshuffle"
          >
            <svg 
              width="16" 
              height="16" 
              viewBox="0 0 16 16" 
              fill="none" 
              xmlns="http://www.w3.org/2000/svg"
            >
              <path 
                d="M1 4H3.5C5.5 4 7 6 8 8C9 10 10.5 12 12.5 12H15M15 12L12 9M15 12L12 15M1 12H3.5C5.5 12 7 10 8 8C9 6 10.5 4 12.5 4H15M15 4L12 1M15 4L12 7" 
                stroke="currentColor" 
                strokeWidth="1.5" 
                strokeLinecap="round" 
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
