import React, { useEffect, useRef, useState } from 'react';

/**
 * Keeps an element mounted through its exit transition so modals and overlays
 * fade and scale out smoothly before unmounting.
 */
export function usePresence(isOpen: boolean, durationMs = 280) {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(isOpen);

  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let timer: number | undefined;

    if (isOpen) {
      setShouldRender(true);
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setIsVisible(true);
        });
      });
    } else {
      setIsVisible(false);
      timer = window.setTimeout(() => {
        setShouldRender(false);
      }, durationMs);
    }

    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [isOpen, durationMs]);

  return { shouldRender, isVisible };
}

interface SmoothHeightProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Observes inner content height with ResizeObserver and smoothly interpolates
 * outer container height whenever dynamic sections grow, shrink, or swap.
 */
export const SmoothHeight: React.FC<SmoothHeightProps> = ({ children, className = '' }) => {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const hasMeasuredRef = useRef(false);
  const [heightPx, setHeightPx] = useState<number | null>(null);
  const [animateHeight, setAnimateHeight] = useState(false);

  useEffect(() => {
    const el = innerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const updateHeight = () => {
      const next = Math.ceil(el.getBoundingClientRect().height);
      if (!hasMeasuredRef.current) {
        hasMeasuredRef.current = true;
        setHeightPx(next);
        window.requestAnimationFrame(() => {
          setAnimateHeight(true);
        });
      } else {
        setHeightPx((prev) => (prev === next ? prev : next));
      }
    };

    updateHeight();

    const observer = new ResizeObserver(() => {
      updateHeight();
    });
    observer.observe(el);

    return () => observer.disconnect();
  }, []);

  return (
    <div
      className={`overflow-hidden ${
        animateHeight
          ? 'transition-[height] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'
          : ''
      } ${className}`}
      style={heightPx !== null ? { height: `${heightPx}px` } : undefined}
    >
      <div ref={innerRef} className="w-full">
        {children}
      </div>
    </div>
  );
};
