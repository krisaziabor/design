'use client';

import { useEffect, useState } from 'react';
import { DialRoot, useDialKit } from 'dialkit';
import 'dialkit/styles.css';
import { PAPER, type PaperSettings } from '@/app/lib/paper';

type Range = [number, number, number, number];

/** DialKit panel for the paper. Localhost only; what's settled on goes into PAPER. */
export default function PaperDials({ paper, onChange }: { paper: PaperSettings; onChange: (p: PaperSettings) => void }) {
  const [config] = useState(() => ({
    layout: { type: 'select' as const, options: [{ value: 'scroll', label: 'One long sheet' }, { value: 'pages', label: 'Pages to flip' }], default: paper.layout },
    turning: {
      turn: { type: 'select' as const, options: [{ value: 'slide', label: 'Slide off the stack' }, { value: 'over', label: 'Turn over' }], default: PAPER.turn },
      turnMs: [PAPER.turnMs, 150, 1200, 10] as Range,
    },
    pictures: {
      phones: [PAPER.phones, 2, 5, 1] as Range,
      screens: [PAPER.screens, 1, 3, 1] as Range,
    },
    texture: {
      grain: [PAPER.grain, 0, 1, 0.05] as Range,
      fibres: [PAPER.fibres, 0, 1, 0.05] as Range,
    },
    sheet: {
      margin: [PAPER.margin, 0, 160, 4] as Range,
      width: [PAPER.width, 640, 1400, 20] as Range,
      pad: [PAPER.pad, 20, 120, 4] as Range,
      radius: [PAPER.radius, 0, 16, 1] as Range,
      shadow: [PAPER.shadow, 0, 1, 0.05] as Range,
    },
  }));
  const v = useDialKit('Paper', config);
  const { layout } = v;
  const { turn, turnMs } = v.turning;
  const { grain, fibres } = v.texture;
  const { phones, screens } = v.pictures;
  const { margin, width, pad, radius, shadow } = v.sheet;
  useEffect(() => {
    onChange({ layout, turn, turnMs, grain, fibres, margin, width, pad, phones, screens, radius, shadow } as PaperSettings);
  }, [layout, turn, turnMs, grain, fibres, margin, width, pad, phones, screens, radius, shadow, onChange]);
  return <DialRoot position="bottom-left" theme="light" />;
}
