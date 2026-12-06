import { PoolClient } from 'pg';
import { iso } from '../../utils/format';

export interface Shipment {
  status: string;
  carrier: string | null;
  trackingNumber: string | null;
  estimatedDelivery: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const mapShipment = (r: any): Shipment => ({
  status: r.status,
  carrier: r.carrier,
  trackingNumber: r.tracking_number,
  estimatedDelivery: r.estimated_delivery,
  shippedAt: iso(r.shipped_at),
  deliveredAt: iso(r.delivered_at),
});

/** Creates the shipment row for a freshly paid order (idempotent per order). */
export async function createShipment(
  c: PoolClient,
  order: { id: number; deliveryCharge: number; expectedDelivery: string | null },
): Promise<void> {
  const tracking = `BW${String(order.id).padStart(4, '0')}${Math.floor(Math.random() * 1e6).toString().padStart(6, '0')}`;
  await c.query(
    `INSERT INTO shipments (order_id, status, carrier, tracking_number, shipping_fee, estimated_delivery)
     VALUES ($1, 'PENDING', 'BlueDart', $2, $3, $4)
     ON CONFLICT (order_id) DO NOTHING`,
    [order.id, tracking, order.deliveryCharge, order.expectedDelivery],
  );
}

export async function cancelShipment(c: PoolClient, orderId: number): Promise<void> {
  await c.query("UPDATE shipments SET status = 'CANCELLED' WHERE order_id = $1", [orderId]);
}
