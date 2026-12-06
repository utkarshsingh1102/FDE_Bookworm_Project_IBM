import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, type BookQuery, type BookFormat, type SortOption } from '../api';
import { BookGrid } from '../components/BookList';
import { FilterBar, PRICE_RANGES, type Filters } from '../components/FilterBar';
import { Sidebar } from '../components/Sidebar';
import { Pagination } from '../components/Pagination';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useAsync, useDebounced } from '../lib/useAsync';

const PAGE_SIZE = 12;

export default function Catalogue() {
  const [sp, setSp] = useSearchParams();
  const { user } = useAuth();
  const category = sp.get('category') ?? '';
  const brand = sp.get('brand') ?? '';
  const page = Number(sp.get('page') ?? 1) || 1;
  const filters: Filters = {
    q: sp.get('q') ?? '',
    language: sp.get('language') ?? '',
    format: sp.get('format') ?? '',
    price: sp.get('price') ?? '',
    sort: sp.get('sort') ?? 'relevance',
  };

  // Search text is kept locally so typing is instant; the URL (and API) update after a pause.
  const [qInput, setQInput] = useState(filters.q);
  const debouncedQ = useDebounced(qInput, 300);
  useEffect(() => { setQInput(sp.get('q') ?? ''); }, [sp]);
  useEffect(() => {
    if (debouncedQ !== (sp.get('q') ?? '')) update({ q: debouncedQ }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);

  function update(patch: Record<string, string>, replace = false) {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) {
      if (v === '' || v === 'relevance') next.delete(k); else next.set(k, v);
    }
    if (!('page' in patch)) next.delete('page');
    setSp(next, { replace });
  }

  const filtered = !!(category || brand || filters.q || filters.language || filters.format || filters.price || filters.sort !== 'relevance');
  const cats = useAsync(() => api.categories(true), []);
  const home = useAsync(() => api.home(), [user?.id]);
  const brands = useAsync(() => api.brands(), []);

  const query = useMemo<BookQuery>(() => {
    const range = PRICE_RANGES.find((r) => r.value === filters.price);
    return {
      q: filters.q || undefined,
      category: category || undefined,
      brand: brand ? Number(brand) : undefined,
      language: filters.language || undefined,
      format: (filters.format as BookFormat) || undefined,
      minPrice: range?.min,
      maxPrice: range?.max,
      sort: filters.sort as SortOption,
      page,
      pageSize: PAGE_SIZE,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);
  const results = useAsync(() => (filtered ? api.books(query) : Promise.resolve(null)), [JSON.stringify(query), filtered]);

  const brandName = brand ? brands.data?.items.find((b) => String(b.id) === brand)?.name ?? `Writer #${brand}` : '';
  const catName = category ? cats.data?.items.find((c) => c.slug === category)?.name ?? category : '';

  const onFilter = (patch: Partial<Filters>) => {
    if ('q' in patch) { setQInput(patch.q ?? ''); }
    const { q: _q, ...rest } = patch;
    void _q;
    if (Object.keys(rest).length) update(rest as Record<string, string>);
  };

  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      <div className="px-4 pt-4 lg:p-0">
        <Sidebar categories={cats.data?.items ?? []} selected={category} onSelect={(slug) => update({ category: slug, brand: '' })} />
      </div>
      <div className="min-w-0 flex-1 px-4 pb-12 lg:pl-0 lg:pr-4 lg:pt-4">
        <FilterBar filters={{ ...filters, q: qInput }} onChange={onFilter} />

        {!filtered && (
          <div className="mt-8 space-y-10">
            {home.error ? (
              <ErrorState message={home.error} onRetry={home.reload} />
            ) : (
              <>
                <Section title={user ? 'Recommended for You' : 'Popular Picks'} books={home.data?.recommended} loading={home.loading} />
                <Section title="Bestsellers this Month" books={home.data?.bestsellers} loading={home.loading} />
                <Section title="New Launches" books={home.data?.newLaunches} loading={home.loading} />
              </>
            )}
          </div>
        )}

        {filtered && (
          <section className="mt-8" aria-live="polite">
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-light">
                {brandName ? `Books by ${brandName}` : catName ? catName : filters.q ? `Results for "${filters.q}"` : 'Books'}
              </h1>
              {results.data && <span className="text-sm text-muted">{results.data.total} found</span>}
              <button type="button" className="link text-sm" onClick={() => { setQInput(''); setSp(new URLSearchParams()); }}>Clear all filters</button>
            </div>
            {results.error ? (
              <ErrorState message={results.error} onRetry={results.reload} />
            ) : !results.loading && results.data && results.data.items.length === 0 ? (
              <EmptyState title="No books match your filters" message="Try a different search term or clear some filters." />
            ) : (
              <BookGrid books={results.data?.items ?? []} loading={results.loading} skeletons={6} />
            )}
            {results.data && <Pagination page={results.data.page} totalPages={results.data.totalPages} onChange={(p) => update({ page: String(p) })} />}
          </section>
        )}
      </div>
    </div>
  );
}

function Section({ title, books, loading }: { title: string; books?: import('../api').Book[]; loading: boolean }) {
  if (!loading && (!books || books.length === 0)) return null;
  return (
    <section aria-labelledby={`sec-${title.replace(/\W+/g, '-')}`}>
      <h2 id={`sec-${title.replace(/\W+/g, '-')}`} className="mb-5 text-2xl font-light">{title}</h2>
      <BookGrid books={books ?? []} loading={loading} />
    </section>
  );
}
