'use client';

import React, { useState } from 'react';
import { useAutosave } from './autosave';

/**
 * Plain words written where they'll be read: no box until it's pointed at or in use, and it
 * takes up exactly the room its words do. Saves by itself.
 */
export default function EditableText({
  value,
  placeholder,
  label,
  max,
  save,
}: {
  value: string;
  placeholder: string;
  label: string;
  max: number;
  save: (value: string, leaving: boolean) => Promise<boolean>;
}) {
  const [text, setText] = useState(value);
  const { push, flush } = useAutosave(save);
  const type = 'col-start-1 row-start-1 min-w-0 whitespace-pre-wrap break-words';
  return (
    <span className="-mx-2 -my-1 grid rounded-box px-2 py-1 transition-colors duration-150 ease-out focus-within:bg-black/[0.03] hover:bg-black/[0.03]">
      {/* The same words underneath give the field its height. */}
      <span aria-hidden className={`${type} invisible`}>
        {(text || placeholder) + '\n'}
      </span>
      <textarea
        value={text}
        rows={1}
        maxLength={max}
        aria-label={label}
        placeholder={placeholder}
        onChange={(e) => {
          setText(e.target.value);
          push(e.target.value);
        }}
        onBlur={() => void flush()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') e.currentTarget.blur();
        }}
        className={`${type} h-full resize-none overflow-hidden bg-transparent p-0 text-ink outline-none placeholder:text-muted`}
      />
    </span>
  );
}
