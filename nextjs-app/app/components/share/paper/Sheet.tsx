import React from 'react';
import { FIBRES, GRAIN, type PaperSettings } from '@/app/lib/paper';

/** A sheet of paper. Its texture lies under what's printed on it, never over a picture. */
export default function Sheet({ paper, className = '', style, children }: { paper: PaperSettings; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const { shadow: s } = paper;
  return (
    <div
      className={`relative isolate overflow-hidden bg-[rgb(var(--paper))] ${className}`}
      style={{
        borderRadius: paper.radius,
        boxShadow: `0 0 0 0.5px rgba(0,0,0,${0.1 * s}), 0 1px 2px rgba(0,0,0,${0.1 * s}), 0 10px 24px -8px rgba(0,0,0,${0.16 * s}), 0 40px 80px -32px rgba(0,0,0,${0.34 * s})`,
        ...style,
      }}
    >
      {children}
      <Texture image={GRAIN} amount={paper.grain} />
      <Texture image={FIBRES} amount={paper.fibres} />
    </div>
  );
}

function Texture({ image, amount }: { image: string; amount: number }) {
  // Above the footer's tint (-z-20), below everything printed.
  return amount > 0 ? <div aria-hidden className="pointer-events-none absolute inset-0 -z-10" style={{ backgroundImage: image, opacity: amount }} /> : null;
}
