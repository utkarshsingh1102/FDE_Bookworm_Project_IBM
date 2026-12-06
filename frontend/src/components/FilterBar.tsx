import type { ReactNode } from 'react';
import { ChevronDown, SearchIcon } from './Icons';

export interface Filters {
  q: string;
  language: string;
  format: string;
  price: string;
  sort: string;
}

export const PRICE_RANGES: { value: string; label: string; min?: number; max?: number }[] = [
  { value: '', label: 'All' },
  { value: '0-199', label: 'Under ₹200', min: 0, max: 199 },
  { value: '200-399', label: '₹200 - ₹399', min: 200, max: 399 },
  { value: '400-599', label: '₹400 - ₹599', min: 400, max: 599 },
  { value: '600-', label: '₹600 & above', min: 600 },
];
const SORTS = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'newest', label: 'Newest' },
];
const LANGUAGES = ['English', 'Hindi'];
const FORMATS = ['Paperback', 'Hard Cover', 'eBook'];

function Box({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="relative bg-field px-4 pb-2 pt-3 border-b border-line focus-within:outline focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-primary">
      <label htmlFor={htmlFor} className="block text-xs">{label}</label>
      {children}
    </div>
  );
}

function SelectBox({ id, label, value, onChange, options }: { id: string; label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <Box label={label} htmlFor={id}>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full cursor-pointer appearance-none bg-transparent pr-6 text-sm text-muted focus:outline-none [&>option]:bg-surface [&>option]:text-fg">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute bottom-3 right-4" />
    </Box>
  );
}

export function FilterBar({ filters, onChange }: { filters: Filters; onChange: (patch: Partial<Filters>) => void }) {
  return (
    <form role="search" aria-label="Filter books" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[1.35fr_1fr_1.25fr_1fr_1fr]" onSubmit={(e) => e.preventDefault()}>
      <Box label="Search you want to read here" htmlFor="filter-search">
        <div className="mt-1 flex items-center gap-2">
          <input id="filter-search" type="search" placeholder="Search" value={filters.q} onChange={(e) => onChange({ q: e.target.value })} className="w-full bg-transparent text-sm text-fg placeholder:text-muted focus:outline-none" />
          <SearchIcon width={18} height={18} />
        </div>
      </Box>
      <SelectBox id="filter-language" label="Language" value={filters.language} onChange={(v) => onChange({ language: v })} options={[{ value: '', label: 'All' }, ...LANGUAGES.map((l) => ({ value: l, label: l }))]} />
      <SelectBox id="filter-format" label="Format (Paperback, ebook etc)" value={filters.format} onChange={(v) => onChange({ format: v })} options={[{ value: '', label: 'All' }, ...FORMATS.map((l) => ({ value: l, label: l }))]} />
      <SelectBox id="filter-price" label="Price Range" value={filters.price} onChange={(v) => onChange({ price: v })} options={PRICE_RANGES} />
      <SelectBox id="filter-sort" label="Sort by" value={filters.sort} onChange={(v) => onChange({ sort: v })} options={SORTS} />
    </form>
  );
}
