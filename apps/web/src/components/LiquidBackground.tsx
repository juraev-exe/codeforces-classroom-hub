'use client';

import { useEffect } from 'react';

const GLASS = '.glass-panel, .glass-panel-elevated, .glass-card, .glass-card-interactive';

/** The moving colour behind every page. Also lights up the glass surface under the mouse. */
export function LiquidBackground() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let frame = 0;
    let lit: HTMLElement | null = null;

    const move = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const surface = (e.target as Element).closest<HTMLElement>(GLASS);
        if (lit && lit !== surface) {
          lit.style.removeProperty('--mx');
          lit.style.removeProperty('--my');
        }
        lit = surface;
        if (!surface) return;
        const box = surface.getBoundingClientRect();
        surface.style.setProperty('--mx', `${e.clientX - box.left}px`);
        surface.style.setProperty('--my', `${e.clientY - box.top}px`);
      });
    };

    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
    };
  }, []);

  return (
    <div className="liquid-bg print:hidden" aria-hidden="true">
      {[1, 2, 3].map((n) => (
        <span key={n} className={`liquid-blob liquid-blob-${n}`} />
      ))}
    </div>
  );
}
