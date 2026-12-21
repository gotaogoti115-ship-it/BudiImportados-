import React, { useState } from 'react';
import { ArrowRight, MessageCircle, Minus, Plus, Tag, Trash2, Truck, X } from 'lucide-react';
import { quoteShipping, validateCouponApi } from '../api/client';
import {
  JERSEY_SIZES,
  type CartItem,
  type JerseySize,
  type Product,
  type ShippingQuote,
  type StoreSettings,
} from '../types';
import { buildWhatsAppUrl, formatBRL, formatCEP, getEffectivePrice } from '../utils/format';
import { JerseyPreview } from './JerseyPreview';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  products: Product[];
  settings: StoreSettings;
  couponCode: string;
  couponDiscount: number;
  shippingQuote: ShippingQuote | null;
  selectedShippingId: string;
  onClose: () => void;
  onUpdateQty: (productId: string, size: JerseySize, delta: number) => void;
  onChangeSize: (productId: string, oldSize: JerseySize, newSize: JerseySize) => void;
  onRemove: (productId: string, size: JerseySize) => void;
  onApplyCoupon: (code: string, discount: number) => void;
  onSetShipping: (quote: ShippingQuote, optionId: string) => void;
  onProceedCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  items,
  products,
  settings,
  couponCode,
  couponDiscount,
  shippingQuote,
  selectedShippingId,
  onClose,
  onUpdateQty,
  onChangeSize,
  onRemove,
  onApplyCoupon,
  onSetShipping,
  onProceedCheckout,
}) => {
  const [cepInput, setCepInput] = useState(shippingQuote?.cep ? formatCEP(shippingQuote.cep) : '');
  const [shippingLoading, setShippingLoading] = useState(false);
  const [shippingError, setShippingError] = useState('');

  const [couponInput, setCouponInput] = useState(couponCode);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState('');

  if (!open) return null;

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
  const selectedShip = shippingQuote?.options.find((o) => o.id === selectedShippingId) || shippingQuote?.options[0] || null;
  const shippingCost = selectedShip?.price ?? 0;
  const total = Math.max(0, subtotal - couponDiscount + shippingCost);
  const freeThreshold = settings.freeShippingThreshold;
  const freeRemaining = Math.max(0, freeThreshold - subtotal);
  const freeProgress = freeThreshold > 0 ? Math.min(100, (subtotal / freeThreshold) * 100) : 100;

  async function handleCalcShipping(e: React.FormEvent) {
    e.preventDefault();
    setShippingError('');
    setShippingLoading(true);
    try {
      const q = await quoteShipping(
        cepInput,
        Math.max(0, subtotal - couponDiscount),
        Math.max(1, totalCount),
        items.map((i) => ({ productId: i.productId, quantity: i.quantity }))
      );
      onSetShipping(q, q.options[0]?.id || 'a-combinar');
    } catch (err) {
      setShippingError(err instanceof Error ? err.message : 'Erro ao calcular frete.');
    } finally {
      setShippingLoading(false);
    }
  }

  async function handleApplyCoupon(e: React.FormEvent) {
    e.preventDefault();
    setCouponError('');
    if (!couponInput.trim()) {
      onApplyCoupon('', 0);
      return;
    }
    setCouponLoading(true);
    try {
      const res = await validateCouponApi(couponInput.trim(), subtotal);
      onApplyCoupon(res.code, res.discount);
    } catch (err) {
      onApplyCoupon('', 0);
      setCouponError(err instanceof Error ? err.message : 'Cupom inválido.');
    } finally {
      setCouponLoading(false);
    }
  }

  const whatsappSummary = buildWhatsAppUrl(
    settings.whatsappNumber,
    [
      'Olá! Gostaria de finalizar meu pedido na DIBES IMPORTADOS:',
      ...resolvedItems.map(
        (i) => `- ${i.quantity}x ${i.product.name} (${i.size}) — ${formatBRL(i.lineTotal)}`
      ),
      couponCode ? `Cupom: ${couponCode} (-${formatBRL(couponDiscount)})` : '',
      selectedShip ? `Frete (${selectedShip.name}): ${selectedShip.free ? 'Grátis' : formatBRL(selectedShip.price)}` : '',
      `Total estimado: ${formatBRL(total)}`,
    ]
      .filter(Boolean)
      .join('\n')
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="relative z-10 w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-[#E5E5E0]"
        role="dialog"
        aria-modal="true"
        aria-label="Sacola de compras"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E5E5E0] flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-[#09090B]">
              Sua Sacola
            </h2>
            <p className="text-xs text-[#71717A] tabular-nums">
              {totalCount} {totalCount === 1 ? 'item selecionado' : 'itens selecionados'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar sacola"
            className="p-2 text-[#52525B] hover:text-[#09090B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free Shipping Bar */}
        {settings.freeShippingEnabled && resolvedItems.length > 0 && (
          <div className="px-6 py-3 bg-[#F4F4F2] border-b border-[#E5E5E0]">
            <p className="text-xs text-[#3F3F46] tabular-nums">
              {freeRemaining === 0 ? (
                <span className="font-semibold text-[#8C6B28]">
                  Você ganhou frete grátis na modalidade econômica.
                </span>
              ) : (
                <>
                  Faltam <span className="font-semibold text-[#09090B]">{formatBRL(freeRemaining)}</span> para frete grátis.
                </>
              )}
            </p>
            <div className="mt-2 h-1.5 w-full bg-[#E5E5E0] overflow-hidden">
              <div
                className="h-full bg-[#C5A059] transition-all duration-300"
                style={{ width: `${freeProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Items List */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {resolvedItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <p className="font-display text-2xl font-bold text-[#09090B]">
                Sua sacola está vazia
              </p>
              <p className="mt-2 text-sm text-[#71717A] max-w-xs">
                Explore os mantos dos maiores clubes e seleções do mundo para montar seu pedido.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 bg-[#09090B] text-white text-xs font-semibold tracking-wider px-6 py-3 hover:bg-[#C5A059] hover:text-[#09090B] transition-colors cursor-pointer"
              >
                Continuar Comprando
              </button>
            </div>
          ) : (
            resolvedItems.map((item) => (
              <div
                key={`${item.productId}-${item.size}`}
                className="flex gap-4 pb-5 border-b border-[#E5E5E0]"
              >
                <div className="w-20 h-24 shrink-0 bg-[#F2F2EE] overflow-hidden">
                  <JerseyPreview product={item.product} showPhotoNotice={false} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] text-[#71717A]">
                        {item.product.club} · {item.product.version}
                      </p>
                      <h3 className="text-sm font-semibold text-[#09090B] leading-snug">
                        {item.product.name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(item.productId, item.size)}
                      aria-label={`Remover ${item.product.name}`}
                      className="text-[#71717A] hover:text-red-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <select
                        value={item.size}
                        aria-label="Tamanho"
                        onChange={(e) =>
                          onChangeSize(item.productId, item.size, e.target.value as JerseySize)
                        }
                        className="text-xs font-semibold border border-[#D4D4CE] bg-white px-2 py-1 focus:outline-none focus:border-[#C5A059]"
                      >
                        {JERSEY_SIZES.map((sz) => (
                          <option
                            key={sz}
                            value={sz}
                            disabled={(item.product.stockBySize[sz] ?? 0) === 0 && sz !== item.size}
                          >
                            {sz}
                          </option>
                        ))}
                      </select>

                      <div className="inline-flex items-center border border-[#D4D4CE]">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.productId, item.size, -1)}
                          aria-label="Diminuir quantidade"
                          className="w-7 h-7 flex items-center justify-center hover:bg-[#F4F4F2] cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-7 text-center text-xs font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.productId, item.size, 1)}
                          aria-label="Aumentar quantidade"
                          className="w-7 h-7 flex items-center justify-center hover:bg-[#F4F4F2] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <span className="text-sm font-bold text-[#09090B] tabular-nums">
                      {formatBRL(item.lineTotal)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}

          {/* Coupon & Shipping forms */}
          {resolvedItems.length > 0 && (
            <div className="space-y-4 pt-1">
              {/* Coupon */}
              <form onSubmit={handleApplyCoupon} className="space-y-1.5">
                <label className="text-xs font-semibold text-[#3F3F46] inline-flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" />
                  Cupom de desconto
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Ex: BEMVINDO10"
                    className="flex-1 min-w-0 border border-[#D4D4CE] px-3 py-2 text-xs font-medium uppercase tracking-wide focus:outline-none focus:border-[#C5A059]"
                  />
                  <button
                    type="submit"
                    disabled={couponLoading}
                    className="px-4 py-2 bg-[#09090B] text-white text-xs font-semibold hover:bg-[#27272A] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {couponLoading ? '...' : 'Aplicar'}
                  </button>
                </div>
                {couponError && <p className="text-xs text-red-600">{couponError}</p>}
                {couponCode && couponDiscount > 0 && (
                  <p className="text-xs text-[#8C6B28] font-medium tabular-nums">
                    Cupom {couponCode} aplicado: -{formatBRL(couponDiscount)}
                  </p>
                )}
              </form>

              {/* Shipping Quote */}
              <form onSubmit={handleCalcShipping} className="space-y-1.5">
                <label className="text-xs font-semibold text-[#3F3F46] inline-flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5" />
                  Calcular frete (CEP)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={cepInput}
                    onChange={(e) => setCepInput(formatCEP(e.target.value))}
                    placeholder="00000-000"
                    inputMode="numeric"
                    className="flex-1 min-w-0 border border-[#D4D4CE] px-3 py-2 text-xs font-medium tabular-nums focus:outline-none focus:border-[#C5A059]"
                  />
                  <button
                    type="submit"
                    disabled={shippingLoading}
                    className="px-4 py-2 bg-[#09090B] text-white text-xs font-semibold hover:bg-[#27272A] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {shippingLoading ? '...' : 'Calcular'}
                  </button>
                </div>
                {shippingError && <p className="text-xs text-red-600">{shippingError}</p>}
                {shippingQuote && (
                  <div className="mt-2 space-y-1.5">
                    <p className="text-[11px] text-[#71717A]">
                      {shippingQuote.city} / {shippingQuote.state}
                    </p>
                    {shippingQuote.message && (
                      <p className="text-[11px] text-[#52525B] bg-[#F4F4F2] border border-[#E5E5E0] p-2 leading-relaxed">
                        {shippingQuote.message}
                      </p>
                    )}
                    {shippingQuote.options.map((opt) => (
                      <label
                        key={opt.id}
                        className={`flex items-center justify-between p-2.5 border text-xs cursor-pointer transition-colors ${
                          selectedShip?.id === opt.id
                            ? 'border-[#C5A059] bg-[#C5A059]/8'
                            : 'border-[#E5E5E0] hover:border-[#A1A1AA]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="drawer-shipping"
                            checked={selectedShip?.id === opt.id}
                            onChange={() => onSetShipping(shippingQuote, opt.id)}
                            className="accent-[#09090B]"
                          />
                          <div>
                            <span className="font-semibold text-[#09090B]">{opt.name}</span>
                            <span className="block text-[11px] text-[#71717A]">
                              {opt.toBeArranged
                                ? 'Confirmado via WhatsApp'
                                : `${opt.daysMin} a ${opt.daysMax} dias úteis`}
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
              </form>
            </div>
          )}
        </div>

        {/* Footer Totals */}
        {resolvedItems.length > 0 && (
          <div className="border-t border-[#E5E5E0] px-6 py-5 bg-[#FAFAFA] space-y-3">
            <div className="space-y-1.5 text-sm">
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
                    : 'Calcular no checkout'}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E5E5E0] text-base font-bold text-[#09090B]">
                <span>Total</span>
                <span className="tabular-nums">{formatBRL(total)}</span>
              </div>
              {settings.pixDiscountPercent > 0 && (
                <p className="text-[11px] text-[#8C6B28] text-right tabular-nums">
                  ou {formatBRL(Math.max(0, total - ((subtotal - couponDiscount) * settings.pixDiscountPercent) / 100))} no PIX ({settings.pixDiscountPercent}% off nos produtos)
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onProceedCheckout}
              className="w-full inline-flex items-center justify-center gap-2 bg-[#09090B] hover:bg-[#C5A059] hover:text-[#09090B] text-white font-semibold text-sm py-3.5 px-5 transition-colors cursor-pointer"
            >
              <span>Finalizar Compra</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <a
              href={whatsappSummary}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 border border-[#D4D4CE] bg-white hover:border-[#09090B] text-[#09090B] font-semibold text-xs py-2.5 px-4 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Enviar Pedido pelo WhatsApp</span>
            </a>
          </div>
        )}
      </aside>
    </div>
  );
};
