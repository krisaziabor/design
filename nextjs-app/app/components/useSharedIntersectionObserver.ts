import { useEffect, useRef, useCallback, useState } from 'react';

interface ObserverEntry {
  target: Element;
  isIntersecting: boolean;
}

interface SharedObserverOptions {
  root?: Element | null;
  rootMargin?: string;
  threshold?: number | number[];
}

class SharedIntersectionObserver {
  private observer: IntersectionObserver | null = null;
  private callbacks = new Map<Element, (entry: ObserverEntry) => void>();
  private options: SharedObserverOptions;

  constructor(options: SharedObserverOptions = {}) {
    this.options = options;
  }

  private createObserver() {
    if (this.observer) return;

    this.observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const callback = this.callbacks.get(entry.target);
          if (callback) {
            callback({
              target: entry.target,
              isIntersecting: entry.isIntersecting,
            });
          }
        });
      },
      this.options
    );
  }

  observe(element: Element, callback: (entry: ObserverEntry) => void) {
    this.createObserver();
    this.callbacks.set(element, callback);
    this.observer!.observe(element);
  }

  unobserve(element: Element) {
    this.callbacks.delete(element);
    if (this.observer) {
      this.observer.unobserve(element);
    }
  }

  disconnect() {
    this.callbacks.clear();
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
  }
}

// Global shared observer instance
let sharedObserver: SharedIntersectionObserver | null = null;

export function useSharedIntersectionObserver(
  options: SharedObserverOptions = {}
): [(ref: React.RefObject<HTMLElement>) => void, boolean] {
  const [inView, setInView] = useState(false);
  const elementRef = useRef<HTMLElement | null>(null);

  const setRef = useCallback((ref: React.RefObject<HTMLElement>) => {
    if (ref?.current) {
      elementRef.current = ref.current;
      
      // Create shared observer if it doesn't exist
      if (!sharedObserver) {
        sharedObserver = new SharedIntersectionObserver(options);
      }

      // Observe the element
      sharedObserver.observe(ref.current, (entry) => {
        setInView(entry.isIntersecting);
      });
    }
  }, [options]);

  useEffect(() => {
    return () => {
      if (elementRef.current && sharedObserver) {
        sharedObserver.unobserve(elementRef.current);
      }
    };
  }, []);

  return [setRef, inView];
} 