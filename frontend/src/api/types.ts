// Types mirror docs/openapi.yaml. Money = INR numbers, ids = numbers.
export type BookFormat = 'Paperback' | 'Hard Cover' | 'eBook';
export type OrderStatus = 'PLACED' | 'PAID' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
export type PaymentMethod = 'CREDIT_CARD' | 'DEBIT_CARD' | 'UPI' | 'WALLET';
export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
export type SortOption = 'relevance' | 'price_asc' | 'price_desc' | 'newest';

export interface User {
  id: number;
  email: string;
  name: string;
  giftPoints: number;
  walletBalance: number;
}
export interface AuthResponse {
  token: string;
  user: User;
}
export interface Category {
  id: number;
  name: string;
  slug: string;
  isPrimary: boolean;
  bookCount: number;
}
export interface Brand {
  id: number;
  name: string;
  bookCount: number;
}
export interface CategoryRef {
  id: number;
  name: string;
  slug: string;
}
export interface BrandRef {
  id: number;
  name: string;
}
export interface Book {
  id: number;
  title: string;
  author: BrandRef;
  description: string;
  price: number;
  language: string;
  format: BookFormat;
  coverImageUrl: string;
  stock: number;
  deliveryDays: number;
  deliveryDate: string;
  isBestseller: boolean;
  isNewLaunch: boolean;
  categories: CategoryRef[];
}
export interface BookDetail extends Book {
  relatedBooks: Book[];
}
export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
export interface HomeSections {
  recommended: Book[];
  bestsellers: Book[];
  newLaunches: Book[];
}
export interface CartItem {
  book: Book;
  quantity: number;
  lineTotal: number;
}
export interface PriceSummary {
  itemCount: number;
  subtotal: number;
  tax: number;
  deliveryCharge: number;
  couponCode?: string | null;
  couponDiscount: number;
  total: number;
}
export interface Cart {
  items: CartItem[];
  summary: PriceSummary;
}
export interface AddressInput {
  firstName: string;
  lastName: string;
  email: string;
  phoneCode?: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  pin: string;
  country?: string;
  isDefault?: boolean;
}
export interface Address extends AddressInput {
  id: number;
  phoneCode: string;
  country: string;
  isDefault: boolean;
}
export interface ShippingAddress {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  pin: string;
  country: string;
}
export interface CreateOrderRequest {
  addressId: number;
  giftPointsToRedeem?: number;
  couponCode?: string | null;
}
export interface OrderItem {
  bookId: number;
  title: string;
  price: number;
  quantity: number;
  lineTotal: number;
  book?: Book;
}
export interface Payment {
  id: number;
  method: PaymentMethod;
  status: PaymentStatus;
  amount: number;
  maskedReference?: string | null;
  transactionId?: string | null;
  createdAt: string;
  refundedAt?: string | null;
}
export interface Shipment {
  status: 'PENDING' | 'DISPATCHED' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED';
  carrier?: string | null;
  trackingNumber?: string | null;
  estimatedDelivery?: string | null;
}
export interface Order {
  id: number;
  status: OrderStatus;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  deliveryCharge: number;
  couponCode?: string | null;
  couponDiscount: number;
  giftPointsRedeemed: number;
  giftPointsEarned: number;
  total: number;
  shippingAddress: ShippingAddress;
  placedAt: string;
  paidAt?: string | null;
  cancelledAt?: string | null;
  expectedDelivery: string | null;
  canCancel: boolean;
  cancellableUntil?: string;
  payment?: Payment;
  shipment?: Shipment;
}
export interface PaymentMethodInfo {
  method: PaymentMethod;
  label: string;
  fields: string[];
}
export interface CardDetails {
  cardNumber: string;
  nameOnCard: string;
  expiry: string;
  cvv: string;
}
export interface UpiDetails {
  upiId: string;
}
export interface PaymentRequest {
  orderId: number;
  method: PaymentMethod;
  details?: CardDetails | UpiDetails;
}
export interface PaymentResult {
  payment: Payment;
  order: Order;
}
export interface GiftPoints {
  balance: number;
  pointValueInr: number;
  earnRule: string;
}
export interface BookQuery {
  q?: string;
  category?: string;
  brand?: number;
  language?: string;
  format?: BookFormat | '';
  minPrice?: number;
  maxPrice?: number;
  sort?: SortOption;
  page?: number;
  pageSize?: number;
}
