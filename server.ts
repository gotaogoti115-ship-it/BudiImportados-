import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  createGatewayPayment,
  getGatewayEnvStatus,
  verifyGatewayPaymentStatus,
} from './server/payments.ts';
import { lookupAndQuoteShipping } from './server/shipping.ts';
import { loadDatabase, saveDatabase, UPLOAD_DIR } from './server/store.ts';
import type {
  AdminFinancialSummary,
  Coupon,
  CustomerReview,
  JerseySize,
  Order,
  OrderStatus,
  PaymentGateway,
  PaymentMethod,
  Product,
  ProductCategory,
  PromoBanner,
  StoreSettings,
} from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Session secret stays in server memory only (never written to files)
const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// Simple in-memory rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { hash: derived, salt: usedSalt };
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', exp: Date.now() + SESSION_TTL_MS, jti: crypto.randomBytes(8).toString('hex') })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!timingSafeEqualStr(sig, expectedSig)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function getBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!verifySessionToken(token)) {
    res.status(401).json({ error: 'Sessão administrativa inválida ou expirada.' });
    return;
  }
  next();
}

function isSafeUrlOrPath(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/api/uploads/')) return true;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidCpfDigits(raw: string): boolean {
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

function computeInstallment(
  total: number,
  installments: number,
  interestFreeMax: number,
  monthlyRatePercent: number
): number {
  if (installments <= 1) return total;
  if (installments <= interestFreeMax || monthlyRatePercent <= 0) return total / installments;
  const r = monthlyRatePercent / 100;
  const factor = (r * Math.pow(1 + r, installments)) / (Math.pow(1 + r, installments) - 1);
  return total * factor;
}

function computeFinancialSummary(orders: Order[]): AdminFinancialSummary {
  let totalRevenue = 0;
  let paidRevenue = 0;
  let pendingRevenue = 0;
  let refundedTotal = 0;
  let paidOrders = 0;
  let pendingOrders = 0;
  let canceledOrders = 0;

  const methodMap = new Map<PaymentMethod, { count: number; total: number }>();
  const dayMap = new Map<string, { paid: number; pending: number; orders: number }>();

  for (const order of orders) {
    totalRevenue += order.total;
    const isPaid =
      order.payment.status === 'paid' ||
      order.status === 'pagamento_confirmado' ||
      order.status === 'em_separacao' ||
      order.status === 'enviado' ||
      order.status === 'entregue';
    const isRefunded = order.status === 'reembolsado' || order.payment.status === 'refunded';
    const isCanceled = order.status === 'cancelado';

    if (isRefunded) {
      refundedTotal += order.total;
      canceledOrders += 1;
    } else if (isCanceled) {
      canceledOrders += 1;
    } else if (isPaid) {
      paidRevenue += order.total;
      paidOrders += 1;
    } else {
      pendingRevenue += order.total;
      pendingOrders += 1;
    }

    const prevM = methodMap.get(order.payment.method) ?? { count: 0, total: 0 };
    methodMap.set(order.payment.method, { count: prevM.count + 1, total: prevM.total + order.total });

    const dateKey = order.createdAt.slice(0, 10);
    const prevD = dayMap.get(dateKey) ?? { paid: 0, pending: 0, orders: 0 };
    dayMap.set(dateKey, {
      paid: prevD.paid + (isPaid && !isRefunded && !isCanceled ? order.total : 0),
      pending: prevD.pending + (!isPaid && !isRefunded && !isCanceled ? order.total : 0),
      orders: prevD.orders + 1,
    });
  }

  return {
    totalRevenue: Number(totalRevenue.toFixed(2)),
    paidRevenue: Number(paidRevenue.toFixed(2)),
    pendingRevenue: Number(pendingRevenue.toFixed(2)),
    refundedTotal: Number(refundedTotal.toFixed(2)),
    totalOrders: orders.length,
    paidOrders,
    pendingOrders,
    canceledOrders,
    averageTicket: paidOrders > 0 ? Number((paidRevenue / paidOrders).toFixed(2)) : orders.length > 0 ? Number((totalRevenue / orders.length).toFixed(2)) : 0,
    byMethod: Array.from(methodMap.entries()).map(([method, v]) => ({
      method,
      count: v.count,
      total: Number(v.total.toFixed(2)),
    })),
    byDay: Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, v]) => ({
        date,
        paid: Number(v.paid.toFixed(2)),
        pending: Number(v.pending.toFixed(2)),
        orders: v.orders,
      })),
  };
}

function validateCoupon(codeRaw: string, subtotal: number, coupons: Coupon[]): { coupon: Coupon | null; discount: number; error?: string } {
  const code = codeRaw.trim().toUpperCase();
  if (!code) return { coupon: null, discount: 0 };
  const found = coupons.find((c) => c.code.toUpperCase() === code && c.active);
  if (!found) return { coupon: null, discount: 0, error: 'Cupom inválido ou inativo.' };
  if (found.expiresAt && new Date(`${found.expiresAt}T23:59:59Z`).getTime() < Date.now()) {
    return { coupon: null, discount: 0, error: 'Este cupom está expirado.' };
  }
  if (found.maxUses > 0 && found.usedCount >= found.maxUses) {
    return { coupon: null, discount: 0, error: 'Este cupom atingiu o limite de usos.' };
  }
  if (subtotal < found.minOrderValue) {
    return {
      coupon: null,
      discount: 0,
      error: `Pedido mínimo de R$ ${found.minOrderValue.toFixed(2).replace('.', ',')} para este cupom.`,
    };
  }
  const discount =
    found.type === 'percent' ? (subtotal * Math.min(100, Math.max(0, found.value))) / 100 : found.value;
  return { coupon: found, discount: Number(Math.min(subtotal, discount).toFixed(2)) };
}

// --- Zod Schemas ---
const categoryEnum = z.enum([
  'clubes-brasileiros',
  'clubes-europeus',
  'internacionais',
  'selecoes',
  'retro',
  'jogadores',
  'versao-torcedor',
  'versao-jogador',
  'masculinas',
  'femininas',
  'infantis',
]);

const productSchema = z.object({
  id: z.string().min(2).max(100).regex(/^[a-zA-Z0-9_-]+$/).optional(),
  sku: z.string().min(1).max(40),
  name: z.string().min(2).max(140),
  club: z.string().min(1).max(80),
  league: z.string().min(1).max(80),
  country: z.string().min(1).max(80),
  season: z.string().min(1).max(40),
  model: z.string().min(1).max(80),
  version: z.enum(['Torcedor', 'Jogador', 'Retrô']),
  gender: z.enum(['Masculina', 'Feminina', 'Infantil', 'Unissex']),
  description: z.string().min(5).max(2000),
  price: z.number().positive().max(20000),
  promoPrice: z.number().positive().max(20000).nullable(),
  weightKg: z.number().positive().max(50).optional().default(0.28),
  heightCm: z.number().positive().max(200).optional().default(4),
  widthCm: z.number().positive().max(200).optional().default(24),
  lengthCm: z.number().positive().max(200).optional().default(30),
  categories: z.array(categoryEnum).min(1).max(11),
  images: z.array(z.string().max(500).refine(isSafeUrlOrPath, 'URL de imagem inválida')).max(8),
  visualSpec: z.object({
    primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    pattern: z.enum(['solid', 'stripes-vertical', 'stripes-horizontal', 'half', 'sash', 'chevron']),
    monogram: z.string().min(1).max(5),
    collarStyle: z.enum(['crew', 'v', 'polo']),
  }),
  stockBySize: z.object({
    P: z.number().int().min(0).max(10000),
    M: z.number().int().min(0).max(10000),
    G: z.number().int().min(0).max(10000),
    GG: z.number().int().min(0).max(10000),
    XG: z.number().int().min(0).max(10000),
  }),
  featured: z.boolean(),
  bestseller: z.boolean(),
  newRelease: z.boolean(),
  specialOffer: z.boolean(),
  active: z.boolean(),
});

function computePackageDimensions(
  items: Array<{ productId: string; quantity: number }>,
  catalog: Product[]
): { weightKg: number; heightCm: number; widthCm: number; lengthCm: number } {
  let weightKg = 0;
  let heightCm = 0;
  let widthCm = 24;
  let lengthCm = 30;
  for (const item of items) {
    const prod = catalog.find((p) => p.id === item.productId);
    const w = prod?.weightKg ?? 0.28;
    const h = prod?.heightCm ?? 4;
    const wd = prod?.widthCm ?? 24;
    const ln = prod?.lengthCm ?? 30;
    weightKg += w * item.quantity;
    heightCm += h * item.quantity;
    widthCm = Math.max(widthCm, wd);
    lengthCm = Math.max(lengthCm, ln);
  }
  return {
    weightKg: Math.max(0.15, Number(weightKg.toFixed(3))),
    heightCm: Math.max(2, Math.min(100, Math.round(heightCm || 4))),
    widthCm: Math.max(11, Math.min(100, Math.round(widthCm))),
    lengthCm: Math.max(16, Math.min(100, Math.round(lengthCm))),
  };
}

const createOrderSchema = z.object({
  customer: z.object({
    fullName: z.string().min(3).max(140),
    cpf: z.string().min(11).max(18),
    email: z.string().email().max(140),
    phone: z.string().min(10).max(25),
    cep: z.string().min(8).max(12),
    street: z.string().min(2).max(180),
    number: z.string().min(1).max(24),
    complement: z.string().max(100).optional().default(''),
    neighborhood: z.string().max(100).optional().default(''),
    city: z.string().min(2).max(100),
    state: z.string().length(2),
  }),
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(100),
        size: z.enum(['P', 'M', 'G', 'GG', 'XG']),
        quantity: z.number().int().min(1).max(20),
      })
    )
    .min(1)
    .max(30),
  shippingOptionId: z.string().min(1).max(60),
  couponCode: z.string().max(40).optional().default(''),
  paymentMethod: z.enum(['pix', 'credit_card', 'debit_card', 'boleto', 'digital_wallet']),
  installments: z.number().int().min(1).max(12).optional().default(1),
  cardToken: z.string().max(300).optional(),
});

const couponSchema = z.object({
  code: z.string().min(2).max(32).regex(/^[a-zA-Z0-9_-]+$/),
  description: z.string().min(2).max(160),
  type: z.enum(['percent', 'fixed']),
  value: z.number().positive().max(10000),
  minOrderValue: z.number().min(0).max(50000),
  maxUses: z.number().int().min(0).max(100000),
  expiresAt: z.string().max(20),
  active: z.boolean(),
});

const bannerSchema = z.object({
  title: z.string().min(2).max(120),
  subtitle: z.string().max(220),
  ctaLabel: z.string().min(1).max(40),
  ctaTarget: z.string().min(1).max(60),
  imageUrl: z.string().max(500).refine(isSafeUrlOrPath, 'URL de imagem inválida'),
  active: z.boolean(),
  order: z.number().int().min(1).max(99),
});

const reviewSchema = z.object({
  authorName: z.string().min(2).max(100),
  city: z.string().min(2).max(80),
  productName: z.string().min(2).max(140),
  rating: z.number().int().min(1).max(5),
  comment: z.string().min(8).max(800),
  orderNumber: z.string().max(40).optional(),
});

const settingsSchema = z.object({
  storeName: z.string().min(2).max(80),
  tagline: z.string().min(2).max(140),
  subtitle: z.string().min(2).max(240),
  whatsappNumber: z.string().min(10).max(24),
  instagramHandle: z.string().max(80),
  supportEmail: z.string().email().max(140),
  customDomain: z.string().max(120),
  originCep: z.string().min(8).max(12),
  freeShippingThreshold: z.number().min(0).max(100000),
  freeShippingEnabled: z.boolean(),
  pixKey: z.string().max(120),
  pixKeyType: z.enum(['phone', 'cpf', 'cnpj', 'email', 'random']),
  pixReceiverName: z.string().max(80),
  pixCity: z.string().max(40),
  activeGateway: z.enum(['mercadopago', 'pagbank', 'pagarme']),
  pixDiscountPercent: z.number().min(0).max(40),
  maxInstallments: z.number().int().min(1).max(12),
  interestFreeInstallments: z.number().int().min(1).max(12),
  monthlyInterestRate: z.number().min(0).max(15),
  enablePix: z.boolean(),
  enableCreditCard: z.boolean(),
  enableDebitCard: z.boolean(),
  enableBoleto: z.boolean(),
  enableDigitalWallet: z.boolean(),
  exchangePolicy: z.string().max(5000),
  privacyPolicy: z.string().max(5000),
  termsOfUse: z.string().max(5000),
  shippingPolicy: z.string().max(5000),
  faqs: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        question: z.string().min(4).max(240),
        answer: z.string().min(4).max(1200),
      })
    )
    .max(30),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api/admin/upload', express.json({ limit: '8mb' }));
  app.use(express.json({ limit: '1mb' }));

  // Serve safe uploaded product images
  app.get('/api/uploads/:filename', (req, res) => {
    const filename = path.basename(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
      res.status(404).end();
      return;
    }
    const resolved = path.resolve(UPLOAD_DIR, filename);
    if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    const ext = path.extname(filename).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    fs.createReadStream(resolved).pipe(res);
  });

  // --- Public Storefront ---
  app.get('/api/storefront', (_req, res) => {
    const db = loadDatabase();
    res.json({
      products: db.products.filter((p) => p.active),
      banners: db.banners.filter((b) => b.active).sort((a, b) => a.order - b.order),
      reviews: db.reviews.filter((r) => r.approved),
      settings: db.settings,
      gatewayStatus: getGatewayEnvStatus(),
    });
  });

  // --- Shipping Quote (Real ViaCEP + Real Correios / Melhor Envio using actual product weight & dimensions) ---
  app.post('/api/shipping/quote', async (req, res) => {
    const parsed = z
      .object({
        cep: z.string().min(8).max(12),
        subtotal: z.number().min(0).max(100000),
        itemCount: z.number().int().min(1).max(100),
        items: z
          .array(z.object({ productId: z.string().min(1).max(100), quantity: z.number().int().min(1).max(30) }))
          .optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Informe um CEP válido com 8 dígitos.' });
      return;
    }
    try {
      const db = loadDatabase();
      const pkg =
        parsed.data.items && parsed.data.items.length > 0
          ? computePackageDimensions(parsed.data.items, db.products)
          : {
              weightKg: Math.max(0.28, parsed.data.itemCount * 0.28),
              heightCm: Math.min(100, Math.max(4, parsed.data.itemCount * 4)),
              widthCm: 24,
              lengthCm: 30,
            };
      const quote = await lookupAndQuoteShipping(parsed.data.cep, parsed.data.subtotal, pkg, db.settings);
      res.json(quote);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao consultar CEP.' });
    }
  });

  // --- Coupon Validation ---
  app.post('/api/coupons/validate', (req, res) => {
    const parsed = z
      .object({ code: z.string().min(1).max(40), subtotal: z.number().min(0).max(100000) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Cupom inválido.' });
      return;
    }
    const db = loadDatabase();
    const result = validateCoupon(parsed.data.code, parsed.data.subtotal, db.coupons);
    if (result.error || !result.coupon) {
      res.status(400).json({ error: result.error || 'Cupom inválido.' });
      return;
    }
    res.json({
      code: result.coupon.code,
      description: result.coupon.description,
      type: result.coupon.type,
      value: result.coupon.value,
      discount: result.discount,
    });
  });

  // --- Order Creation (Server-side pricing + real gateway charge creation) ---
  app.post('/api/orders', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`order:${clientIp}`, 15, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas em sequência. Aguarde um minuto.' });
      return;
    }

    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Verifique os dados informados no checkout.' });
      return;
    }

    const { customer, items, shippingOptionId, couponCode, paymentMethod, cardToken } = parsed.data;
    if (!isValidCpfDigits(customer.cpf)) {
      res.status(400).json({ error: 'CPF inválido. Confira os 11 dígitos.' });
      return;
    }

    const db = loadDatabase();
    const settings = db.settings;

    // Verify payment method is enabled
    const methodEnabled =
      (paymentMethod === 'pix' && settings.enablePix) ||
      (paymentMethod === 'credit_card' && settings.enableCreditCard) ||
      (paymentMethod === 'debit_card' && settings.enableDebitCard) ||
      (paymentMethod === 'boleto' && settings.enableBoleto) ||
      (paymentMethod === 'digital_wallet' && settings.enableDigitalWallet);
    if (!methodEnabled) {
      res.status(400).json({ error: 'Forma de pagamento indisponível no momento.' });
      return;
    }

    // Recompute items & subtotal from authoritative database catalog
    const orderItems: Order['items'] = [];
    let subtotal = 0;
    let totalItemCount = 0;

    for (const reqItem of items) {
      const product = db.products.find((p) => p.id === reqItem.productId && p.active);
      if (!product) {
        res.status(400).json({ error: 'Um dos produtos do carrinho não está mais disponível.' });
        return;
      }
      const stockAvail = product.stockBySize[reqItem.size] ?? 0;
      if (stockAvail < reqItem.quantity) {
        res.status(400).json({
          error: `Estoque insuficiente para ${product.name} (Tamanho ${reqItem.size}). Disponível: ${stockAvail}.`,
        });
        return;
      }
      const unitPrice =
        product.promoPrice !== null && product.promoPrice > 0 && product.promoPrice < product.price
          ? product.promoPrice
          : product.price;
      subtotal += unitPrice * reqItem.quantity;
      totalItemCount += reqItem.quantity;
      orderItems.push({
        productId: product.id,
        name: product.name,
        club: product.club,
        season: product.season,
        version: product.version,
        size: reqItem.size,
        quantity: reqItem.quantity,
        unitPrice,
        imageUrl: product.images[0] || undefined,
      });
    }

    subtotal = Number(subtotal.toFixed(2));

    // Recompute coupon server-side
    const couponResult = validateCoupon(couponCode, subtotal, db.coupons);
    if (couponCode.trim() && couponResult.error) {
      res.status(400).json({ error: couponResult.error });
      return;
    }
    const couponDiscount = couponResult.discount;

    // Recompute shipping server-side with actual product package dimensions
    let shippingOption;
    const pkg = computePackageDimensions(items, db.products);
    try {
      const quote = await lookupAndQuoteShipping(customer.cep, subtotal - couponDiscount, pkg, settings);
      shippingOption = quote.options.find((opt) => opt.id === shippingOptionId) || quote.options[0];
    } catch {
      const fallbackFree = settings.freeShippingEnabled && subtotal - couponDiscount >= settings.freeShippingThreshold;
      shippingOption = {
        id: fallbackFree ? 'frete-gratis' : 'a-combinar',
        name: fallbackFree ? 'Frete Grátis (Promoção da Loja)' : 'Frete a combinar (Correios via WhatsApp)',
        carrier: 'Correios',
        price: 0,
        daysMin: 0,
        daysMax: 0,
        free: fallbackFree,
        toBeArranged: !fallbackFree,
      };
    }

    const baseBeforePix = Math.max(0, subtotal - couponDiscount) + shippingOption.price;
    const pixDiscount =
      paymentMethod === 'pix' && settings.pixDiscountPercent > 0
        ? Number(((Math.max(0, subtotal - couponDiscount) * settings.pixDiscountPercent) / 100).toFixed(2))
        : 0;
    const total = Number(Math.max(0.01, baseBeforePix - pixDiscount).toFixed(2));

    const maxInst = Math.max(1, Math.min(12, settings.maxInstallments));
    const installments = paymentMethod === 'credit_card' ? Math.max(1, Math.min(maxInst, parsed.data.installments)) : 1;
    const installmentValue = Number(
      computeInstallment(total, installments, settings.interestFreeInstallments, settings.monthlyInterestRate).toFixed(2)
    );

    const now = new Date().toISOString();
    const orderId = crypto.randomUUID();
    const orderNumber = `DB-${String(1000 + db.orders.length + 1).padStart(4, '0')}`;

    const order: Order = {
      id: orderId,
      orderNumber,
      customer: {
        ...customer,
        cpf: customer.cpf.replace(/\D/g, ''),
        cep: customer.cep.replace(/\D/g, ''),
        phone: customer.phone.replace(/\D/g, ''),
        state: customer.state.toUpperCase(),
      },
      items: orderItems,
      subtotal,
      discountCouponCode: couponResult.coupon ? couponResult.coupon.code : null,
      couponDiscount,
      pixDiscount,
      shippingOption,
      total,
      status: 'aguardando_pagamento',
      payment: {
        gateway: settings.activeGateway,
        method: paymentMethod,
        status: 'pending',
        installments,
        installmentValue,
        pixDiscountAmount: pixDiscount,
        updatedAt: now,
      },
      trackingCode: '',
      notes: '',
      createdAt: now,
      updatedAt: now,
    };

    // Call real payment gateway layer (Mercado Pago / PagBank / Pagar.me)
    order.payment = await createGatewayPayment({
      order,
      method: paymentMethod,
      installments,
      installmentValue,
      pixDiscountAmount: pixDiscount,
      settings,
      customer: order.customer,
      cardToken,
    });

    if (order.payment.status === 'paid') {
      order.status = 'pagamento_confirmado';
    }

    // Decrement stock & coupon usage atomically
    for (const item of orderItems) {
      const prod = db.products.find((p) => p.id === item.productId);
      if (prod) {
        prod.stockBySize[item.size] = Math.max(0, (prod.stockBySize[item.size] ?? 0) - item.quantity);
        prod.updatedAt = now;
      }
    }
    if (couponResult.coupon) {
      couponResult.coupon.usedCount += 1;
    }

    db.orders.unshift(order);
    saveDatabase(db);

    // Return sanitized customer order view (mask CPF slightly except caller just submitted it)
    res.status(201).json({ order });
  });

  // --- Public Order Tracking ---
  app.post('/api/orders/track', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`track:${clientIp}`, 20, 60_000)) {
      res.status(429).json({ error: 'Muitas consultas. Tente novamente em instantes.' });
      return;
    }
    const parsed = z
      .object({
        orderNumber: z.string().min(4).max(30),
        identifier: z.string().min(4).max(140),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Informe o número do pedido e seu e-mail ou CPF.' });
      return;
    }
    const db = loadDatabase();
    const num = parsed.data.orderNumber.trim().toUpperCase();
    const ident = parsed.data.identifier.trim().toLowerCase();
    const identDigits = ident.replace(/\D/g, '');

    const order = db.orders.find((o) => {
      if (o.orderNumber.toUpperCase() !== num && o.id !== parsed.data.orderNumber.trim()) return false;
      const emailMatch = o.customer.email.toLowerCase() === ident;
      const cpfMatch = identDigits.length >= 4 && o.customer.cpf.endsWith(identDigits);
      return emailMatch || cpfMatch;
    });

    if (!order) {
      res.status(404).json({ error: 'Pedido não encontrado. Verifique o número e o e-mail ou CPF informado.' });
      return;
    }

    res.json({
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        items: order.items,
        subtotal: order.subtotal,
        couponDiscount: order.couponDiscount,
        pixDiscount: order.pixDiscount,
        shippingOption: order.shippingOption,
        total: order.total,
        trackingCode: order.trackingCode,
        payment: order.payment,
        cityState: `${order.customer.city} / ${order.customer.state}`,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
      },
    });
  });

  // --- Payment Status Poll (safe subset) ---
  app.get('/api/orders/:orderId/payment-status', async (req, res) => {
    const db = loadDatabase();
    const order = db.orders.find((o) => o.id === req.params.orderId);
    if (!order) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }

    // Re-verify live status with gateway if payment is still pending and has providerPaymentId
    if (order.payment.status === 'pending' && order.payment.providerPaymentId) {
      try {
        const verified = await verifyGatewayPaymentStatus(order.payment.gateway, order.payment.providerPaymentId);
        if (verified && verified !== order.payment.status) {
          order.payment.status = verified;
          order.payment.updatedAt = new Date().toISOString();
          if (verified === 'paid' && order.status === 'aguardando_pagamento') {
            order.status = 'pagamento_confirmado';
          }
          order.updatedAt = order.payment.updatedAt;
          saveDatabase(db);
        }
      } catch {
        // Keep current status on transient error
      }
    }

    res.json({
      status: order.status,
      paymentStatus: order.payment.status,
      trackingCode: order.trackingCode,
      updatedAt: order.updatedAt,
    });
  });

  // --- Customer reports static PIX transfer (never marks order as paid automatically!) ---
  app.post('/api/orders/:orderId/notify-pix', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`notify-pix:${clientIp}`, 10, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde um instante.' });
      return;
    }
    const parsed = z
      .object({ note: z.string().max(300).optional().default('') })
      .safeParse(req.body ?? {});
    const db = loadDatabase();
    const order = db.orders.find((o) => o.id === req.params.orderId);
    if (!order) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }
    if (order.payment.status === 'paid') {
      res.json({ order, message: 'Este pedido já está confirmado como pago.' });
      return;
    }
    const now = new Date().toISOString();
    order.payment.status = 'awaiting_manual_verification';
    order.payment.customerReportedPaidAt = now;
    if (parsed.success && parsed.data.note.trim()) {
      order.payment.customerPaymentNote = parsed.data.note.trim();
    }
    order.payment.updatedAt = now;
    order.updatedAt = now;
    saveDatabase(db);
    res.json({
      order,
      message:
        'Notificação de PIX registrada! Assim que nossa equipe confirmar o recebimento no banco, o status do pedido será atualizado automaticamente para Pagamento Confirmado.',
    });
  });

  // --- Payment Provider Webhooks (ALWAYS re-verified against provider API) ---
  app.post('/api/webhooks/payments/:provider', async (req, res) => {
    const provider = req.params.provider as PaymentGateway;
    if (!['mercadopago', 'pagbank', 'pagarme'].includes(provider)) {
      res.status(400).end();
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    let providerPaymentId = '';
    if (provider === 'mercadopago') {
      const dataObj = body.data as Record<string, unknown> | undefined;
      providerPaymentId = String(dataObj?.id ?? req.query['data.id'] ?? req.query.id ?? '');
    } else if (provider === 'pagbank') {
      providerPaymentId = String(body.id ?? '');
    } else if (provider === 'pagarme') {
      const dataObj = body.data as Record<string, unknown> | undefined;
      providerPaymentId = String(dataObj?.id ?? body.id ?? '');
    }

    if (!providerPaymentId) {
      res.status(200).json({ received: true });
      return;
    }

    const verifiedStatus = await verifyGatewayPaymentStatus(provider, providerPaymentId);
    if (!verifiedStatus) {
      res.status(200).json({ received: true, verified: false });
      return;
    }

    const db = loadDatabase();
    const order = db.orders.find(
      (o) => o.payment.gateway === provider && o.payment.providerPaymentId === providerPaymentId
    );
    if (order) {
      const now = new Date().toISOString();
      order.payment.status = verifiedStatus;
      order.payment.updatedAt = now;
      if (verifiedStatus === 'paid' && order.status === 'aguardando_pagamento') {
        order.status = 'pagamento_confirmado';
      } else if (verifiedStatus === 'refunded') {
        order.status = 'reembolsado';
      }
      order.updatedAt = now;
      saveDatabase(db);
    }

    res.status(200).json({ received: true, verified: true });
  });

  // --- Submit Real Customer Review ---
  app.post('/api/reviews', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`review:${clientIp}`, 5, 60_000)) {
      res.status(429).json({ error: 'Aguarde antes de enviar outra avaliação.' });
      return;
    }
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Preencha todos os campos da avaliação.' });
      return;
    }
    const db = loadDatabase();
    const matchedOrder = parsed.data.orderNumber
      ? db.orders.find((o) => o.orderNumber.toUpperCase() === parsed.data.orderNumber!.trim().toUpperCase())
      : undefined;

    const review: CustomerReview = {
      id: crypto.randomUUID(),
      authorName: parsed.data.authorName.trim(),
      city: parsed.data.city.trim(),
      productName: parsed.data.productName.trim(),
      rating: parsed.data.rating,
      comment: parsed.data.comment.trim(),
      verifiedPurchase: Boolean(matchedOrder),
      orderNumber: matchedOrder?.orderNumber,
      createdAt: new Date().toISOString(),
      // Wait for admin moderation unless verified purchase matched an existing order
      approved: Boolean(matchedOrder),
    };
    db.reviews.unshift(review);
    saveDatabase(db);
    res.status(201).json({
      review,
      message: review.approved
        ? 'Avaliação verificada e publicada com sucesso!'
        : 'Avaliação enviada! Será exibida após moderação da loja.',
    });
  });

  // --- Admin Auth (Username + Password + Recovery, zero hardcoded credentials) ---
  app.get('/api/admin/auth/status', (_req, res) => {
    const db = loadDatabase();
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      res.json({
        configured: true,
        mode: 'env',
        hasRecovery: Boolean(process.env.ADMIN_RECOVERY_CODE?.trim()),
      });
      return;
    }
    if (db.adminAuth) {
      res.json({
        configured: true,
        mode: 'local_hash',
        hasRecovery: Boolean(db.adminAuth.recoveryHash),
      });
      return;
    }
    res.json({ configured: false, mode: 'needs_bootstrap', hasRecovery: false });
  });

  app.post('/api/admin/auth/bootstrap', (req, res) => {
    const db = loadDatabase();
    if (process.env.ADMIN_PASSCODE?.trim() || db.adminAuth) {
      res.status(403).json({ error: 'As credenciais administrativas já foram configuradas.' });
      return;
    }
    const parsed = z
      .object({
        username: z.string().min(3).max(60).regex(/^[a-zA-Z0-9._-]+$/),
        password: z.string().min(8).max(120),
        recoveryCode: z.string().min(6).max(120).optional().or(z.literal('')),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Informe usuário válido (mín. 3 letras/números) e senha com mín. 8 caracteres.' });
      return;
    }
    const { hash, salt } = hashPassword(parsed.data.password);
    const recovery =
      parsed.data.recoveryCode && parsed.data.recoveryCode.trim().length >= 6
        ? hashPassword(parsed.data.recoveryCode.trim())
        : null;
    db.adminAuth = {
      username: parsed.data.username.trim(),
      passwordHash: hash,
      salt,
      recoveryHash: recovery?.hash,
      recoverySalt: recovery?.salt,
      claimedAt: new Date().toISOString(),
    };
    saveDatabase(db);
    res.json({ token: signSessionToken(), username: db.adminAuth.username, mode: 'local_hash' });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`admin-login:${clientIp}`, 10, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde um minuto.' });
      return;
    }
    const parsed = z
      .object({
        username: z.string().min(1).max(60).optional(),
        password: z.string().min(1).max(120),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Informe usuário e senha de acesso.' });
      return;
    }
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    const envUser = process.env.ADMIN_USERNAME?.trim();
    const db = loadDatabase();
    const inputUser = (parsed.data.username || '').trim();

    let valid = false;
    let activeUsername = 'admin';
    if (envPass) {
      const passOk = timingSafeEqualStr(parsed.data.password, envPass);
      const userOk = envUser ? timingSafeEqualStr(inputUser.toLowerCase(), envUser.toLowerCase()) : true;
      valid = passOk && userOk;
      activeUsername = envUser || inputUser || 'admin';
    } else if (db.adminAuth) {
      const { hash } = hashPassword(parsed.data.password, db.adminAuth.salt);
      const passOk = timingSafeEqualStr(hash, db.adminAuth.passwordHash);
      const userOk = db.adminAuth.username
        ? timingSafeEqualStr(inputUser.toLowerCase(), db.adminAuth.username.toLowerCase())
        : true;
      valid = passOk && userOk;
      activeUsername = db.adminAuth.username;
    } else {
      res.status(400).json({ error: 'Configure as credenciais administrativas iniciais primeiro.' });
      return;
    }

    if (!valid) {
      res.status(401).json({ error: 'Usuário ou senha incorretos.' });
      return;
    }
    res.json({ token: signSessionToken(), username: activeUsername });
  });

  app.post('/api/admin/auth/recover', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`admin-recover:${clientIp}`, 5, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde um minuto.' });
      return;
    }
    const parsed = z
      .object({
        recoveryCode: z.string().min(6).max(120),
        newUsername: z.string().min(3).max(60).regex(/^[a-zA-Z0-9._-]+$/).optional(),
        newPassword: z.string().min(8).max(120),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Informe o código de recuperação e uma nova senha (mín. 8 caracteres).' });
      return;
    }
    const envRecovery = process.env.ADMIN_RECOVERY_CODE?.trim();
    const db = loadDatabase();

    let recoveryValid = false;
    if (envRecovery) {
      recoveryValid = timingSafeEqualStr(parsed.data.recoveryCode.trim(), envRecovery);
    } else if (db.adminAuth?.recoveryHash && db.adminAuth?.recoverySalt) {
      const { hash } = hashPassword(parsed.data.recoveryCode.trim(), db.adminAuth.recoverySalt);
      recoveryValid = timingSafeEqualStr(hash, db.adminAuth.recoveryHash);
    }

    if (!recoveryValid) {
      res.status(401).json({ error: 'Código de recuperação inválido ou não configurado.' });
      return;
    }

    const { hash, salt } = hashPassword(parsed.data.newPassword);
    db.adminAuth = {
      username: parsed.data.newUsername?.trim() || db.adminAuth?.username || 'admin',
      passwordHash: hash,
      salt,
      recoveryHash: db.adminAuth?.recoveryHash,
      recoverySalt: db.adminAuth?.recoverySalt,
      claimedAt: new Date().toISOString(),
    };
    saveDatabase(db);
    res.json({ token: signSessionToken(), username: db.adminAuth.username });
  });

  app.put('/api/admin/auth/credentials', requireAdmin, (req, res) => {
    const parsed = z
      .object({
        currentPassword: z.string().min(1).max(120),
        newUsername: z.string().min(3).max(60).regex(/^[a-zA-Z0-9._-]+$/),
        newPassword: z.string().min(8).max(120).optional().or(z.literal('')),
        newRecoveryCode: z.string().min(6).max(120).optional().or(z.literal('')),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dados inválidos. Nova senha deve ter no mínimo 8 caracteres.' });
      return;
    }
    const db = loadDatabase();
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      res.status(400).json({
        error: 'As credenciais estão definidas pelas variáveis de ambiente ADMIN_USERNAME / ADMIN_PASSCODE no servidor.',
      });
      return;
    }
    if (!db.adminAuth) {
      res.status(400).json({ error: 'Conta administrativa ainda não configurada.' });
      return;
    }
    const { hash: curHash } = hashPassword(parsed.data.currentPassword, db.adminAuth.salt);
    if (!timingSafeEqualStr(curHash, db.adminAuth.passwordHash)) {
      res.status(401).json({ error: 'Senha atual incorreta.' });
      return;
    }
    const passRecord =
      parsed.data.newPassword && parsed.data.newPassword.length >= 8
        ? hashPassword(parsed.data.newPassword)
        : { hash: db.adminAuth.passwordHash, salt: db.adminAuth.salt };
    const recoveryRecord =
      parsed.data.newRecoveryCode && parsed.data.newRecoveryCode.trim().length >= 6
        ? hashPassword(parsed.data.newRecoveryCode.trim())
        : db.adminAuth.recoveryHash && db.adminAuth.recoverySalt
          ? { hash: db.adminAuth.recoveryHash, salt: db.adminAuth.recoverySalt }
          : null;

    db.adminAuth = {
      username: parsed.data.newUsername.trim(),
      passwordHash: passRecord.hash,
      salt: passRecord.salt,
      recoveryHash: recoveryRecord?.hash,
      recoverySalt: recoveryRecord?.salt,
      claimedAt: db.adminAuth.claimedAt,
    };
    saveDatabase(db);
    res.json({ username: db.adminAuth.username, message: 'Credenciais atualizadas com sucesso.' });
  });

  // --- Protected Admin Routes ---
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const db = loadDatabase();
    res.json({
      products: db.products,
      orders: db.orders,
      coupons: db.coupons,
      banners: db.banners.sort((a, b) => a.order - b.order),
      reviews: db.reviews,
      settings: db.settings,
      gatewayStatus: getGatewayEnvStatus(),
      financial: computeFinancialSummary(db.orders),
      adminUsername: process.env.ADMIN_USERNAME?.trim() || db.adminAuth?.username || 'admin',
      hasRecovery: Boolean(process.env.ADMIN_RECOVERY_CODE?.trim() || db.adminAuth?.recoveryHash),
    });
  });

  // Safe Product Image Upload
  app.post('/api/admin/upload', requireAdmin, (req, res) => {
    const parsed = z.object({ dataUrl: z.string().min(30).max(7_500_000) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Arquivo de imagem inválido ou muito grande (máx. 5MB).' });
      return;
    }
    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(parsed.data.dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Formato não suportado. Use JPG, PNG ou WEBP.' });
      return;
    }
    const mime = match[1];
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'A imagem excede o limite de 5MB.' });
      return;
    }

    // Verify magic bytes
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isWebp = buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!isJpeg && !isPng && !isWebp) {
      res.status(400).json({ error: 'Conteúdo do arquivo não corresponde a uma imagem válida.' });
      return;
    }

    const ext = isPng ? 'png' : isWebp ? 'webp' : 'jpg';
    const filename = `${crypto.randomUUID()}.${ext}`;
    const dest = path.resolve(UPLOAD_DIR, filename);
    if (!dest.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Destino inválido.' });
      return;
    }
    fs.writeFileSync(dest, buf);
    res.status(201).json({ url: `/api/uploads/${filename}`, mime });
  });

  // Products CRUD
  app.post('/api/admin/products', requireAdmin, (req, res) => {
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dados do produto inválidos.', details: parsed.error.flatten() });
      return;
    }
    const db = loadDatabase();
    const now = new Date().toISOString();
    const id =
      parsed.data.id ||
      `${parsed.data.club.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30)}-${Date.now().toString(36)}`;
    const product: Product = {
      ...parsed.data,
      id,
      createdAt: now,
      updatedAt: now,
    };
    db.products.unshift(product);
    saveDatabase(db);
    res.status(201).json({ product });
  });

  app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dados do produto inválidos.', details: parsed.error.flatten() });
      return;
    }
    const db = loadDatabase();
    const idx = db.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }
    const updated: Product = {
      ...db.products[idx],
      ...parsed.data,
      id: db.products[idx].id,
      createdAt: db.products[idx].createdAt,
      updatedAt: new Date().toISOString(),
    };
    db.products[idx] = updated;
    saveDatabase(db);
    res.json({ product: updated });
  });

  app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const prevLen = db.products.length;
    db.products = db.products.filter((p) => p.id !== req.params.id);
    if (db.products.length === prevLen) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }
    saveDatabase(db);
    res.json({ deleted: true });
  });

  // Orders Management
  app.put('/api/admin/orders/:id', requireAdmin, (req, res) => {
    const parsed = z
      .object({
        status: z
          .enum([
            'aguardando_pagamento',
            'pagamento_confirmado',
            'em_separacao',
            'enviado',
            'entregue',
            'cancelado',
            'reembolsado',
          ])
          .optional(),
        paymentStatus: z
          .enum(['pending', 'awaiting_manual_verification', 'awaiting_gateway_config', 'paid', 'failed', 'refunded'])
          .optional(),
        trackingCode: z.string().max(80).optional(),
        notes: z.string().max(1000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Atualização de pedido inválida.' });
      return;
    }
    const db = loadDatabase();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }
    const now = new Date().toISOString();
    if (parsed.data.status) {
      order.status = parsed.data.status as OrderStatus;
      if (parsed.data.status === 'pagamento_confirmado' && order.payment.status !== 'paid') {
        order.payment.status = 'paid';
      }
      if (parsed.data.status === 'reembolsado') {
        order.payment.status = 'refunded';
      }
    }
    if (parsed.data.paymentStatus) {
      order.payment.status = parsed.data.paymentStatus;
      order.payment.updatedAt = now;
    }
    if (typeof parsed.data.trackingCode === 'string') {
      order.trackingCode = parsed.data.trackingCode.trim();
    }
    if (typeof parsed.data.notes === 'string') {
      order.notes = parsed.data.notes.trim();
    }
    order.updatedAt = now;
    saveDatabase(db);
    res.json({ order, financial: computeFinancialSummary(db.orders) });
  });

  // Coupons CRUD
  app.post('/api/admin/coupons', requireAdmin, (req, res) => {
    const parsed = couponSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dados do cupom inválidos.' });
      return;
    }
    const db = loadDatabase();
    const coupon: Coupon = {
      id: crypto.randomUUID(),
      ...parsed.data,
      code: parsed.data.code.toUpperCase(),
      usedCount: 0,
    };
    db.coupons.unshift(coupon);
    saveDatabase(db);
    res.status(201).json({ coupon });
  });

  app.put('/api/admin/coupons/:id', requireAdmin, (req, res) => {
    const parsed = couponSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dados do cupom inválidos.' });
      return;
    }
    const db = loadDatabase();
    const idx = db.coupons.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Cupom não encontrado.' });
      return;
    }
    db.coupons[idx] = {
      ...db.coupons[idx],
      ...parsed.data,
      code: parsed.data.code.toUpperCase(),
    };
    saveDatabase(db);
    res.json({ coupon: db.coupons[idx] });
  });

  app.delete('/api/admin/coupons/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    db.coupons = db.coupons.filter((c) => c.id !== req.params.id);
    saveDatabase(db);
    res.json({ deleted: true });
  });

  // Banners CRUD
  app.post('/api/admin/banners', requireAdmin, (req, res) => {
    const parsed = bannerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dados do banner inválidos.' });
      return;
    }
    const db = loadDatabase();
    const banner: PromoBanner = { id: crypto.randomUUID(), ...parsed.data };
    db.banners.push(banner);
    saveDatabase(db);
    res.status(201).json({ banner });
  });

  app.put('/api/admin/banners/:id', requireAdmin, (req, res) => {
    const parsed = bannerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dados do banner inválidos.' });
      return;
    }
    const db = loadDatabase();
    const idx = db.banners.findIndex((b) => b.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Banner não encontrado.' });
      return;
    }
    db.banners[idx] = { ...db.banners[idx], ...parsed.data };
    saveDatabase(db);
    res.json({ banner: db.banners[idx] });
  });

  app.delete('/api/admin/banners/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    db.banners = db.banners.filter((b) => b.id !== req.params.id);
    saveDatabase(db);
    res.json({ deleted: true });
  });

  // Reviews Moderation / Admin Add
  app.post('/api/admin/reviews', requireAdmin, (req, res) => {
    const parsed = reviewSchema
      .extend({ verifiedPurchase: z.boolean().optional(), approved: z.boolean().optional() })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dados da avaliação inválidos.' });
      return;
    }
    const db = loadDatabase();
    const review: CustomerReview = {
      id: crypto.randomUUID(),
      authorName: parsed.data.authorName.trim(),
      city: parsed.data.city.trim(),
      productName: parsed.data.productName.trim(),
      rating: parsed.data.rating,
      comment: parsed.data.comment.trim(),
      verifiedPurchase: Boolean(parsed.data.verifiedPurchase),
      orderNumber: parsed.data.orderNumber,
      createdAt: new Date().toISOString(),
      approved: parsed.data.approved ?? true,
    };
    db.reviews.unshift(review);
    saveDatabase(db);
    res.status(201).json({ review });
  });

  app.put('/api/admin/reviews/:id', requireAdmin, (req, res) => {
    const parsed = z.object({ approved: z.boolean() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valor inválido.' });
      return;
    }
    const db = loadDatabase();
    const rev = db.reviews.find((r) => r.id === req.params.id);
    if (!rev) {
      res.status(404).json({ error: 'Avaliação não encontrada.' });
      return;
    }
    rev.approved = parsed.data.approved;
    saveDatabase(db);
    res.json({ review: rev });
  });

  app.delete('/api/admin/reviews/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    db.reviews = db.reviews.filter((r) => r.id !== req.params.id);
    saveDatabase(db);
    res.json({ deleted: true });
  });

  // Settings
  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Configurações inválidas.', details: parsed.error.flatten() });
      return;
    }
    const db = loadDatabase();
    db.settings = parsed.data as StoreSettings;
    saveDatabase(db);
    res.json({ settings: db.settings });
  });

  // --- Vite / Static Assets ---
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Rota não encontrada.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DIBES IMPORTADOS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
