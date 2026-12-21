export type JerseySize = 'P' | 'M' | 'G' | 'GG' | 'XG';

export const JERSEY_SIZES: JerseySize[] = ['P', 'M', 'G', 'GG', 'XG'];

export type ProductCategory =
  | 'clubes-brasileiros'
  | 'clubes-europeus'
  | 'internacionais'
  | 'selecoes'
  | 'retro'
  | 'jogadores'
  | 'versao-torcedor'
  | 'versao-jogador'
  | 'masculinas'
  | 'femininas'
  | 'infantis';

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  'clubes-brasileiros': 'Clubes Brasileiros',
  'clubes-europeus': 'Clubes Europeus',
  internacionais: 'Internacionais',
  selecoes: 'Seleções',
  retro: 'Retrô',
  jogadores: 'Camisas de Jogadores',
  'versao-torcedor': 'Versão Torcedor',
  'versao-jogador': 'Versão Jogador',
  masculinas: 'Masculinas',
  femininas: 'Femininas',
  infantis: 'Infantis',
};

export type JerseyPattern = 'solid' | 'stripes-vertical' | 'stripes-horizontal' | 'half' | 'sash' | 'chevron';

export interface ProductVisualSpec {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  pattern: JerseyPattern;
  monogram: string;
  collarStyle: 'crew' | 'v' | 'polo';
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  club: string;
  league: string;
  country: string;
  season: string;
  model: string;
  version: 'Torcedor' | 'Jogador' | 'Retrô';
  gender: 'Masculina' | 'Feminina' | 'Infantil' | 'Unissex';
  description: string;
  price: number;
  promoPrice: number | null;
  weightKg: number;
  heightCm: number;
  widthCm: number;
  lengthCm: number;
  categories: ProductCategory[];
  images: string[];
  visualSpec: ProductVisualSpec;
  stockBySize: Record<JerseySize, number>;
  featured: boolean;
  bestseller: boolean;
  newRelease: boolean;
  specialOffer: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  productId: string;
  size: JerseySize;
  quantity: number;
}

export interface ShippingOption {
  id: string;
  name: string;
  carrier: string;
  price: number;
  daysMin: number;
  daysMax: number;
  free: boolean;
  toBeArranged?: boolean;
}

export interface ShippingQuote {
  cep: string;
  street: string;
  neighborhood: string;
  city: string;
  state: string;
  options: ShippingOption[];
  source: 'correios_api' | 'melhor_envio' | 'pending_config';
  requiresCarrierConfig?: boolean;
  message?: string;
}

export type PaymentGateway = 'mercadopago' | 'pagbank' | 'pagarme';
export type PaymentMethod = 'pix' | 'credit_card' | 'debit_card' | 'boleto' | 'digital_wallet';
export type PixKeyType = 'phone' | 'cpf' | 'cnpj' | 'email' | 'random';

export type OrderStatus =
  | 'aguardando_pagamento'
  | 'pagamento_confirmado'
  | 'em_separacao'
  | 'enviado'
  | 'entregue'
  | 'cancelado'
  | 'reembolsado';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  aguardando_pagamento: 'Aguardando Pagamento',
  pagamento_confirmado: 'Pagamento Confirmado',
  em_separacao: 'Em Separação',
  enviado: 'Enviado',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
  reembolsado: 'Reembolsado',
};

export interface OrderItem {
  productId: string;
  name: string;
  club: string;
  season: string;
  version: string;
  size: JerseySize;
  quantity: number;
  unitPrice: number;
  imageUrl?: string;
}

export interface CustomerInfo {
  fullName: string;
  cpf: string;
  email: string;
  phone: string;
  cep: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

export interface PaymentDetails {
  gateway: PaymentGateway;
  method: PaymentMethod;
  status: 'pending' | 'awaiting_gateway_config' | 'awaiting_manual_verification' | 'paid' | 'failed' | 'refunded';
  isStaticPix?: boolean;
  pixKeyDisplay?: string;
  pixKeyType?: PixKeyType;
  pixReceiverName?: string;
  providerPaymentId?: string;
  pixQrCodeBase64?: string;
  pixCopyPaste?: string;
  boletoUrl?: string;
  boletoBarcode?: string;
  checkoutUrl?: string;
  customerReportedPaidAt?: string;
  customerPaymentNote?: string;
  installments: number;
  installmentValue: number;
  pixDiscountAmount: number;
  message?: string;
  expiresAt?: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customer: CustomerInfo;
  items: OrderItem[];
  subtotal: number;
  discountCouponCode: string | null;
  couponDiscount: number;
  pixDiscount: number;
  shippingOption: ShippingOption;
  total: number;
  status: OrderStatus;
  payment: PaymentDetails;
  trackingCode: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrderValue: number;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  active: boolean;
}

export interface PromoBanner {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaTarget: string;
  imageUrl: string;
  active: boolean;
  order: number;
}

export interface CustomerReview {
  id: string;
  authorName: string;
  city: string;
  productName: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  orderNumber?: string;
  createdAt: string;
  approved: boolean;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  subtitle: string;
  whatsappNumber: string;
  instagramHandle: string;
  supportEmail: string;
  customDomain: string;
  originCep: string;
  freeShippingThreshold: number;
  freeShippingEnabled: boolean;
  pixKey: string;
  pixKeyType: PixKeyType;
  pixReceiverName: string;
  pixCity: string;
  activeGateway: PaymentGateway;
  pixDiscountPercent: number;
  maxInstallments: number;
  interestFreeInstallments: number;
  monthlyInterestRate: number;
  enablePix: boolean;
  enableCreditCard: boolean;
  enableDebitCard: boolean;
  enableBoleto: boolean;
  enableDigitalWallet: boolean;
  exchangePolicy: string;
  privacyPolicy: string;
  termsOfUse: string;
  shippingPolicy: string;
  faqs: FaqItem[];
}

export interface GatewayEnvStatus {
  mercadopago: boolean;
  pagbank: boolean;
  pagarme: boolean;
  melhorEnvio: boolean;
  correiosApi: boolean;
}

export interface AdminFinancialSummary {
  totalRevenue: number;
  paidRevenue: number;
  pendingRevenue: number;
  refundedTotal: number;
  totalOrders: number;
  paidOrders: number;
  pendingOrders: number;
  canceledOrders: number;
  averageTicket: number;
  byMethod: Array<{ method: PaymentMethod; count: number; total: number }>;
  byDay: Array<{ date: string; paid: number; pending: number; orders: number }>;
}

export interface PublicStorefrontData {
  products: Product[];
  banners: PromoBanner[];
  reviews: CustomerReview[];
  settings: StoreSettings;
  gatewayStatus: GatewayEnvStatus;
}

export type AppView = 'home' | 'catalog' | 'product' | 'checkout' | 'track' | 'admin';
