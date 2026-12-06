import { Link } from 'react-router-dom';
import type { Book } from '../api';
import { CoverImage } from './CoverImage';
import { PriceTag } from './PriceTag';
import { BookmarkIcon, CartIcon } from './Icons';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useToast } from '../context/ToastContext';

interface Props {
  book: Book;
  /** Show Add to basket / wishlist buttons. */
  actions?: boolean;
  size?: 'md' | 'lg';
}

export function BookCard({ book, actions = true, size = 'md' }: Props) {
  const { addItem, busyBookId } = useCart();
  const wish = useWishlist();
  const toast = useToast();
  const wished = wish.has(book.id);

  const add = async () => {
    try {
      await addItem(book);
      toast.show(`Added "${book.title}" to your basket`, 'success');
    } catch (e) {
      toast.show((e as Error).message, 'error');
    }
  };

  return (
    <article className="flex gap-4" aria-label={book.title}>
      <Link to={`/books/${book.id}`} className="shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" aria-label={`View ${book.title}`}>
        <CoverImage src={book.coverImageUrl} title={book.title} className={size === 'lg' ? 'w-44' : 'w-28 sm:w-36'} />
      </Link>
      <div className="min-w-0 flex-1 text-sm">
        <h3 className="text-xl font-light leading-snug">
          <Link to={`/books/${book.id}`} className="hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{book.title}</Link>
        </h3>
        <p className="mt-1">
          by <Link to={`/?brand=${book.author.id}`} className="link">{book.author.name}</Link>
        </p>
        <p className="mt-3 text-muted">{book.description}</p>
        <p className="mt-3">{book.format}</p>
        <p className="mt-1">
          {book.categories.map((c, i) => (
            <span key={c.id}>
              {i > 0 && ', '}
              <Link to={`/?category=${c.slug}`} className="link">{c.name}</Link>
            </span>
          ))}
        </p>
        <div className="mt-3">
          <PriceTag price={book.price} deliveryDate={book.deliveryDate} />
        </div>
        {actions && (
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-primary !px-3 !py-2 text-xs" onClick={add} disabled={busyBookId === book.id || book.stock === 0} aria-label={`Add ${book.title} to basket`}>
              {book.stock === 0 ? 'Out of stock' : 'Add to basket'} <CartIcon width={16} height={16} />
            </button>
            <button
              type="button"
              className="btn-secondary !px-3 !py-2 text-xs"
              aria-pressed={wished}
              aria-label={wished ? `Remove ${book.title} from wishlist` : `Add ${book.title} to wishlist`}
              onClick={() => toast.show(wish.toggle(book) ? 'Saved to your wishlist' : 'Removed from your wishlist', 'info')}
            >
              <BookmarkIcon width={16} height={16} className={wished ? 'fill-current' : ''} />
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
