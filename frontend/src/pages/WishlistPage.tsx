import { Link } from 'react-router-dom';
import { BookGrid } from '../components/BookList';
import { EmptyState } from '../components/EmptyState';
import { useWishlist } from '../context/WishlistContext';

export default function WishlistPage() {
  const { items, remove } = useWishlist();
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-light">My Wishlist</h1>
      {items.length === 0 ? (
        <EmptyState title="Your wishlist is empty" message="Save books you want to read later." action={<Link to="/" className="btn-primary">Browse books</Link>} />
      ) : (
        <>
          <BookGrid books={items} />
          <ul className="mt-6 flex flex-wrap gap-3">
            {items.map((b) => (
              <li key={b.id}><button type="button" className="btn-secondary text-xs" onClick={() => remove(b.id)}>Remove &ldquo;{b.title}&rdquo;</button></li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
