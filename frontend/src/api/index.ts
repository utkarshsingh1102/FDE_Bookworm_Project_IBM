import { request } from './client';
import type {
  Address, AddressInput, AuthResponse, Book, BookDetail, BookQuery, Brand, Cart, Category,
  CreateOrderRequest, GiftPoints, HomeSections, Order, Page, PaymentMethodInfo, PaymentRequest,
  PaymentResult, User,
} from './types';

export * from './types';
export { ApiError, tokenStore, API_URL, USE_MOCK, setUnauthorizedHandler } from './client';

export const api = {
  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: { email, password }, skipAuthHandler: true }),
  register: (name: string, email: string, password: string) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: { name, email, password }, skipAuthHandler: true }),
  me: () => request<User>('/auth/me'),

  categories: (primaryOnly = true) =>
    request<{ items: Category[] }>('/categories', { query: { primaryOnly } }),
  brands: () => request<{ items: Brand[] }>('/brands'),
  books: (q: BookQuery) => request<Page<Book>>('/books', { query: { ...q } }),
  home: () => request<HomeSections>('/books/home'),
  book: (id: number) => request<BookDetail>(`/books/${id}`),
  recommendations: (limit = 6) =>
    request<{ basedOn: 'ORDER_HISTORY' | 'POPULAR'; items: Book[] }>('/recommendations', { query: { limit } }),

  getCart: () => request<Cart>('/cart'),
  replaceCart: (items: { bookId: number; quantity: number }[], couponCode?: string | null) =>
    request<Cart>('/cart', { method: 'PUT', body: { items, couponCode: couponCode ?? null } }),
  clearCart: () => request<Cart>('/cart', { method: 'DELETE' }),
  addCartItem: (bookId: number, quantity = 1) =>
    request<Cart>('/cart/items', { method: 'POST', body: { bookId, quantity } }),
  updateCartItem: (bookId: number, quantity: number) =>
    request<Cart>(`/cart/items/${bookId}`, { method: 'PATCH', body: { quantity } }),
  removeCartItem: (bookId: number) => request<Cart>(`/cart/items/${bookId}`, { method: 'DELETE' }),

  addresses: () => request<{ items: Address[] }>('/addresses'),
  createAddress: (a: AddressInput) => request<Address>('/addresses', { method: 'POST', body: a }),

  orders: (page = 1, pageSize = 10) => request<Page<Order>>('/orders', { query: { page, pageSize } }),
  order: (id: number) => request<Order>(`/orders/${id}`),
  createOrder: (r: CreateOrderRequest) => request<Order>('/orders', { method: 'POST', body: r }),
  cancelOrder: (id: number) => request<Order>(`/orders/${id}/cancel`, { method: 'POST' }),
  buyAgain: (id: number) =>
    request<{ cart: Cart; skipped: { bookId: number; reason: 'OUT_OF_STOCK' | 'UNAVAILABLE' }[] }>(
      `/orders/${id}/buy-again`, { method: 'POST' }),

  paymentMethods: () =>
    request<{ methods: PaymentMethodInfo[]; walletBalance: number }>('/payments/methods'),
  pay: (r: PaymentRequest) => request<PaymentResult>('/payments', { method: 'POST', body: r }),
  giftPoints: () => request<GiftPoints>('/gift-points'),
};
