import QRCode from 'qrcode';
import type {
  CustomerInfo,
  GatewayEnvStatus,
  Order,
  PaymentDetails,
  PaymentGateway,
  PaymentMethod,
  StoreSettings,
} from '../src/types.ts';
import { buildStaticPixPayload } from './pix.ts';

export function getGatewayEnvStatus(): GatewayEnvStatus {
  return {
    mercadopago: Boolean(process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim()),
    pagbank: Boolean(process.env.PAGBANK_TOKEN?.trim()),
    pagarme: Boolean(process.env.PAGARME_SECRET_KEY?.trim()),
    melhorEnvio: Boolean(process.env.MELHOR_ENVIO_TOKEN?.trim()),
    correiosApi: Boolean(process.env.CORREIOS_TOKEN?.trim()),
  };
}

function getAppBaseUrl(): string {
  const raw = process.env.APP_URL?.trim() || '';
  if (raw.startsWith('https://') || raw.startsWith('http://')) {
    return raw.replace(/\/$/, '');
  }
  return '';
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  const firstName = parts[0] || 'Cliente';
  const lastName = parts.slice(1).join(' ') || 'Dibes';
  return { firstName, lastName };
}

function cleanDigits(val: string): string {
  return val.replace(/\D/g, '');
}

async function generateQrDataUrl(emv: string): Promise<string | undefined> {
  if (!emv) return undefined;
  try {
    return await QRCode.toDataURL(emv, {
      width: 320,
      margin: 2,
      color: { dark: '#09090B', light: '#FFFFFF' },
    });
  } catch {
    return undefined;
  }
}

export interface CreatePaymentInput {
  order: Order;
  method: PaymentMethod;
  installments: number;
  installmentValue: number;
  pixDiscountAmount: number;
  settings: StoreSettings;
  customer: CustomerInfo;
  cardToken?: string;
}

export async function createGatewayPayment(input: CreatePaymentInput): Promise<PaymentDetails> {
  const { order, method, installments, installmentValue, pixDiscountAmount, settings } = input;
  const gateway: PaymentGateway = settings.activeGateway;
  const envStatus = getGatewayEnvStatus();
  const now = new Date().toISOString();

  if (!envStatus[gateway]) {
    // If customer chose PIX and store has a configured PIX key, generate a real static EMV BR Code & QR Code
    if (method === 'pix' && settings.pixKey?.trim()) {
      const staticPix = await buildStaticPixPayload({
        pixKey: settings.pixKey,
        pixKeyType: settings.pixKeyType || 'phone',
        receiverName: settings.pixReceiverName || settings.storeName,
        city: settings.pixCity || 'SAO PAULO',
        amount: order.total,
        txid: order.orderNumber,
      });

      return {
        gateway,
        method,
        status: 'pending',
        isStaticPix: true,
        pixKeyDisplay: settings.pixKey,
        pixKeyType: settings.pixKeyType || 'phone',
        pixReceiverName: settings.pixReceiverName || settings.storeName,
        pixCopyPaste: staticPix.copyPaste,
        pixQrCodeBase64: staticPix.qrCodeBase64,
        installments: 1,
        installmentValue: order.total,
        pixDiscountAmount,
        message:
          'Escaneie o QR Code ou copie o código PIX Copia e Cola abaixo para realizar a transferência. Confira o nome do recebedor no aplicativo do seu banco e clique em "Já fiz o PIX — Informar Pagamento" após concluir.',
        updatedAt: now,
      };
    }

    const gatewayName =
      gateway === 'mercadopago' ? 'Mercado Pago' : gateway === 'pagbank' ? 'PagBank' : 'Pagar.me';
    const envVarName =
      gateway === 'mercadopago'
        ? 'MERCADO_PAGO_ACCESS_TOKEN'
        : gateway === 'pagbank'
          ? 'PAGBANK_TOKEN'
          : 'PAGARME_SECRET_KEY';

    return {
      gateway,
      method,
      status: 'awaiting_gateway_config',
      installments,
      installmentValue,
      pixDiscountAmount,
      message: `Pedido registrado com sucesso. Para gerar cobrança automática via ${gatewayName}, configure a variável ${envVarName} nas configurações de ambiente do servidor. Você também pode concluir o pagamento via PIX da loja ou finalizar pelo WhatsApp oficial.`,
      updatedAt: now,
    };
  }

  try {
    if (gateway === 'mercadopago') {
      return await createMercadoPagoPayment(input);
    }
    if (gateway === 'pagbank') {
      return await createPagBankPayment(input);
    }
    return await createPagarMePayment(input);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Falha ao comunicar com o gateway de pagamento.';
    return {
      gateway,
      method,
      status: 'failed',
      installments,
      installmentValue,
      pixDiscountAmount,
      message: `Não foi possível processar a cobrança agora: ${msg}. Seu pedido foi salvo como aguardando pagamento.`,
      updatedAt: now,
    };
  }
}

async function createMercadoPagoPayment(input: CreatePaymentInput): Promise<PaymentDetails> {
  const token = process.env.MERCADO_PAGO_ACCESS_TOKEN!.trim();
  const { order, method, installments, installmentValue, pixDiscountAmount, customer, cardToken } = input;
  const baseUrl = getAppBaseUrl();
  const webhookUrl = baseUrl ? `${baseUrl}/api/webhooks/payments/mercadopago` : undefined;
  const { firstName, lastName } = splitName(customer.fullName);
  const now = new Date().toISOString();

  // PIX Direct Payment
  if (method === 'pix') {
    const res = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': `${order.id}-pix`,
      },
      body: JSON.stringify({
        transaction_amount: Number(order.total.toFixed(2)),
        description: `Pedido ${order.orderNumber} — DIBES IMPORTADOS`,
        payment_method_id: 'pix',
        external_reference: order.id,
        notification_url: webhookUrl,
        payer: {
          email: customer.email,
          first_name: firstName,
          last_name: lastName,
          identification: { type: 'CPF', number: cleanDigits(customer.cpf) },
        },
      }),
    });
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(String(data.message || `Mercado Pago HTTP ${res.status}`));
    }
    const poi = (data.point_of_interaction as Record<string, unknown> | undefined)?.transaction_data as
      | Record<string, unknown>
      | undefined;
    const copyPaste = typeof poi?.qr_code === 'string' ? poi.qr_code : '';
    const base64Img =
      typeof poi?.qr_code_base64 === 'string' && poi.qr_code_base64
        ? `data:image/png;base64,${poi.qr_code_base64}`
        : await generateQrDataUrl(copyPaste);

    return {
      gateway: 'mercadopago',
      method,
      status: data.status === 'approved' ? 'paid' : 'pending',
      providerPaymentId: String(data.id ?? ''),
      pixCopyPaste: copyPaste,
      pixQrCodeBase64: base64Img,
      expiresAt: typeof data.date_of_expiration === 'string' ? data.date_of_expiration : undefined,
      installments: 1,
      installmentValue: order.total,
      pixDiscountAmount,
      updatedAt: now,
    };
  }

  // Boleto Direct Payment
  if (method === 'boleto') {
    const res = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': `${order.id}-boleto`,
      },
      body: JSON.stringify({
        transaction_amount: Number(order.total.toFixed(2)),
        description: `Pedido ${order.orderNumber} — DIBES IMPORTADOS`,
        payment_method_id: 'bolbradesco',
        external_reference: order.id,
        notification_url: webhookUrl,
        payer: {
          email: customer.email,
          first_name: firstName,
          last_name: lastName,
          identification: { type: 'CPF', number: cleanDigits(customer.cpf) },
          address: {
            zip_code: cleanDigits(customer.cep),
            street_name: customer.street,
            street_number: customer.number,
            neighborhood: customer.neighborhood || 'Centro',
            city: customer.city,
            federal_unit: customer.state,
          },
        },
      }),
    });
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(String(data.message || `Mercado Pago HTTP ${res.status}`));
    }
    const txDetails = data.transaction_details as Record<string, unknown> | undefined;
    const barcode = (data.barcode as Record<string, unknown> | undefined)?.content;

    return {
      gateway: 'mercadopago',
      method,
      status: data.status === 'approved' ? 'paid' : 'pending',
      providerPaymentId: String(data.id ?? ''),
      boletoUrl: typeof txDetails?.external_resource_url === 'string' ? txDetails.external_resource_url : undefined,
      boletoBarcode: typeof barcode === 'string' ? barcode : undefined,
      expiresAt: typeof data.date_of_expiration === 'string' ? data.date_of_expiration : undefined,
      installments: 1,
      installmentValue: order.total,
      pixDiscountAmount: 0,
      updatedAt: now,
    };
  }

  // Credit / Debit / Digital Wallet -> Tokenized payment or Hosted Checkout Preference
  if (cardToken && method === 'credit_card') {
    const res = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': `${order.id}-card`,
      },
      body: JSON.stringify({
        transaction_amount: Number(order.total.toFixed(2)),
        token: cardToken,
        description: `Pedido ${order.orderNumber} — DIBES IMPORTADOS`,
        installments,
        external_reference: order.id,
        notification_url: webhookUrl,
        payer: {
          email: customer.email,
          identification: { type: 'CPF', number: cleanDigits(customer.cpf) },
        },
      }),
    });
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(String(data.message || `Mercado Pago HTTP ${res.status}`));
    }
    return {
      gateway: 'mercadopago',
      method,
      status: data.status === 'approved' ? 'paid' : 'pending',
      providerPaymentId: String(data.id ?? ''),
      installments,
      installmentValue,
      pixDiscountAmount: 0,
      updatedAt: now,
    };
  }

  // Checkout Pro preference for safe hosted card / debit / wallet payment (zero raw card data touching our server)
  const prefRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      items: order.items.map((item) => ({
        title: `${item.name} (${item.size})`,
        quantity: item.quantity,
        unit_price: Number(item.unitPrice.toFixed(2)),
        currency_id: 'BRL',
      })),
      shipments: {
        cost: Number(order.shippingOption.price.toFixed(2)),
        mode: 'not_specified',
      },
      payer: {
        name: firstName,
        surname: lastName,
        email: customer.email,
        identification: { type: 'CPF', number: cleanDigits(customer.cpf) },
      },
      payment_methods: {
        installments,
      },
      external_reference: order.id,
      notification_url: webhookUrl,
    }),
  });
  const prefData = (await prefRes.json()) as Record<string, unknown>;
  if (!prefRes.ok) {
    throw new Error(String(prefData.message || `Mercado Pago HTTP ${prefRes.status}`));
  }

  return {
    gateway: 'mercadopago',
    method,
    status: 'pending',
    providerPaymentId: String(prefData.id ?? ''),
    checkoutUrl: typeof prefData.init_point === 'string' ? prefData.init_point : undefined,
    installments,
    installmentValue,
    pixDiscountAmount: 0,
    message: 'Clique em "Ir para Pagamento Seguro" para concluir a transação diretamente no Mercado Pago.',
    updatedAt: now,
  };
}

async function createPagBankPayment(input: CreatePaymentInput): Promise<PaymentDetails> {
  const token = process.env.PAGBANK_TOKEN!.trim();
  const { order, method, installments, installmentValue, pixDiscountAmount, customer } = input;
  const baseUrl = getAppBaseUrl();
  const webhookUrl = baseUrl ? `${baseUrl}/api/webhooks/payments/pagbank` : undefined;
  const now = new Date().toISOString();
  const phoneDigits = cleanDigits(customer.phone);
  const ddd = phoneDigits.slice(0, 2) || '11';
  const phoneNum = phoneDigits.slice(2) || '999999999';
  const amountCents = Math.round(order.total * 100);

  if (method === 'pix') {
    const expiration = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const res = await fetch('https://api.pagseguro.com/orders', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        reference_id: order.id,
        customer: {
          name: customer.fullName,
          email: customer.email,
          tax_id: cleanDigits(customer.cpf),
          phones: [{ country: '55', area: ddd, number: phoneNum, type: 'MOBILE' }],
        },
        items: order.items.map((item) => ({
          name: `${item.name} (${item.size})`.slice(0, 64),
          quantity: item.quantity,
          unit_amount: Math.round(item.unitPrice * 100),
        })),
        qr_codes: [{ amount: { value: amountCents }, expiration_date: expiration }],
        notification_urls: webhookUrl ? [webhookUrl] : undefined,
      }),
    });
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(`PagBank HTTP ${res.status}`);
    }
    const qrCodes = Array.isArray(data.qr_codes) ? (data.qr_codes as Array<Record<string, unknown>>) : [];
    const copyPaste = typeof qrCodes[0]?.text === 'string' ? qrCodes[0].text : '';
    const qrImg = await generateQrDataUrl(copyPaste);

    return {
      gateway: 'pagbank',
      method,
      status: 'pending',
      providerPaymentId: String(data.id ?? ''),
      pixCopyPaste: copyPaste,
      pixQrCodeBase64: qrImg,
      expiresAt: expiration,
      installments: 1,
      installmentValue: order.total,
      pixDiscountAmount,
      updatedAt: now,
    };
  }

  // Hosted Checkout PagBank for Card / Debit / Boleto / Wallet
  const res = await fetch('https://api.pagseguro.com/checkouts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      reference_id: order.id,
      customer: {
        name: customer.fullName,
        email: customer.email,
        tax_id: cleanDigits(customer.cpf),
        phone: { country: '+55', area: ddd, number: phoneNum },
      },
      items: order.items.map((item) => ({
        name: `${item.name} (${item.size})`.slice(0, 64),
        quantity: item.quantity,
        unit_amount: Math.round(item.unitPrice * 100),
      })),
      payment_methods_configs:
        method === 'credit_card'
          ? [{ type: 'CREDIT_CARD', config_options: [{ option: 'INSTALLMENTS_LIMIT', value: String(installments) }] }]
          : undefined,
      notification_urls: webhookUrl ? [webhookUrl] : undefined,
    }),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(`PagBank HTTP ${res.status}`);
  }
  const links = Array.isArray(data.links) ? (data.links as Array<Record<string, unknown>>) : [];
  const payLink = links.find((l) => l.rel === 'PAY');

  return {
    gateway: 'pagbank',
    method,
    status: 'pending',
    providerPaymentId: String(data.id ?? ''),
    checkoutUrl: typeof payLink?.href === 'string' ? payLink.href : undefined,
    installments,
    installmentValue,
    pixDiscountAmount: 0,
    message: 'Conclua seu pagamento com segurança no ambiente PagBank.',
    updatedAt: now,
  };
}

async function createPagarMePayment(input: CreatePaymentInput): Promise<PaymentDetails> {
  const secretKey = process.env.PAGARME_SECRET_KEY!.trim();
  const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`;
  const { order, method, installments, installmentValue, pixDiscountAmount, customer } = input;
  const now = new Date().toISOString();
  const phoneDigits = cleanDigits(customer.phone);
  const ddd = phoneDigits.slice(0, 2) || '11';
  const phoneNum = phoneDigits.slice(2) || '999999999';
  const amountCents = Math.round(order.total * 100);

  if (method === 'pix' || method === 'boleto') {
    const res = await fetch('https://api.pagar.me/core/v5/orders', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code: order.id,
        items: [
          {
            amount: amountCents,
            description: `Pedido ${order.orderNumber} — DIBES IMPORTADOS`,
            quantity: 1,
            code: order.orderNumber,
          },
        ],
        customer: {
          name: customer.fullName,
          email: customer.email,
          type: 'individual',
          document: cleanDigits(customer.cpf),
          phones: {
            mobile_phone: { country_code: '55', area_code: ddd, number: phoneNum },
          },
        },
        payments: [
          method === 'pix'
            ? { payment_method: 'pix', pix: { expires_in: 1800 } }
            : {
                payment_method: 'boleto',
                boleto: {
                  instructions: 'Pagável em qualquer banco até o vencimento.',
                  due_at: new Date(Date.now() + 3 * 86400000).toISOString(),
                },
              },
        ],
      }),
    });
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(`Pagar.me HTTP ${res.status}`);
    }
    const charges = Array.isArray(data.charges) ? (data.charges as Array<Record<string, unknown>>) : [];
    const lastTx = charges[0]?.last_transaction as Record<string, unknown> | undefined;
    const copyPaste = typeof lastTx?.qr_code === 'string' ? lastTx.qr_code : '';
    const qrImg = copyPaste ? await generateQrDataUrl(copyPaste) : undefined;

    return {
      gateway: 'pagarme',
      method,
      status: charges[0]?.status === 'paid' ? 'paid' : 'pending',
      providerPaymentId: String(data.id ?? ''),
      pixCopyPaste: method === 'pix' ? copyPaste : undefined,
      pixQrCodeBase64: method === 'pix' ? qrImg : undefined,
      boletoUrl: method === 'boleto' && typeof lastTx?.pdf === 'string' ? lastTx.pdf : undefined,
      boletoBarcode: method === 'boleto' && typeof lastTx?.line === 'string' ? lastTx.line : undefined,
      installments: 1,
      installmentValue: order.total,
      pixDiscountAmount: method === 'pix' ? pixDiscountAmount : 0,
      updatedAt: now,
    };
  }

  // Hosted checkout link for Card / Debit / Wallet
  const res = await fetch('https://api.pagar.me/core/v5/orders', {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      code: order.id,
      items: [
        {
          amount: amountCents,
          description: `Pedido ${order.orderNumber} — DIBES IMPORTADOS`,
          quantity: 1,
          code: order.orderNumber,
        },
      ],
      customer: {
        name: customer.fullName,
        email: customer.email,
        type: 'individual',
        document: cleanDigits(customer.cpf),
      },
      payments: [
        {
          payment_method: 'checkout',
          checkout: {
            expires_in: 3600,
            accepted_payment_methods: ['credit_card', 'debit_card', 'pix', 'boleto'],
            credit_card: {
              installments: Array.from({ length: installments }, (_, idx) => ({
                number: idx + 1,
                total: amountCents,
              })),
            },
          },
        },
      ],
    }),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(`Pagar.me HTTP ${res.status}`);
  }
  const checkouts = Array.isArray(data.checkouts) ? (data.checkouts as Array<Record<string, unknown>>) : [];
  const paymentUrl = typeof checkouts[0]?.payment_url === 'string' ? checkouts[0].payment_url : undefined;

  return {
    gateway: 'pagarme',
    method,
    status: 'pending',
    providerPaymentId: String(data.id ?? ''),
    checkoutUrl: paymentUrl,
    installments,
    installmentValue,
    pixDiscountAmount: 0,
    message: 'Conclua seu pagamento no ambiente seguro da Pagar.me.',
    updatedAt: now,
  };
}

/**
 * Re-queries the payment provider API directly to verify webhook status before trusting it.
 */
export async function verifyGatewayPaymentStatus(
  provider: PaymentGateway,
  providerPaymentId: string
): Promise<'paid' | 'pending' | 'failed' | 'refunded' | null> {
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(providerPaymentId)) return null;

  if (provider === 'mercadopago' && process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim()) {
    const res = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(providerPaymentId)}`, {
      headers: { Authorization: `Bearer ${process.env.MERCADO_PAGO_ACCESS_TOKEN.trim()}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    if (data.status === 'approved') return 'paid';
    if (data.status === 'refunded' || data.status === 'charged_back') return 'refunded';
    if (data.status === 'rejected' || data.status === 'cancelled') return 'failed';
    return 'pending';
  }

  if (provider === 'pagbank' && process.env.PAGBANK_TOKEN?.trim()) {
    const res = await fetch(`https://api.pagseguro.com/orders/${encodeURIComponent(providerPaymentId)}`, {
      headers: { Authorization: `Bearer ${process.env.PAGBANK_TOKEN.trim()}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    const charges = Array.isArray(data.charges) ? (data.charges as Array<Record<string, unknown>>) : [];
    const status = String(charges[0]?.status ?? '');
    if (status === 'PAID') return 'paid';
    if (status === 'CANCELED') return 'failed';
    return 'pending';
  }

  if (provider === 'pagarme' && process.env.PAGARME_SECRET_KEY?.trim()) {
    const authHeader = `Basic ${Buffer.from(`${process.env.PAGARME_SECRET_KEY.trim()}:`).toString('base64')}`;
    const res = await fetch(`https://api.pagar.me/core/v5/orders/${encodeURIComponent(providerPaymentId)}`, {
      headers: { Authorization: authHeader },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    if (data.status === 'paid') return 'paid';
    if (data.status === 'canceled' || data.status === 'failed') return 'failed';
    return 'pending';
  }

  return null;
}
