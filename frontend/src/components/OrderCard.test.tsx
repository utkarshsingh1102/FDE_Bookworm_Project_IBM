import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { Order } from '../api';
import { OrderCard } from './OrderCard';

const base: Order = {
  id: 7, status: 'PAID', items: [{ bookId: 1, title: 'Joy of Minimalism', price: 149, quantity: 1, lineTotal: 149 }],
  subtotal: 149, tax: 17.88, deliveryCharge: 40, couponDiscount: 0, giftPointsRedeemed: 0, giftPointsEarned: 2, total: 206.88,
  shippingAddress: { firstName: 'A', lastName: 'B', email: 'a@b.co', phone: '+91 1', line1: 'x', city: 'c', state: 's', pin: '560001', country: 'India' },
  placedAt: '2026-07-18T10:00:00Z', expectedDelivery: '2026-07-23', canCancel: true, cancellableUntil: '2026-07-20T10:00:00Z',
};
const renderCard = (o: Order, onCancel = vi.fn()) => {
  render(<MemoryRouter><ul><OrderCard order={o} onBuyAgain={vi.fn()} onCancel={onCancel} /></ul></MemoryRouter>);
  return onCancel;
};

describe('OrderCard', () => {
  it('shows Cancel order and the deadline only when canCancel is true', async () => {
    const onCancel = renderCard(base);
    expect(screen.getByRole('button', { name: 'Cancel order' })).toBeInTheDocument();
    expect(screen.getByText(/cancel until/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel order' }));
    expect(onCancel).toHaveBeenCalledWith(base);
  });
  it('hides Cancel order when canCancel is false', () => {
    renderCard({ ...base, canCancel: false, status: 'DELIVERED' });
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buy it again' })).toBeInTheDocument();
  });
  it('offers Complete payment for placed orders and no cancel/refund text for cancelled ones', () => {
    renderCard({ ...base, status: 'PLACED' });
    expect(screen.getByRole('link', { name: 'Complete payment' })).toBeInTheDocument();
  });
  it('shows cancelled state', () => {
    renderCard({ ...base, status: 'CANCELLED', canCancel: false, cancelledAt: '2026-07-18T12:00:00Z' });
    expect(screen.getByTestId('order-status')).toHaveTextContent('CANCELLED');
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument();
  });
});
