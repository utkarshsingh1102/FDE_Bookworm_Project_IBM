import { Link } from 'react-router-dom';
import type { CartItem } from '../api';
import { CoverImage } from './CoverImage';
import { PriceTag } from './PriceTag';
import { QuantityStepper } from './QuantityStepper';
import { TrashIcon } from './Icons';

interface Props {
  item: CartItem;
  busy?: boolean;
  onQuantity: (q: number) => void;
  onRemove: () => void;
}

export function CartLine({ item, busy, onQuantity, onRemove }: Props) {
  const { book } = item;
  return (
    <li className="flex gap-5" aria-label={book.title}>
      <Link to={`/books/${book.id}`} aria-label={`View ${book.title}`} className="shrink-0"><CoverImage src={book.coverImageUrl} title={book.title} className="w-28 sm:w-44" /></Link>
      <div className="min-w-0 flex-1 text-sm">
        <h3 className="text-xl font-light"><Link to={`/books/${book.id}`} className="hover:underline">{book.title}</Link></h3>
        <p className="mt-1">by <Link to={`/?brand=${book.author.id}`} className="link">{book.author.name}</Link></p>
        <p className="mt-2 text-muted">{book.description}</p>
        <p className="mt-3">{book.format}</p>
        <p className="mt-1">{book.categories.map((c, i) => <span key={c.id}>{i > 0 && ', '}<Link to={`/?category=${c.slug}`} className="link">{c.name}</Link></span>)}</p>
        <div className="mt-3"><PriceTag price={book.price} deliveryDate={book.deliveryDate} /></div>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <QuantityStepper value={item.quantity} onChange={onQuantity} disabled={busy} label={`Quantity of ${book.title}`} />
          <button type="button" className="inline-flex items-center gap-1 text-xs text-muted hover:text-badge focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" onClick={onRemove} disabled={busy} aria-label={`Remove ${book.title} from cart`}>
            <TrashIcon width={16} height={16} /> Remove
          </button>
        </div>
      </div>
    </li>
  );
}
