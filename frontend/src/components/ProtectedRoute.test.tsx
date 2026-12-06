import { Route, Routes } from 'react-router-dom';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../test/utils';
import { ProtectedRoute } from './ProtectedRoute';

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api');
  return { ...actual, api: { ...actual.api, me: vi.fn(), getCart: vi.fn() } };
});
import { api } from '../api';

const ui = (
  <Routes>
    <Route path="/login" element={<p>Login screen</p>} />
    <Route element={<ProtectedRoute />}>
      <Route path="/orders" element={<p>Secret orders</p>} />
    </Route>
  </Routes>
);

beforeEach(() => vi.clearAllMocks());

describe('ProtectedRoute', () => {
  it('redirects guests to the login page', () => {
    renderApp(ui, '/orders');
    expect(screen.getByText('Login screen')).toBeInTheDocument();
    expect(screen.queryByText('Secret orders')).not.toBeInTheDocument();
  });

  it('renders the page for a logged-in user', async () => {
    localStorage.setItem('bw_token', 't');
    vi.mocked(api.me).mockResolvedValue({ id: 1, email: 'a@b.co', name: 'A', giftPoints: 0, walletBalance: 0 });
    vi.mocked(api.getCart).mockResolvedValue({ items: [], summary: { itemCount: 0, subtotal: 0, tax: 0, deliveryCharge: 0, couponDiscount: 0, total: 0 } });
    renderApp(ui, '/orders');
    expect(await screen.findByText('Secret orders')).toBeInTheDocument();
  });
});
