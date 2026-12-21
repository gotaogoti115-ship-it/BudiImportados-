import type { PaymentMethod, Product } from '../types';

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);
}

export function getEffectivePrice(product: Pick<Product, 'price' | 'promoPrice'>): number {
  if (product.promoPrice !== null && product.promoPrice > 0 && product.promoPrice < product.price) {
    return product.promoPrice;
  }
  return product.price;
}

export function getTotalStock(product: Product): number {
  return Object.values(product.stockBySize).reduce((sum, q) => sum + (Number(q) || 0), 0);
}

export function calculateInstallment(
  total: number,
  installments: number,
  interestFreeMax: number,
  monthlyRatePercent: number
): { value: number; total: number; interestFree: boolean } {
  if (installments <= 1) {
    return { value: total, total, interestFree: true };
  }
  if (installments <= interestFreeMax || monthlyRatePercent <= 0) {
    return { value: total / installments, total, interestFree: true };
  }
  const r = monthlyRatePercent / 100;
  const factor = (r * Math.pow(1 + r, installments)) / (Math.pow(1 + r, installments) - 1);
  const installmentValue = total * factor;
  return {
    value: installmentValue,
    total: installmentValue * installments,
    interestFree: false,
  };
}

export function formatCEP(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length > 5) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return digits;
}

export function formatCPF(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 11);
  if (d.length > 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  if (d.length > 6) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  if (d.length > 3) return `${d.slice(0, 3)}.${d.slice(3)}`;
  return d;
}

export function isValidCPF(raw: string): boolean {
  const cpf = raw.replace(/\D/g, '');
  if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(cpf[i], 10) * (10 - i);
  let check = (sum * 10) % 11;
  if (check === 10) check = 0;
  if (check !== parseInt(cpf[9], 10)) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(cpf[i], 10) * (11 - i);
  check = (sum * 10) % 11;
  if (check === 10) check = 0;
  return check === parseInt(cpf[10], 10);
}

export function formatPhone(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 11);
  if (d.length > 10) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length > 6) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  if (d.length > 2) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return d;
}

export function buildWhatsAppUrl(phoneRaw: string, message: string): string {
  const digits = phoneRaw.replace(/\D/g, '');
  const cleanPhone = digits.length >= 10 ? (digits.startsWith('55') ? digits : `55${digits}`) : '5511999999999';
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function isSafeMediaUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/api/uploads/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'pix':
      return 'PIX';
    case 'credit_card':
      return 'Cartão de Crédito';
    case 'debit_card':
      return 'Cartão de Débito';
    case 'boleto':
      return 'Boleto Bancário';
    case 'digital_wallet':
      return 'Carteira Digital';
  }
}

export function getGatewayLabel(gateway: string): string {
  switch (gateway) {
    case 'mercadopago':
      return 'Mercado Pago';
    case 'pagbank':
      return 'PagBank';
    case 'pagarme':
      return 'Pagar.me';
    default:
      return gateway;
  }
}

export function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
