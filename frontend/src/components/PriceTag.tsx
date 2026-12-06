import { formatDeliveryDate, formatINR } from '../lib/format';

export function PriceTag({ price, deliveryDate, size = 'md' }: { price: number; deliveryDate?: string | null; size?: 'md' | 'lg' }) {
  return (
    <div>
      <div className={`font-semibold ${size === 'lg' ? 'text-4xl' : 'text-2xl'}`}>{formatINR(price)}</div>
      {deliveryDate && (
        <div className="text-sm">
          Delivery by <strong className="font-semibold">{formatDeliveryDate(deliveryDate)}</strong>
        </div>
      )}
    </div>
  );
}
