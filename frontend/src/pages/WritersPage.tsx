import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { PageSpinner } from '../components/Spinner';
import { useAsync } from '../lib/useAsync';

export default function WritersPage() {
  const { data, loading, error, reload } = useAsync(() => api.brands(), []);
  const [filter, setFilter] = useState('');
  const list = (data?.items ?? []).filter((b) => b.name.toLowerCase().includes(filter.trim().toLowerCase()));
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-light">My Writers</h1>
      <div className="mb-6 max-w-md">
        <label htmlFor="writer-filter" className="mb-2 block text-xs">Find a writer</label>
        <input id="writer-filter" type="search" className="input" placeholder="Search writers" value={filter} onChange={(e) => setFilter(e.target.value)} />
      </div>
      {loading ? <PageSpinner label="Loading writers" /> : error ? <ErrorState message={error} onRetry={reload} /> : list.length === 0 ? (
        <EmptyState title="No writers found" message="Try a different name." />
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((w) => (
            <li key={w.id}>
              <Link to={`/?brand=${w.id}`} className="flex items-center justify-between bg-surface px-4 py-4 hover:bg-field focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <span>{w.name}</span>
                <span className="text-xs text-muted">{w.bookCount} {w.bookCount === 1 ? 'book' : 'books'}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
