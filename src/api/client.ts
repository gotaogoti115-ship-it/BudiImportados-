import type {
  AdminFinancialSummary,
  Coupon,
  CustomerInfo,
  CustomerReview,
  GatewayEnvStatus,
  JerseySize,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  PromoBanner,
  PublicStorefrontData,
  ShippingQuote,
  StoreSettings,
} from '../types';

async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `Erro HTTP ${res.status}`);
  }
  return data as T;
}

export async function fetchStorefront(): Promise<PublicStorefrontData> {
  return requestJson<PublicStorefrontData>('/api/storefront');
}

export async function quoteShipping(
  cep: string,
  subtotal: number,
  itemCount: number,
  items?: Array<{ productId: string; quantity: number }>
): Promise<ShippingQuote> {
  return requestJson<ShippingQuote>('/api/shipping/quote', {
    method: 'POST',
    body: JSON.stringify({ cep, subtotal, itemCount, items }),
  });
}

export async function validateCouponApi(
  code: string,
  subtotal: number
): Promise<{ code: string; description: string; type: 'percent' | 'fixed'; value: number; discount: number }> {
  return requestJson('/api/coupons/validate', {
    method: 'POST',
    body: JSON.stringify({ code, subtotal }),
  });
}

export interface CreateOrderPayload {
  customer: CustomerInfo;
  items: Array<{ productId: string; size: JerseySize; quantity: number }>;
  shippingOptionId: string;
  couponCode?: string;
  paymentMethod: PaymentMethod;
  installments?: number;
  cardToken?: string;
}

export async function createOrderApi(payload: CreateOrderPayload): Promise<{ order: Order }> {
  return requestJson('/api/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function trackOrderApi(
  orderNumber: string,
  identifier: string
): Promise<{
  order: {
    id: string;
    orderNumber: string;
    status: OrderStatus;
    items: Order['items'];
    subtotal: number;
    couponDiscount: number;
    pixDiscount: number;
    shippingOption: Order['shippingOption'];
    total: number;
    trackingCode: string;
    payment: Order['payment'];
    cityState: string;
    createdAt: string;
    updatedAt: string;
  };
}> {
  return requestJson('/api/orders/track', {
    method: 'POST',
    body: JSON.stringify({ orderNumber, identifier }),
  });
}

export async function checkOrderPaymentStatus(
  orderId: string
): Promise<{ status: OrderStatus; paymentStatus: Order['payment']['status']; trackingCode: string; updatedAt: string }> {
  return requestJson(`/api/orders/${encodeURIComponent(orderId)}/payment-status`);
}

export async function submitReviewApi(payload: {
  authorName: string;
  city: string;
  productName: string;
  rating: number;
  comment: string;
  orderNumber?: string;
}): Promise<{ review: CustomerReview; message: string }> {
  return requestJson('/api/reviews', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function notifyPixPaidApi(
  orderId: string,
  note?: string
): Promise<{ order: Order; message: string }> {
  return requestJson(`/api/orders/${encodeURIComponent(orderId)}/notify-pix`, {
    method: 'POST',
    body: JSON.stringify({ note: note || '' }),
  });
}

// --- Admin API (Bearer token kept strictly in React memory) ---
function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

export async function fetchAdminAuthStatus(): Promise<{
  configured: boolean;
  mode: 'env' | 'local_hash' | 'needs_bootstrap';
  hasRecovery?: boolean;
}> {
  return requestJson('/api/admin/auth/status');
}

export async function bootstrapAdminApi(payload: {
  username: string;
  password: string;
  recoveryCode?: string;
}): Promise<{ token: string; username: string }> {
  return requestJson('/api/admin/auth/bootstrap', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginAdminApi(payload: {
  username: string;
  password: string;
}): Promise<{ token: string; username: string }> {
  return requestJson('/api/admin/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function recoverAdminApi(payload: {
  recoveryCode: string;
  newUsername?: string;
  newPassword: string;
}): Promise<{ token: string; username: string }> {
  return requestJson('/api/admin/auth/recover', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminCredentialsApi(
  token: string,
  payload: {
    currentPassword: string;
    newUsername: string;
    newPassword?: string;
    newRecoveryCode?: string;
  }
): Promise<{ username: string; message: string }> {
  return requestJson('/api/admin/auth/credentials', {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export interface AdminOverviewData {
  products: Product[];
  orders: Order[];
  coupons: Coupon[];
  banners: PromoBanner[];
  reviews: CustomerReview[];
  settings: StoreSettings;
  gatewayStatus: GatewayEnvStatus;
  financial: AdminFinancialSummary;
  adminUsername: string;
  hasRecovery: boolean;
}

export async function fetchAdminOverview(token: string): Promise<AdminOverviewData> {
  return requestJson('/api/admin/overview', { headers: authHeaders(token) });
}

export async function uploadProductImageApi(token: string, dataUrl: string): Promise<{ url: string }> {
  return requestJson('/api/admin/upload', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ dataUrl }),
  });
}

export async function createProductApi(token: string, product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>): Promise<{ product: Product }> {
  return requestJson('/api/admin/products', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(product),
  });
}

export async function updateProductApi(token: string, id: string, product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>): Promise<{ product: Product }> {
  return requestJson(`/api/admin/products/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify(product),
  });
}

export async function deleteProductApi(token: string, id: string): Promise<void> {
  await requestJson(`/api/admin/products/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

export async function updateOrderApi(
  token: string,
  id: string,
  payload: {
    status?: OrderStatus;
    paymentStatus?: Order['payment']['status'];
    trackingCode?: string;
    notes?: string;
  }
): Promise<{ order: Order; financial: AdminFinancialSummary }> {
  return requestJson(`/api/admin/orders/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export async function createCouponApi(token: string, coupon: Omit<Coupon, 'id' | 'usedCount'>): Promise<{ coupon: Coupon }> {
  return requestJson('/api/admin/coupons', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(coupon),
  });
}

export async function updateCouponApi(token: string, id: string, coupon: Omit<Coupon, 'id' | 'usedCount'>): Promise<{ coupon: Coupon }> {
  return requestJson(`/api/admin/coupons/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify(coupon),
  });
}

export async function deleteCouponApi(token: string, id: string): Promise<void> {
  await requestJson(`/api/admin/coupons/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

export async function createBannerApi(token: string, banner: Omit<PromoBanner, 'id'>): Promise<{ banner: PromoBanner }> {
  return requestJson('/api/admin/banners', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(banner),
  });
}

export async function updateBannerApi(token: string, id: string, banner: Omit<PromoBanner, 'id'>): Promise<{ banner: PromoBanner }> {
  return requestJson(`/api/admin/banners/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify(banner),
  });
}

export async function deleteBannerApi(token: string, id: string): Promise<void> {
  await requestJson(`/api/admin/banners/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

export async function createReviewAdminApi(
  token: string,
  payload: {
    authorName: string;
    city: string;
    productName: string;
    rating: number;
    comment: string;
    verifiedPurchase?: boolean;
    orderNumber?: string;
    approved?: boolean;
  }
): Promise<{ review: CustomerReview }> {
  return requestJson('/api/admin/reviews', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export async function toggleReviewApprovalApi(token: string, id: string, approved: boolean): Promise<{ review: CustomerReview }> {
  return requestJson(`/api/admin/reviews/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify({ approved }),
  });
}

export async function deleteReviewApi(token: string, id: string): Promise<void> {
  await requestJson(`/api/admin/reviews/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

export async function updateSettingsApi(token: string, settings: StoreSettings): Promise<{ settings: StoreSettings }> {
  return requestJson('/api/admin/settings', {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify(settings),
  });
}
