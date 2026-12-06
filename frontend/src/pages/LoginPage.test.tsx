import { Route, Routes } from 'react-router-dom';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../test/utils';
import LoginPage from './LoginPage';

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api');
  return { ...actual, api: { ...actual.api, login: vi.fn(), me: vi.fn(), getCart: vi.fn() } };
});
import { api, ApiError } from '../api';

const ui = (
  <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/" element={<p>Home page</p>} />
  </Routes>
);
const user = { id: 1, email: 'demo@bookworm.test', name: 'Demo', giftPoints: 0, walletBalance: 0 };

beforeEach(() => vi.clearAllMocks());

describe('LoginPage', () => {
  it('validates fields before calling the API', async () => {
    renderApp(ui, '/login');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
    expect(api.login).not.toHaveBeenCalled();
  });

  it('logs in, stores the token and redirects', async () => {
    vi.mocked(api.login).mockResolvedValue({ token: 'jwt-123', user });
    vi.mocked(api.getCart).mockResolvedValue({ items: [], summary: { itemCount: 0, subtotal: 0, tax: 0, deliveryCharge: 0, couponDiscount: 0, total: 0 } });
    renderApp(ui, '/login');
    await userEvent.type(screen.getByLabelText('Email'), 'demo@bookworm.test');
    await userEvent.type(screen.getByLabelText('Password'), 'Password123!');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    await waitFor(() => expect(screen.getByText('Home page')).toBeInTheDocument());
    expect(api.login).toHaveBeenCalledWith('demo@bookworm.test', 'Password123!');
    expect(localStorage.getItem('bw_token')).toBe('jwt-123');
  });

  it('shows an error for bad credentials', async () => {
    vi.mocked(api.login).mockRejectedValue(new ApiError(401, 'UNAUTHORIZED', 'nope'));
    renderApp(ui, '/login');
    await userEvent.type(screen.getByLabelText('Email'), 'demo@bookworm.test');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password');
  });

  it('offers register and guest links', () => {
    renderApp(ui, '/login');
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register');
    expect(screen.getByRole('link', { name: 'Continue as guest' })).toHaveAttribute('href', '/');
  });
});
