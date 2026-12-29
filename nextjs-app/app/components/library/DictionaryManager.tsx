'use client';

import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from '@/app/components/shell/toast';
import Dictionary, { type Manage } from '@/app/components/library/Dictionary';
import Menu from '@/app/components/shell/Menu';
import { useDialogs, type FieldSpec } from '@/app/components/shell/Dialog';
import type { LibraryCollection, LibraryTypeDef } from '@/app/lib/library-types';

const KIND_OPTIONS = [
  { value: 'theme', label: 'Theme' },
  { value: 'project', label: 'Project' },
];

function typeFields(t?: LibraryTypeDef): FieldSpec[] {
  return [
    { name: 'name', label: 'Name', value: t?.name, placeholder: 'Landing page', required: true },
    { name: 'summary', label: 'Summary', value: t?.summary ?? '', placeholder: 'One line, shown on hover' },
    { name: 'unit', label: 'Unit', value: t?.unit ?? '', placeholder: 'What one item of this Type is' },
    { name: 'verb', label: 'Someone…', value: t?.verb ?? '', placeholder: 'visits, operates, looks at…' },
    { name: 'referenceFor', label: 'Referenced for', value: t?.referenceFor ?? '', multiline: true },
    { name: 'examples', label: 'Examples', value: t?.examples.join(', ') ?? '', placeholder: 'Comma separated' },
  ];
}

function collectionFields(c?: LibraryCollection): FieldSpec[] {
  return [
    { name: 'name', label: 'Name', value: c?.name, placeholder: 'Editorial', required: true },
    { name: 'kind', label: 'Kind', value: c?.kind ?? 'theme', options: KIND_OPTIONS },
    { name: 'description', label: 'Description', value: c?.description ?? '', multiline: true },
  ];
}

async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? 'Something went wrong');
  return json;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** /dictionary with controls to add, edit and delete Types and Collections. */
export default function DictionaryManager({ types, collections }: { types: LibraryTypeDef[]; collections: LibraryCollection[] }) {
  const router = useRouter();
  const { form, confirm, dialog } = useDialogs();

  const manage = useMemo<Manage>(() => {
    const run = async (p: Promise<unknown>, done: string) => {
      try {
        await p;
        toast(done);
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Something went wrong');
      }
    };
    return {
      async newType() {
        const v = await form({ title: 'New Type', fields: typeFields(), confirmLabel: 'Create' });
        if (v) await run(send('/api/library-types', 'POST', v), `Added “${v.name.trim()}”`);
      },
      async editType(t) {
        const v = await form({ title: `Edit “${t.name}”`, fields: typeFields(t) });
        if (v) await run(send('/api/library-types', 'PATCH', { id: t.id, ...v }), 'Saved');
      },
      async deleteType(t) {
        const ok = await confirm({
          title: `Delete the Type “${t.name}”?`,
          body: t.count
            ? `${plural(t.count, 'item')} will be left without a Type. They stay in the library.`
            : 'Nothing is filed under it.',
          confirmLabel: 'Delete Type',
          destructive: true,
        });
        if (ok) await run(send('/api/library-types', 'DELETE', { id: t.id }), `Deleted “${t.name}”`);
      },
      async newCollection() {
        const v = await form({ title: 'New Collection', fields: collectionFields(), confirmLabel: 'Create' });
        if (v) await run(send('/api/library-collections', 'POST', v), `Added “${v.name.trim()}”`);
      },
      async editCollection(c) {
        const v = await form({ title: `Edit “${c.name}”`, fields: collectionFields(c) });
        if (v) await run(send('/api/library-collections', 'PATCH', { id: c.id, ...v }), 'Saved');
      },
      async deleteCollection(c) {
        const ok = await confirm({
          title: `Delete the Collection “${c.name}”?`,
          body: [c.count ? `${plural(c.count, 'item')} will leave it. They stay in the library.` : 'Nothing is in it.', c.shared && 'Its share link stops working.'].filter(Boolean).join(' '),
          confirmLabel: 'Delete Collection',
          destructive: true,
        });
        if (ok) await run(send('/api/library-collections', 'DELETE', { id: c.id }), `Deleted “${c.name}”`);
      },
      rowMenu(items, label) {
        return (
          <Menu
            label={label}
            items={items}
            triggerClassName="flex h-7 w-7 items-center justify-center rounded-box text-muted transition-colors duration-150 ease-out hover:bg-black/[0.04] hover:text-ink"
            trigger={
              <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
                <circle cx="3" cy="7" r="1.1" />
                <circle cx="7" cy="7" r="1.1" />
                <circle cx="11" cy="7" r="1.1" />
              </svg>
            }
          />
        );
      },
    };
  }, [confirm, form, router]);

  return (
    <>
      <Dictionary types={types} collections={collections} manage={manage} />
      {dialog}
    </>
  );
}
