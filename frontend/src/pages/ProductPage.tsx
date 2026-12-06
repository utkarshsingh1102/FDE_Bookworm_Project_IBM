import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { BookCard } from '../components/BookCard';
import { CoverImage } from '../components/CoverImage';
import { PriceTag } from '../components/PriceTag';
import { BookmarkIcon, CartIcon } from '../components/Icons';
import { ErrorState } from '../components/EmptyState';
import { PageSpinner } from '../components/Spinner';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useWishlist } from '../context/WishlistContext';
import { useAsync } from '../lib/useAsync';

export default function ProductPage() {
  const { id } = useParams();
  const bookId = Number(id);
  const { data: book, loading, error, reload } = useAsync(() => api.book(bookId), [bookId]);
  const { addItem, busyBookId } = useCart();
  const wish = useWishlist();
  const toast = useToast();

  if (loading) return <PageSpinner label="Loading book" />;
  if (error || !book) return <ErrorState message={error ?? 'Book not found'} onRetry={reload} />;

  const wished = wish.has(book.id);
  const genre = book.categories[0];
  const add = async () => {
    try {
      await addItem(book);
      toast.show(`Added "${book.title}" to your basket`, 'success');
    } catch (e) {
      toast.show((e as Error).message, 'error');
    }
  };

  return (
    <div className="flex flex-col lg:flex-row">
      <div className="min-w-0 flex-1 p-4 lg:p-6">
        <Breadcrumbs trail={[{ label: 'Home', to: '/' }, ...(genre ? [{ label: genre.name, to: `/?category=${genre.slug}` }] : []), { label: book.title }]} />
        <div className="flex flex-col gap-8 md:flex-row">
          <CoverImage src={book.coverImageUrl} title={book.title} className="w-56 shrink-0 self-start md:w-72" />
          <div className="min-w-0 flex-1 text-sm">
            <h1 className="text-2xl font-light">{book.title}</h1>
            <p className="mt-2">by <Link to={`/?brand=${book.author.id}`} className="link">{book.author.name}</Link></p>
            <p className="mt-3 text-muted">{book.description}</p>
            <p className="mt-6">{book.format}</p>
            <p className="mt-1">
              {book.categories.map((c, i) => (
                <span key={c.id}>{i > 0 && ', '}<Link to={`/?category=${c.slug}`} className="link">{c.name}</Link></span>
              ))}
            </p>
            <div className="mt-6"><PriceTag price={book.price} deliveryDate={book.deliveryDate} size="lg" /></div>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" className="btn-primary min-w-40 justify-between" onClick={add} disabled={busyBookId === book.id || book.stock === 0}>
                {book.stock === 0 ? 'Out of stock' : 'Add to Cart'} <CartIcon width={18} height={18} />
              </button>
              <button type="button" className="btn-secondary min-w-40 justify-between" aria-pressed={wished} onClick={() => toast.show(wish.toggle(book) ? 'Saved to your wishlist' : 'Removed from your wishlist')}>
                {wished ? 'In Wishlist' : 'Add to Wishlist'} <BookmarkIcon width={18} height={18} className={wished ? 'fill-current' : ''} />
              </button>
            </div>
            <dl className="mt-8 grid max-w-md grid-cols-3 gap-4 text-sm">
              <div><dt className="text-muted">Language</dt><dd><Link to={`/?language=${encodeURIComponent(book.language)}`} className="link">{book.language}</Link></dd></div>
              <div><dt className="text-muted">Format</dt><dd className="font-semibold">{book.format}</dd></div>
              <div><dt className="text-muted">Availability</dt><dd className="font-semibold">{book.stock > 0 ? 'In stock' : 'Out of stock'}</dd></div>
            </dl>
          </div>
        </div>
        <section className="mt-10" aria-labelledby="about-writer">
          <h2 id="about-writer" className="mb-4 text-xl font-light">About the writer</h2>
          <div className="flex items-center gap-5">
            <div aria-hidden="true" className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-primary text-3xl font-semibold text-white">
              {book.author.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
            </div>
            <div className="text-sm">
              <h3 className="text-xl font-light">{book.author.name}</h3>
              <p className="mt-2 text-muted">Explore more titles from this writer in the Book Worm catalogue.</p>
              <Link to={`/?brand=${book.author.id}`} className="link mt-2 inline-block">See all books by {book.author.name}</Link>
            </div>
          </div>
        </section>
      </div>
      <aside aria-labelledby="related" className="border-t border-line p-4 lg:w-[420px] lg:border-l lg:border-t-0 lg:p-6">
        <h2 id="related" className="mb-5 text-xl font-light">Related Reads</h2>
        {book.relatedBooks.length === 0 ? <p className="text-sm text-muted">No related books yet.</p> : (
          <div className="space-y-6">{book.relatedBooks.slice(0, 4).map((b) => <BookCard key={b.id} book={b} actions={false} />)}</div>
        )}
      </aside>
    </div>
  );
}
