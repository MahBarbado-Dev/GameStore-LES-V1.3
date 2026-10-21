export type User = {
  id: string;
  name: string;
  email: string;
  role: string;
};

export type Platform = {
  id: string;
  name: string;
  slug: string;
  productCount: number;
};

export type Product = {
  id: string;
  code: string;
  title: string;
  description: string;
  priceCents: number;
  stock: number;
  coverColor: string;
  platformName: string;
  platformSlug: string;
};

export type CartItem = {
  id: string;
  productId: string;
  title: string;
  platformName: string;
  platformSlug: string;
  priceCents: number;
  coverColor: string;
  quantity: number;
  stock: number;
  available: boolean;
  exceedsStock: boolean;
  lineTotalCents: number;
};

export type Cart = {
  items: CartItem[];
  itemCount: number;
  subtotalCents: number;
  hasIssues: boolean;
};

export type Address = {
  id: string;
  label: string;
  residenceType: string;
  streetType: string;
  street: string;
  number: string;
  neighborhood: string;
  zipCode: string;
  city: string;
  state: string;
  country: string;
  notes?: string | null;
};

export type CardInfo = {
  id: string;
  label: string;
  brandId: string;
  brandName: string;
  last4: string;
  printedName: string;
};

export type Coupon = {
  id: string;
  code: string;
  type: 'TROCA' | 'PROMOCIONAL';
  valueCents: number;
  expiresAt?: string | null;
};

export type ProfileData = {
  addresses: Address[];
  cards: CardInfo[];
  coupons: Coupon[];
  brands: { id: string; name: string }[];
};

export type Quote = {
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  itemCount: number;
  couponAppliedCents: number;
  exchangeCouponCents: number;
  remainingCents: number;
  couponIssue: string | null;
  requiresAddress: boolean;
  state: string | null;
};

export type OrderItem = {
  id: string;
  productId: string;
  title: string;
  platformName: string;
  unitPriceCents: number;
  quantity: number;
  totalCents: number;
};

export type CardPayment = {
  id: string;
  brandName: string;
  last4: string;
  printedName: string;
  amountCents: number;
};

export type Order = {
  id: string;
  number: string;
  status: string;
  createdAt: string;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  couponAppliedCents: number;
  cardsTotalCents: number;
  exchangeCouponCents: number;
  address: Omit<Address, 'id' | 'label'>;
  items: OrderItem[];
  cardPayments: CardPayment[];
  coupons: { id: string; code: string; type: string; valueCents: number }[];
  generatedCoupon: { id: string; code: string; valueCents: number; type: string } | null;
};

export type OrderSummary = {
  id: string;
  number: string;
  status: string;
  createdAt: string;
  totalCents: number;
  itemCount: number;
  titles: string[];
};
