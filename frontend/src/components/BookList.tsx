import type { Book } from '../api';
import { BookCard } from './BookCard';
import { BookCardSkeleton } from './Spinner';

export function BookGrid({ books, loading, skeletons = 3, actions = true }: { books: Book[]; loading?: boolean; skeletons?: number; actions?: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-2 2xl:grid-cols-3">
      {loading
        ? Array.from({ length: skeletons }, (_, i) => <BookCardSkeleton key={i} />)
        : books.map((b) => <BookCard key={b.id} book={b} actions={actions} />)}
    </div>
  );
}
