import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../test/utils';
import Catalogue from './Catalogue';
import type { Book } from '../api';

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api');
  return { ...actual, api: { ...actual.api, categories: vi.fn(), home: vi.fn(), brands: vi.fn(), books: vi.fn() } };
});
import { api } from '../api';

const book = (id: number, title: string): Book => ({
  id, title, author: { id: 9, name: 'Arjun Patel' }, description: 'desc', price: 399, language: 'English', format: 'Paperback',
  coverImageUrl: 'http://x/y.png', stock: 3, deliveryDays: 3, deliveryDate: '2026-07-21', isBestseller: false, isNewLaunch: false,
  categories: [{ id: 1, name: 'Self-help', slug: 'self-help' }],
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.categories).mockResolvedValue({ items: [{ id: 1, name: 'Self-help', slug: 'self-help', isPrimary: true, bookCount: 2 }] });
  vi.mocked(api.brands).mockResolvedValue({ items: [] });
  vi.mocked(api.home).mockResolvedValue({ recommended: [book(1, 'The Art of Focus')], bestsellers: [book(2, 'Midnight')], newLaunches: [book(3, 'Joy')] });
  vi.mocked(api.books).mockResolvedValue({ items: [book(4, 'Filtered Book')], page: 1, pageSize: 12, total: 1, totalPages: 1 });
});

describe('Catalogue', () => {
  it('shows the three home sections with book details', async () => {
    renderApp(<Catalogue />);
    expect(await screen.findByRole('heading', { name: /Popular Picks|Recommended for You/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bestsellers this Month' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'New Launches' })).toBeInTheDocument();
    const card = screen.getByRole('article', { name: 'The Art of Focus' });
    expect(within(card).getByText('₹399')).toBeInTheDocument();
    expect(within(card).getByText(/21 Jul/)).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Arjun Patel' })).toBeInTheDocument();
  });

  it('sends the selected filters to GET /books', async () => {
    renderApp(<Catalogue />);
    await screen.findByText('Bestsellers this Month');
    await userEvent.selectOptions(screen.getByLabelText('Language'), 'Hindi');
    await userEvent.selectOptions(screen.getByLabelText('Format (Paperback, ebook etc)'), 'eBook');
    await userEvent.selectOptions(screen.getByLabelText('Price Range'), '200-399');
    await userEvent.selectOptions(screen.getByLabelText('Sort by'), 'price_asc');
    await waitFor(() =>
      expect(api.books).toHaveBeenLastCalledWith(expect.objectContaining({ language: 'Hindi', format: 'eBook', minPrice: 200, maxPrice: 399, sort: 'price_asc' })),
    );
    expect(await screen.findByText('Filtered Book')).toBeInTheDocument();
  });

  it('searches with a debounce and filters by category', async () => {
    renderApp(<Catalogue />);
    await screen.findByText('Bestsellers this Month');
    await userEvent.type(screen.getByLabelText('Search you want to read here'), 'focus');
    await waitFor(() => expect(api.books).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'focus' })));
    await userEvent.click(screen.getAllByRole('button', { name: 'Self-help' })[0]);
    await waitFor(() => expect(api.books).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'self-help' })));
  });

  it('shows an empty state when nothing matches', async () => {
    vi.mocked(api.books).mockResolvedValue({ items: [], page: 1, pageSize: 12, total: 0, totalPages: 1 });
    renderApp(<Catalogue />, '/?q=zzz');
    expect(await screen.findByText('No books match your filters')).toBeInTheDocument();
  });
});
