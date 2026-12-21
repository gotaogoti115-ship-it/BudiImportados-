import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Lock,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import {
  checkOrderPaymentStatus,
  createOrderApi,
  notifyPixPaidApi,
  quoteShipping,
  validateCouponApi,
} from '../api/client';
import { JerseyPreview } from '../components/JerseyPreview';
import {
  ORDER_STATUS_LABELS,
  type CartItem,
  type GatewayEnvStatus,
  type Order,
  type PaymentMethod,
  type Product,
  type ShippingQuote,
  type StoreSettings,
} from '../types';
import {
  buildWhatsAppUrl,
  calculateInstallment,
  formatBRL,
  formatCEP,
  formatCPF,
  formatPhone,
  getEffectivePrice,
  getGatewayLabel,
  getPaymentMethodLabel,
  isValidCPF,
} from '../utils/format';

interface CheckoutViewProps {
  items: CartItem[];
  products: Product[];
  settings: StoreSettings;
  gatewayStatus: GatewayEnvStatus;
  initialCouponCode: string;
  initialCouponDiscount: number;
  initialShippingQuote: ShippingQuote | null;
  initialShippingId: string;
  onBack: () => void;
  onOrderCreated: (order: Order) => void;
  onGoTrack: (orderNumber: string) => void;
}

export const CheckoutView: React.FC<CheckoutViewProps> = ({
  items,
  products,
  settings,
  gatewayStatus,
  initialCouponCode,
  initialCouponDiscount,
  initialShippingQuote,
  initialShippingId,
  onBack,
  onOrderCreated,
  onGoTrack,
}) => {
  const [fullName, setFullName] = useState('');
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [cep, setCep] = useState(initialShippingQuote?.cep ? formatCEP(initialShippingQuote.cep) : '');
  const [street, setStreet] = useState(initialShippingQuote?.street || '');
  const [number, setNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [neighborhood, setNeighborhood] = useState(initialShippingQuote?.neighborhood || '');
  const [city, setCity] = useState(initialShippingQuote?.city || '');
  const [stateUf, setStateUf] = useState(initialShippingQuote?.state || '');

  const [shippingQuote, setShippingQuote] = useState<ShippingQuote | null>(initialShippingQuote);
  const [shippingId, setShippingId] = useState(initialShippingId || initialShippingQuote?.options[0]?.id || 'pac');
  const [cepLoading, setCepLoading] = useState(false);
  const [cepError, setCepError] = useState('');

  const [couponInput, setCouponInput] = useState(initialCouponCode);
  const [couponCode, setCouponCode] = useState(initialCouponCode);
  const [couponDiscount, setCouponDiscount] = useState(initialCouponDiscount);
  const [couponError, setCouponError] = useState('');

  const defaultMethod: PaymentMethod = settings.enablePix
    ? 'pix'
    : settings.enableCreditCard
      ? 'credit_card'
      : settings.enableBoleto
        ? 'boleto'
        : settings.enableDebitCard
          ? 'debit_card'
          : 'digital_wallet';

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(defaultMethod);
  const [installments, setInstallments] = useState(1);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);
  const [copiedPixKey, setCopiedPixKey] = useState(false);
  const [pixNote, setPixNote] = useState('');
  const [notifyingPix, setNotifyingPix] = useState(false);
  const [pixNotifyMsg, setPixNotifyMsg] = useState('');
  const [checkingStatus, setCheckingStatus] = useState(false);

  const resolvedItems = items
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return null;
      const unitPrice = getEffectivePrice(product);
      return { ...item, product, unitPrice, lineTotal: unitPrice * item.quantity };
    })
    .filter((v): v is NonNullable<typeof v> => v !== null);

  const subtotal = resolvedItems.reduce((sum, i) => sum + i.lineTotal, 0);
  const totalCount = resolvedItems.reduce((sum, i) => sum + i.quantity, 0);
  const selectedShip =
    shippingQuote?.options.find((o) => o.id === shippingId) || shippingQuote?.options[0] || null;
  const shippingCost = selectedShip?.price ?? 0;
  const baseAfterCoupon = Math.max(0, subtotal - couponDiscount);
  const pixDiscount =
    paymentMethod === 'pix' && settings.pixDiscountPercent > 0
      ? Number(((baseAfterCoupon * settings.pixDiscountPercent) / 100).toFixed(2))
      : 0;
  const total = Number(Math.max(0.01, baseAfterCoupon + shippingCost - pixDiscount).toFixed(2));
  const activeGatewayConfigured = gatewayStatus[settings.activeGateway];

  const installmentOptions = Array.from(
    { length: Math.max(1, Math.min(12, settings.maxInstallments)) },
    (_, i) => {
      const n = i + 1;
      const calc = calculateInstallment(
        total,
        n,
        settings.interestFreeInstallments,
        settings.monthlyInterestRate
      );
      return { n, ...calc };
    }
  );

  // Auto lookup CEP when 8 digits are typed (with exact cart product dimensions)
  useEffect(() => {
    const digits = cep.replace(/\D/g, '');
    if (digits.length !== 8) return;
    let active = true;
    setCepLoading(true);
    setCepError('');
    quoteShipping(
      digits,
      baseAfterCoupon,
      Math.max(1, totalCount),
      items.map((i) => ({ productId: i.productId, quantity: i.quantity }))
    )
      .then((q) => {
        if (!active) return;
        setShippingQuote(q);
        setShippingId((prev) => (q.options.some((o) => o.id === prev) ? prev : q.options[0]?.id || 'pac'));
        if (q.street && !street) setStreet(q.street);
        if (q.neighborhood && !neighborhood) setNeighborhood(q.neighborhood);
        setCity(q.city);
        setStateUf(q.state);
      })
      .catch((err) => {
        if (!active) return;
        setCepError(err instanceof Error ? err.message : 'CEP não encontrado.');
      })
      .finally(() => {
        if (active) setCepLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cep]);

  async function handleApplyCoupon(e: React.FormEvent) {
    e.preventDefault();
    setCouponError('');
    if (!couponInput.trim()) {
      setCouponCode('');
      setCouponDiscount(0);
      return;
    }
    try {
      const res = await validateCouponApi(couponInput.trim(), subtotal);
      setCouponCode(res.code);
      setCouponDiscount(res.discount);
    } catch (err) {
      setCouponCode('');
      setCouponDiscount(0);
      setCouponError(err instanceof Error ? err.message : 'Cupom inválido.');
    }
  }

  async function handleSubmitOrder(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError('');

    if (!isValidCPF(cpf)) {
      setSubmitError('CPF inválido. Verifique os 11 dígitos.');
      return;
    }
    if (cep.replace(/\D/g, '').length !== 8) {
      setSubmitError('Informe um CEP válido com 8 dígitos.');
      return;
    }
    if (!city.trim() || stateUf.trim().length !== 2) {
      setSubmitError('Informe a cidade e o estado (UF) para entrega.');
      return;
    }

    setSubmitting(true);
    try {
      const { order } = await createOrderApi({
        customer: {
          fullName: fullName.trim(),
          cpf,
          email: email.trim(),
          phone,
          cep,
          street: street.trim(),
          number: number.trim(),
          complement: complement.trim(),
          neighborhood: neighborhood.trim(),
          city: city.trim(),
          state: stateUf.trim().toUpperCase(),
        },
        items: items.map((i) => ({ productId: i.productId, size: i.size, quantity: i.quantity })),
        shippingOptionId: shippingId,
        couponCode: couponCode || undefined,
        paymentMethod,
        installments: paymentMethod === 'credit_card' ? installments : 1,
      });
      setCreatedOrder(order);
      onOrderCreated(order);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Erro ao finalizar pedido.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRefreshPaymentStatus() {
    if (!createdOrder) return;
    setCheckingStatus(true);
    try {
      const st = await checkOrderPaymentStatus(createdOrder.id);
      setCreatedOrder((prev) =>
        prev
          ? {
              ...prev,
              status: st.status,
              trackingCode: st.trackingCode,
              updatedAt: st.updatedAt,
              payment: { ...prev.payment, status: st.paymentStatus },
            }
          : prev
      );
    } finally {
      setCheckingStatus(false);
    }
  }

  function handleCopyPix() {
    if (!createdOrder?.payment.pixCopyPaste) return;
    navigator.clipboard.writeText(createdOrder.payment.pixCopyPaste).then(() => {
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 2500);
    });
  }

  function handleCopyPixKey() {
    const key = createdOrder?.payment.pixKeyDisplay || settings.pixKey;
    if (!key) return;
    navigator.clipboard.writeText(key).then(() => {
      setCopiedPixKey(true);
      setTimeout(() => setCopiedPixKey(false), 2500);
    });
  }

  async function handleNotifyPixPaid(e: React.FormEvent) {
    e.preventDefault();
    if (!createdOrder) return;
    setNotifyingPix(true);
    setPixNotifyMsg('');
    try {
      const res = await notifyPixPaidApi(createdOrder.id, pixNote);
      setCreatedOrder(res.order);
      setPixNotifyMsg(res.message);
      setPixNote('');
    } catch (err) {
      setPixNotifyMsg(err instanceof Error ? err.message : 'Erro ao registrar notificação.');
    } finally {
      setNotifyingPix(false);
    }
  }

  // --- Confirmation Screen ---
  if (createdOrder) {
    const whatsappOrderUrl = buildWhatsAppUrl(
      settings.whatsappNumber,
      [
        `Olá! Acabei de realizar o pedido ${createdOrder.orderNumber} na ${settings.storeName}.`,
        `Cliente: ${createdOrder.customer.fullName}`,
        `Itens:`,
        ...createdOrder.items.map((i) => `- ${i.quantity}x ${i.name} (${i.size}) — ${formatBRL(i.unitPrice * i.quantity)}`),
        `Forma de pagamento: ${getPaymentMethodLabel(createdOrder.payment.method)} (${getGatewayLabel(createdOrder.payment.gateway)})`,
        `Total: ${formatBRL(createdOrder.total)}`,
      ].join('\n')
    );

    const isPaid = createdOrder.payment.status === 'paid';

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="bg-white border border-[#E5E5E0] p-6 sm:p-10 space-y-8">
          <div className="text-center pb-6 border-b border-[#E5E5E0]">
            <CheckCircle2
              className={`w-12 h-12 mx-auto ${isPaid ? 'text-emerald-700' : 'text-[#C5A059]'}`}
              strokeWidth={1.7}
            />
            <p className="mt-4 text-xs font-semibold tracking-[0.16em] uppercase text-[#8C6B28]">
              Pedido Registrado
            </p>
            <h1 className="mt-1 font-display text-4xl sm:text-5xl font-bold text-[#09090B]">
              Pedido {createdOrder.orderNumber}
            </h1>
            <p className="mt-2 text-sm text-[#52525B]">
              Status atual:{' '}
              <span className="font-semibold text-[#09090B]">
                {ORDER_STATUS_LABELS[createdOrder.status]}
              </span>
            </p>
          </div>

          {/* Gateway Message / Unconfigured Notice */}
          {createdOrder.payment.message && (
            <div className="p-4 bg-[#F4F4F2] border border-[#C5A059]/60 text-sm text-[#3F3F46] leading-relaxed">
              {createdOrder.payment.message}
            </div>
          )}

          {/* PIX QR Code, Chave e Copy/Paste */}
          {createdOrder.payment.pixCopyPaste && !isPaid && (
            <div className="p-6 border border-[#E5E5E0] bg-[#FAFAFA] text-center space-y-5">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#09090B]">
                  {createdOrder.payment.isStaticPix
                    ? `PIX da Loja — ${createdOrder.payment.pixReceiverName || settings.storeName}`
                    : `Pague com PIX via ${getGatewayLabel(createdOrder.payment.gateway)}`}
                </h2>
                <p className="mt-1 text-lg font-bold text-[#8C6B28] tabular-nums">
                  Valor exato: {formatBRL(createdOrder.total)}
                </p>
              </div>

              {createdOrder.payment.pixQrCodeBase64 && (
                <img
                  src={createdOrder.payment.pixQrCodeBase64}
                  alt="QR Code PIX do pedido"
                  className="w-52 h-52 mx-auto border border-[#E5E5E0] bg-white p-2"
                />
              )}

              {createdOrder.payment.isStaticPix && createdOrder.payment.pixKeyDisplay && (
                <div className="max-w-lg mx-auto p-3.5 bg-white border border-[#E5E5E0] flex flex-col sm:flex-row items-center justify-between gap-3 text-left">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-[#71717A] font-semibold">
                      Chave PIX ({createdOrder.payment.pixKeyType === 'phone' ? 'Telefone celular' : createdOrder.payment.pixKeyType})
                    </p>
                    <p className="text-base font-bold text-[#09090B] tabular-nums">
                      {createdOrder.payment.pixKeyDisplay}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyPixKey}
                    className="inline-flex items-center gap-1.5 border border-[#09090B] text-[#09090B] hover:bg-[#09090B] hover:text-white text-xs font-semibold px-4 py-2 transition-colors cursor-pointer shrink-0"
                  >
                    {copiedPixKey ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedPixKey ? 'Chave Copiada' : 'Copiar Chave'}</span>
                  </button>
                </div>
              )}

              <div className="max-w-lg mx-auto">
                <p className="text-xs text-[#71717A] mb-2">Código PIX Copia e Cola:</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={createdOrder.payment.pixCopyPaste}
                    className="flex-1 min-w-0 border border-[#D4D4CE] bg-white px-3 py-2 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleCopyPix}
                    className="inline-flex items-center gap-1.5 bg-[#09090B] text-white text-xs font-semibold px-4 py-2 hover:bg-[#C5A059] hover:text-[#09090B] transition-colors cursor-pointer shrink-0"
                  >
                    {copiedPix ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedPix ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>
              </div>

              {createdOrder.payment.isStaticPix ? (
                <div className="max-w-lg mx-auto pt-3 border-t border-[#E5E5E0] text-left">
                  {createdOrder.payment.customerReportedPaidAt ? (
                    <div className="p-3 bg-[#C5A059]/12 border border-[#C5A059] text-xs text-[#09090B]">
                      {pixNotifyMsg ||
                        'Pagamento informado! Nossa equipe conferirá o recebimento na conta e atualizará seu pedido em breve.'}
                    </div>
                  ) : (
                    <form onSubmit={handleNotifyPixPaid} className="space-y-2.5">
                      <p className="text-xs font-semibold text-[#3F3F46]">
                        Já realizou a transferência PIX? Informe abaixo para agilizar a conferência:
                      </p>
                      <input
                        type="text"
                        value={pixNote}
                        onChange={(e) => setPixNote(e.target.value)}
                        placeholder="Nome de quem pagou ou observação (opcional)"
                        className="w-full border border-[#D4D4CE] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#C5A059]"
                      />
                      <button
                        type="submit"
                        disabled={notifyingPix}
                        className="w-full py-2.5 bg-[#C5A059] hover:bg-[#B08D46] text-[#09090B] text-xs font-bold tracking-wider transition-colors cursor-pointer"
                      >
                        {notifyingPix ? 'Registrando...' : 'JÁ FIZ O PIX — INFORMAR PAGAMENTO'}
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleRefreshPaymentStatus}
                  disabled={checkingStatus}
                  className="inline-flex items-center gap-2 text-xs font-semibold text-[#8C6B28] hover:text-[#09090B] underline underline-offset-4 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
                  Verificar confirmação do pagamento
                </button>
              )}
            </div>
          )}

          {/* Boleto */}
          {(createdOrder.payment.boletoUrl || createdOrder.payment.boletoBarcode) && (
            <div className="p-6 border border-[#E5E5E0] bg-[#FAFAFA] space-y-3">
              <h2 className="font-display text-2xl font-bold text-[#09090B]">Boleto Bancário</h2>
              {createdOrder.payment.boletoBarcode && (
                <p className="text-xs font-mono bg-white border border-[#D4D4CE] p-3 break-all">
                  {createdOrder.payment.boletoBarcode}
                </p>
              )}
              {createdOrder.payment.boletoUrl && (
                <a
                  href={createdOrder.payment.boletoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 bg-[#09090B] text-white text-xs font-semibold px-5 py-3 hover:bg-[#C5A059] hover:text-[#09090B] transition-colors"
                >
                  <FileText className="w-4 h-4" />
                  Abrir Boleto Bancário
                </a>
              )}
            </div>
          )}

          {/* Hosted Checkout Link (Card / Debit / Wallet) */}
          {createdOrder.payment.checkoutUrl && !isPaid && (
            <div className="p-6 border border-[#C5A059] bg-[#FAFAFA] text-center space-y-4">
              <h2 className="font-display text-2xl font-bold text-[#09090B]">
                Finalize no ambiente seguro {getGatewayLabel(createdOrder.payment.gateway)}
              </h2>
              <a
                href={createdOrder.payment.checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-[#C5A059] hover:bg-[#B08D46] text-[#09090B] font-bold text-sm px-8 py-4 transition-colors"
              >
                <span>Ir para Pagamento Seguro</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          )}

          {/* Summary */}
          <div className="space-y-3 text-sm border-t border-[#E5E5E0] pt-6">
            <h3 className="text-xs font-bold tracking-[0.12em] uppercase text-[#09090B]">
              Resumo do Pedido
            </h3>
            {createdOrder.items.map((item) => (
              <div key={`${item.productId}-${item.size}`} className="flex justify-between text-[#3F3F46]">
                <span>
                  {item.quantity}x {item.name} ({item.size})
                </span>
                <span className="tabular-nums font-medium">
                  {formatBRL(item.unitPrice * item.quantity)}
                </span>
              </div>
            ))}
            <div className="pt-3 border-t border-[#E5E5E0] space-y-1">
              <div className="flex justify-between text-[#52525B]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatBRL(createdOrder.subtotal)}</span>
              </div>
              {createdOrder.couponDiscount > 0 && (
                <div className="flex justify-between text-[#8C6B28]">
                  <span>Cupom ({createdOrder.discountCouponCode})</span>
                  <span className="tabular-nums">-{formatBRL(createdOrder.couponDiscount)}</span>
                </div>
              )}
              {createdOrder.pixDiscount > 0 && (
                <div className="flex justify-between text-[#8C6B28]">
                  <span>Desconto PIX</span>
                  <span className="tabular-nums">-{formatBRL(createdOrder.pixDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#52525B]">
                <span>Frete ({createdOrder.shippingOption.name})</span>
                <span className="tabular-nums">
                  {createdOrder.shippingOption.toBeArranged
                    ? 'A combinar'
                    : createdOrder.shippingOption.free
                      ? 'Grátis'
                      : formatBRL(createdOrder.shippingOption.price)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E5E5E0] text-lg font-bold text-[#09090B]">
                <span>Total</span>
                <span className="tabular-nums">{formatBRL(createdOrder.total)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <a
              href={whatsappOrderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-2 bg-[#09090B] text-white text-xs font-semibold tracking-wider px-6 py-3.5 hover:bg-[#C5A059] hover:text-[#09090B] transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Enviar Resumo pelo WhatsApp
            </a>
            <button
              type="button"
              onClick={() => onGoTrack(createdOrder.orderNumber)}
              className="flex-1 border border-[#09090B] text-[#09090B] text-xs font-semibold tracking-wider px-6 py-3.5 hover:bg-[#F4F4F2] transition-colors cursor-pointer"
            >
              Acompanhar Pedido
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (resolvedItems.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-4xl font-bold text-[#09090B]">Sua sacola está vazia</h1>
        <p className="mt-2 text-sm text-[#71717A]">
          Adicione pelo menos uma camisa antes de prosseguir para o checkout.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-6 bg-[#09090B] text-white text-xs font-semibold tracking-wider px-8 py-3.5 cursor-pointer"
        >
          Explorar Catálogo
        </button>
      </div>
    );
  }

  const availableMethods: Array<{ id: PaymentMethod; label: string; desc: string; icon: React.ReactNode }> = [];
  if (settings.enablePix) {
    availableMethods.push({
      id: 'pix',
      label: 'PIX',
      desc:
        !activeGatewayConfigured && settings.pixKey
          ? settings.pixDiscountPercent > 0
            ? `${settings.pixDiscountPercent}% de desconto nos produtos · QR Code e chave PIX da loja (${settings.pixKey})`
            : `QR Code, copia e cola e chave PIX da loja (${settings.pixKey})`
          : settings.pixDiscountPercent > 0
            ? `${settings.pixDiscountPercent}% de desconto nos produtos · Aprovação imediata`
            : 'QR Code e código copia e cola',
      icon: <QrCode className="w-5 h-5" />,
    });
  }
  if (settings.enableCreditCard) {
    availableMethods.push({
      id: 'credit_card',
      label: 'Cartão de Crédito',
      desc: `Visa, Mastercard, Elo, Amex · Até ${settings.maxInstallments}x`,
      icon: <CreditCard className="w-5 h-5" />,
    });
  }
  if (settings.enableDebitCard) {
    availableMethods.push({
      id: 'debit_card',
      label: 'Cartão de Débito',
      desc: 'Via ambiente seguro do intermediador',
      icon: <CreditCard className="w-5 h-5" />,
    });
  }
  if (settings.enableBoleto) {
    availableMethods.push({
      id: 'boleto',
      label: 'Boleto Bancário',
      desc: 'Vencimento em 3 dias úteis',
      icon: <FileText className="w-5 h-5" />,
    });
  }
  if (settings.enableDigitalWallet) {
    availableMethods.push({
      id: 'digital_wallet',
      label: 'Carteira Digital',
      desc: 'Carteiras suportadas pelo intermediador',
      icon: <Wallet className="w-5 h-5" />,
    });
  }

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[#52525B] hover:text-[#09090B] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Voltar para a loja</span>
      </button>

      <div className="pb-6 border-b border-[#E5E5E0] mb-8">
        <h1 className="font-display text-4xl sm:text-5xl font-bold text-[#09090B]">
          Finalizar Compra
        </h1>
        <p className="mt-1 text-sm text-[#71717A] inline-flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#8C6B28]" />
          Checkout seguro integrado ao {getGatewayLabel(settings.activeGateway)} · Nunca armazenamos dados de cartão.
        </p>
      </div>

      <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left: Customer, Address, Payment */}
        <div className="lg:col-span-7 space-y-8">
          {/* 1. Dados Pessoais */}
          <section className="bg-white border border-[#E5E5E0] p-6 space-y-4">
            <h2 className="font-display text-2xl font-bold text-[#09090B]">
              1. Dados Pessoais
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Nome completo</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">CPF</label>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  placeholder="000.000.000-00"
                  value={cpf}
                  onChange={(e) => setCpf(formatCPF(e.target.value))}
                  className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#C5A059]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Telefone / WhatsApp</label>
                <input
                  type="text"
                  required
                  inputMode="tel"
                  placeholder="(11) 99999-9999"
                  value={phone}
                  onChange={(e) => setPhone(formatPhone(e.target.value))}
                  className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#C5A059]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">E-mail</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                  className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
                />
              </div>
            </div>
          </section>

          {/* 2. Endereço de Entrega */}
          <section className="bg-white border border-[#E5E5E0] p-6 space-y-4">
            <h2 className="font-display text-2xl font-bold text-[#09090B]">
              2. Endereço de Entrega
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                  CEP {cepLoading && <span className="text-[#8C6B28]">(buscando...)</span>}
                </label>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  placeholder="00000-000"
                  value={cep}
                  onChange={(e) => setCep(formatCEP(e.target.value))}
                  className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#C5A059]"
                />
                {cepError && <p className="text-xs text-red-600 mt-1">{cepError}</p>}
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Endereço</label>
                <input
                  type="text"
                  required
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Número</label>
                <input
                  type="text"
                  required
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Complemento</label>
                <input
                  type="text"
                  value={complement}
                  onChange={(e) => setComplement(e.target.value)}
                  placeholder="Apto, bloco..."
                  className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Bairro</label>
                <input
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Cidade</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Estado (UF)</label>
                <input
                  type="text"
                  required
                  maxLength={2}
                  placeholder="SP"
                  value={stateUf}
                  onChange={(e) => setStateUf(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
                  className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm uppercase focus:outline-none focus:border-[#C5A059]"
                />
              </div>
            </div>

            {shippingQuote && (
              <div className="pt-3 space-y-2">
                <p className="text-xs font-semibold text-[#3F3F46]">Modalidade de envio</p>
                {shippingQuote.message && (
                  <div className="p-3 bg-[#F4F4F2] border border-[#C5A059]/60 text-xs text-[#3F3F46] leading-relaxed">
                    {shippingQuote.message}
                  </div>
                )}
                {shippingQuote.options.map((opt) => (
                  <label
                    key={opt.id}
                    className={`flex items-center justify-between p-3 border text-sm cursor-pointer ${
                      shippingId === opt.id
                        ? 'border-[#C5A059] bg-[#C5A059]/8'
                        : 'border-[#E5E5E0] hover:border-[#A1A1AA]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="checkout-shipping"
                        checked={shippingId === opt.id}
                        onChange={() => setShippingId(opt.id)}
                        className="accent-[#09090B]"
                      />
                      <div>
                        <span className="font-semibold text-[#09090B]">{opt.name}</span>
                        <span className="block text-xs text-[#71717A]">
                          {opt.toBeArranged
                            ? `${opt.carrier} · Confirmado após o pedido via WhatsApp`
                            : `${opt.carrier} · ${opt.daysMin} a ${opt.daysMax} dias úteis`}
                        </span>
                      </div>
                    </div>
                    <span className="font-bold text-[#09090B] tabular-nums">
                      {opt.toBeArranged ? 'A combinar' : opt.free ? 'Grátis' : formatBRL(opt.price)}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </section>

          {/* 3. Forma de Pagamento */}
          <section className="bg-white border border-[#E5E5E0] p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-bold text-[#09090B]">
                3. Forma de Pagamento
              </h2>
              <span className="text-xs text-[#71717A]">
                Gateway ativo: <strong className="text-[#09090B]">{getGatewayLabel(settings.activeGateway)}</strong>
              </span>
            </div>

            {!activeGatewayConfigured && (
              <div className="p-3.5 bg-[#F4F4F2] border border-[#C5A059]/60 text-xs text-[#3F3F46] leading-relaxed">
                {settings.pixKey && paymentMethod === 'pix' ? (
                  <>
                    O pagamento via <strong>PIX da loja</strong> está ativo com QR Code, código copia e cola e chave telefone para transferência direta com conferência da equipe. Para confirmação automática e cartão/boleto online, configure as chaves de API do <strong>{getGatewayLabel(settings.activeGateway)}</strong>.
                  </>
                ) : (
                  <>
                    As credenciais da API do <strong>{getGatewayLabel(settings.activeGateway)}</strong> ainda não foram definidas no servidor. Seu pedido será registrado como <em>Aguardando Pagamento</em> e poderá ser concluído via PIX da loja (se selecionado) ou via WhatsApp.
                  </>
                )}
              </div>
            )}

            <div className="space-y-2.5">
              {availableMethods.map((m) => (
                <label
                  key={m.id}
                  className={`flex items-center gap-3.5 p-4 border cursor-pointer transition-colors ${
                    paymentMethod === m.id
                      ? 'border-[#C5A059] bg-[#C5A059]/8'
                      : 'border-[#E5E5E0] hover:border-[#A1A1AA]'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment-method"
                    checked={paymentMethod === m.id}
                    onChange={() => setPaymentMethod(m.id)}
                    className="accent-[#09090B]"
                  />
                  <span className="text-[#09090B]">{m.icon}</span>
                  <div className="flex-1">
                    <span className="block text-sm font-semibold text-[#09090B]">{m.label}</span>
                    <span className="block text-xs text-[#71717A]">{m.desc}</span>
                  </div>
                </label>
              ))}
            </div>

            {paymentMethod === 'credit_card' && (
              <div className="pt-3 space-y-3 border-t border-[#E5E5E0]">
                <div>
                  <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                    Parcelamento (Visa, Mastercard, Elo, American Express)
                  </label>
                  <select
                    value={installments}
                    onChange={(e) => setInstallments(Number(e.target.value))}
                    className="w-full border border-[#D4D4CE] bg-white px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#C5A059]"
                  >
                    {installmentOptions.map((opt) => (
                      <option key={opt.n} value={opt.n}>
                        {opt.n}x de {formatBRL(opt.value)}{' '}
                        {opt.interestFree ? 'sem juros' : `(total ${formatBRL(opt.total)})`}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="text-xs text-[#52525B] flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#8C6B28] shrink-0 mt-0.5" />
                  Por segurança, os dados do cartão são inseridos diretamente no ambiente criptografado do {getGatewayLabel(settings.activeGateway)} após confirmar o pedido.
                </p>
              </div>
            )}
          </section>

          {submitError && (
            <div className="p-4 border border-red-300 bg-red-50 text-sm text-red-700">
              {submitError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 px-6 bg-[#C5A059] hover:bg-[#B08D46] text-[#09090B] font-bold text-sm tracking-[0.1em] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting
              ? 'Processando pedido...'
              : `CONFIRMAR PEDIDO — ${formatBRL(total)}`}
          </button>
        </div>

        {/* Right: Order Summary */}
        <aside className="lg:col-span-5">
          <div className="lg:sticky lg:top-24 bg-white border border-[#E5E5E0] p-6 space-y-5">
            <h2 className="font-display text-2xl font-bold text-[#09090B]">
              Resumo da Compra
            </h2>

            <div className="space-y-4 max-h-80 overflow-y-auto pr-1">
              {resolvedItems.map((item) => (
                <div key={`${item.productId}-${item.size}`} className="flex gap-3">
                  <div className="w-16 h-20 bg-[#F2F2EE] shrink-0 overflow-hidden">
                    <JerseyPreview product={item.product} showPhotoNotice={false} />
                  </div>
                  <div className="flex-1 min-w-0 text-xs">
                    <p className="font-semibold text-[#09090B] leading-snug">{item.product.name}</p>
                    <p className="text-[#71717A] mt-0.5">
                      Tamanho {item.size} · Qtd {item.quantity}
                    </p>
                    <p className="font-bold text-[#09090B] mt-1 tabular-nums">
                      {formatBRL(item.lineTotal)}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Coupon in Checkout */}
            <div className="pt-4 border-t border-[#E5E5E0] space-y-1.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Cupom de desconto"
                  className="flex-1 min-w-0 border border-[#D4D4CE] px-3 py-2 text-xs uppercase focus:outline-none focus:border-[#C5A059]"
                />
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  className="px-4 py-2 bg-[#09090B] text-white text-xs font-semibold cursor-pointer"
                >
                  Aplicar
                </button>
              </div>
              {couponError && <p className="text-xs text-red-600">{couponError}</p>}
              {couponCode && couponDiscount > 0 && (
                <p className="text-xs text-[#8C6B28] tabular-nums">
                  Cupom {couponCode}: -{formatBRL(couponDiscount)}
                </p>
              )}
            </div>

            {/* Totals */}
            <div className="pt-4 border-t border-[#E5E5E0] space-y-2 text-sm">
              <div className="flex justify-between text-[#52525B]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatBRL(subtotal)}</span>
              </div>
              {couponDiscount > 0 && (
                <div className="flex justify-between text-[#8C6B28]">
                  <span>Desconto ({couponCode})</span>
                  <span className="tabular-nums">-{formatBRL(couponDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#52525B]">
                <span>Frete</span>
                <span className="tabular-nums">
                  {selectedShip
                    ? selectedShip.toBeArranged
                      ? 'A combinar'
                      : selectedShip.free
                        ? 'Grátis'
                        : formatBRL(selectedShip.price)
                    : 'Informe o CEP'}
                </span>
              </div>
              {pixDiscount > 0 && (
                <div className="flex justify-between text-[#8C6B28]">
                  <span>Desconto PIX ({settings.pixDiscountPercent}%)</span>
                  <span className="tabular-nums">-{formatBRL(pixDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between pt-3 border-t border-[#E5E5E0] text-lg font-bold text-[#09090B]">
                <span>Total</span>
                <span className="tabular-nums">{formatBRL(total)}</span>
              </div>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
};
