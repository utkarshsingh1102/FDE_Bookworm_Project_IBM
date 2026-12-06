import { useState } from 'react';
import type { Category } from '../api';
import { CloseIcon, MenuIcon } from './Icons';

interface Props {
  categories: Category[];
  selected: string;
  onSelect: (slug: string) => void;
}

export function Sidebar({ categories, selected, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const items = [{ id: 0, name: 'All', slug: '' }, ...categories];
  const list = (
    <ul>
      {items.map((c) => {
        const active = c.slug === selected;
        return (
          <li key={c.id}>
            <button
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => { onSelect(c.slug); setOpen(false); }}
              className={`block w-full border-l-[3px] px-4 py-[7px] text-left text-sm font-medium transition-colors hover:bg-field focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${active ? 'border-primary bg-field' : 'border-transparent'}`}
            >
              {c.name}
            </button>
          </li>
        );
      })}
    </ul>
  );
  return (
    <>
      {/* desktop: fixed-width list */}
      <nav aria-label="Categories" className="hidden w-[246px] shrink-0 pt-4 lg:block">{list}</nav>
      {/* mobile: drawer */}
      <div className="lg:hidden">
        <button type="button" className="btn-secondary w-full justify-start" aria-expanded={open} aria-controls="category-drawer" onClick={() => setOpen(true)}>
          <MenuIcon width={18} height={18} /> Category: {items.find((c) => c.slug === selected)?.name ?? 'All'}
        </button>
        {open && (
          <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Categories">
            <nav id="category-drawer" className="h-full w-72 max-w-[80%] overflow-y-auto bg-bg py-3 shadow-xl">
              <div className="flex items-center justify-between px-4 pb-2">
                <span className="text-sm font-semibold">Categories</span>
                <button type="button" aria-label="Close categories" onClick={() => setOpen(false)}><CloseIcon /></button>
              </div>
              {list}
            </nav>
            <button type="button" aria-label="Close categories" className="flex-1 bg-black/60" onClick={() => setOpen(false)} />
          </div>
        )}
      </div>
    </>
  );
}
