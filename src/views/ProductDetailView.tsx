import React, { useState } from 'react';
import {
  ArrowLeft,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { quoteShipping } from '../api/client';
import { JerseyPreview } from '../components/JerseyPreview';
import { ProductCard } from '../components/ProductCard';
import {
  CATEGORY_LABELS,
  JERSEY_SIZES,
  type JerseySize,
  type Product,
  type ShippingQuote,
  type StoreSettings,
} from '../types';
import {
  buildWhatsAppUrl,
  calculateInstallment,
  formatBRL,
  formatCEP,
  getEffectivePrice,
} from '../utils/format';

interface ProductDetailViewProps {
  product: Product;
  allProducts: Product[];
  settings: StoreSettings;
  onBack: () => void;
  onAddToCart: (product: Product, size: JerseySize, quantity: number) => void;
  onBuyNow: (product: Product, size: JerseySize, quantity: number) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product, size: JerseySize) => void;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  product,
  allProducts,
  settings,
  onBack,
  onAddToCart,
  onBuyNow,
  onSelectProduct,
  onQuickAdd,
}) => {
  const firstAvailable =
    JERSEY_SIZES.find((s) => (product.stockBySize[s] ?? 0) > 0) || 'M';
  const [selectedSize, setSelectedSize] = useState<JerseySize>(firstAvailable);
  const [quantity, setQuantity] = useState(1);
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  const [cepInput, setCepInput] = useState('');
  const [shipQuote, setShipQuote] = useState<ShippingQuote | null>(null);
  const [shipLoading, setShipLoading] = useState(false);
  const [shipError, setShipError] = useState('');

  React.useEffect(() => {
    const avail = JERSEY_SIZES.find((s) => (product.stockBySize[s] ?? 0) > 0) || 'M';
    setSelectedSize(avail);
    setQuantity(1);
    setActiveImageIdx(0);
    setShipQuote(null);
    setShipError('');
  }, [product]);

  const effectivePrice = getEffectivePrice(product);
  const hasPromo = effectivePrice < product.price;
  const pixPrice =
    settings.pixDiscountPercent > 0
      ? effectivePrice * (1 - settings.pixDiscountPercent / 100)
      : effectivePrice;
  const maxInst = Math.max(1, settings.maxInstallments);
  const instInfo = calculateInstallment(
    effectivePrice,
    maxInst,
    settings.interestFreeInstallments,
    settings.monthlyInterestRate
  );
  const stockForSize = product.stockBySize[selectedSize] ?? 0;

  const related = allProducts
    .filter(
      (p) =>
        p.id !== product.id &&
        (p.league === product.league || p.categories.some((c) => product.categories.includes(c)))
    )
    .slice(0, 3);

  const whatsappUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    `Olá! Gostaria de comprar/tirar dúvidas sobre a camisa:\n${product.name} (${product.season} - Versão ${product.version})\nTamanho desejado: ${selectedSize}\nQuantidade: ${quantity}\nValor: ${formatBRL(effectivePrice * quantity)}`
  );

  async function handleCalcShip(e: React.FormEvent) {
    e.preventDefault();
    setShipError('');
    setShipLoading(true);
    try {
      const q = await quoteShipping(cepInput, effectivePrice * quantity, quantity, [
        { productId: product.id, quantity },
      ]);
      setShipQuote(q);
    } catch (err) {
      setShipError(err instanceof Error ? err.message : 'CEP inválido.');
    } finally {
      setShipLoading(false);
    }
  }

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[#52525B] hover:text-[#09090B] mb-8 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Voltar ao catálogo</span>
      </button>

      {/* Main Contiguous PDP Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Left: Sticky Gallery */}
        <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-4">
          <div className="aspect-[4/4.2] w-full bg-[#F2F2EE] border border-[#E5E5E0] overflow-hidden">
            <JerseyPreview
              product={product}
              imageIndex={activeImageIdx}
              showPhotoNotice={product.images.length === 0}
            />
          </div>

          {product.images.length > 1 && (
            <div className="grid grid-cols-5 gap-3">
              {product.images.map((url, idx) => (
                <button
                  key={`${url}-${idx}`}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={`aspect-square border overflow-hidden cursor-pointer ${
                    activeImageIdx === idx ? 'border-[#C5A059] ring-1 ring-[#C5A059]' : 'border-[#E5E5E0]'
                  }`}
                >
                  <img src={url} alt={`${product.name} foto ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Purchase Module */}
        <div className="lg:col-span-5 space-y-6">
          <div className="border-b border-[#E5E5E0] pb-6">
            <p className="text-xs text-[#71717A] tracking-wide">
              {product.club} · {product.league} · {product.season} · Versão {product.version}
            </p>
            <h1 className="mt-2 font-display text-4xl sm:text-5xl font-bold text-[#09090B] leading-[1.02]">
              {product.name}
            </h1>
            <p className="mt-1.5 text-xs text-[#71717A] tabular-nums">
              Modelo: {product.model} · Gênero: {product.gender} · SKU: {product.sku}
            </p>

            {/* Price Block */}
            <div className="mt-6">
              {hasPromo && (
                <p className="text-sm text-[#71717A] line-through tabular-nums">
                  {formatBRL(product.price)}
                </p>
              )}
              <div className="flex items-baseline gap-3">
                <span className="text-3xl sm:text-4xl font-bold text-[#09090B] tabular-nums">
                  {formatBRL(effectivePrice)}
                </span>
                {hasPromo && (
                  <span className="text-xs font-bold text-[#8C6B28]">
                    Economize {formatBRL(product.price - effectivePrice)}
                  </span>
                )}
              </div>

              {settings.pixDiscountPercent > 0 && (
                <p className="mt-2 text-sm text-[#3F3F46] tabular-nums">
                  <span className="font-bold text-[#8C6B28]">{formatBRL(pixPrice)}</span> via PIX (
                  {settings.pixDiscountPercent}% de desconto)
                </p>
              )}

              <p className="mt-1 text-xs text-[#52525B] tabular-nums">
                ou em até {maxInst}x de {formatBRL(instInfo.value)}{' '}
                {instInfo.interestFree ? 'sem juros' : 'no cartão de crédito'}
              </p>
            </div>
          </div>

          {/* Size Selector */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold tracking-[0.1em] uppercase text-[#09090B]">
                Tamanho
              </span>
              <span className="text-xs text-[#71717A] tabular-nums">
                {stockForSize > 0
                  ? `${stockForSize} em estoque no tamanho ${selectedSize}`
                  : `Esgotado no tamanho ${selectedSize}`}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {JERSEY_SIZES.map((sz) => {
                const avail = product.stockBySize[sz] ?? 0;
                const active = selectedSize === sz;
                return (
                  <button
                    key={sz}
                    type="button"
                    disabled={avail === 0}
                    onClick={() => {
                      setSelectedSize(sz);
                      setQuantity((q) => Math.min(q, Math.max(1, avail)));
                    }}
                    className={`py-3 text-sm font-bold border transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 disabled:line-through ${
                      active
                        ? 'bg-[#09090B] border-[#09090B] text-[#DFC487]'
                        : 'bg-white border-[#D4D4CE] text-[#09090B] hover:border-[#09090B]'
                    }`}
                  >
                    {sz}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity */}
          <div className="flex items-center gap-4">
            <span className="text-xs font-bold tracking-[0.1em] uppercase text-[#09090B]">
              Quantidade
            </span>
            <div className="inline-flex items-center border border-[#D4D4CE] bg-white">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Diminuir quantidade"
                className="w-10 h-10 flex items-center justify-center hover:bg-[#F4F4F2] cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center text-sm font-bold tabular-nums">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(Math.max(1, stockForSize), q + 1))}
                aria-label="Aumentar quantidade"
                className="w-10 h-10 flex items-center justify-center hover:bg-[#F4F4F2] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Action CTAs */}
          <div className="space-y-3 pt-2">
            <button
              type="button"
              disabled={stockForSize === 0}
              onClick={() => onBuyNow(product, selectedSize, quantity)}
              className="w-full py-4 px-6 bg-[#C5A059] hover:bg-[#B08D46] text-[#09090B] font-bold text-sm tracking-[0.1em] disabled:bg-zinc-200 disabled:text-zinc-500 transition-colors cursor-pointer"
            >
              COMPRAR AGORA
            </button>

            <button
              type="button"
              disabled={stockForSize === 0}
              onClick={() => onAddToCart(product, selectedSize, quantity)}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 bg-[#09090B] hover:bg-[#27272A] text-white font-semibold text-xs tracking-[0.1em] disabled:bg-zinc-200 disabled:text-zinc-500 transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>ADICIONAR AO CARRINHO</span>
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 border border-[#09090B] bg-white hover:bg-[#F4F4F2] text-[#09090B] font-semibold text-xs tracking-[0.1em] transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>COMPRAR PELO WHATSAPP</span>
            </a>
          </div>

          {/* Shipping Quote */}
          <form onSubmit={handleCalcShip} className="pt-5 border-t border-[#E5E5E0] space-y-2.5">
            <label className="text-xs font-bold tracking-[0.1em] uppercase text-[#09090B] inline-flex items-center gap-2">
              <Truck className="w-4 h-4" />
              Calcular Frete e Prazo
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={cepInput}
                onChange={(e) => setCepInput(formatCEP(e.target.value))}
                placeholder="Digite seu CEP (00000-000)"
                className="flex-1 border border-[#D4D4CE] bg-white px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#C5A059]"
              />
              <button
                type="submit"
                disabled={shipLoading}
                className="px-5 py-2.5 bg-[#09090B] text-white text-xs font-semibold tracking-wider hover:bg-[#27272A] cursor-pointer"
              >
                {shipLoading ? 'Calculando...' : 'Calcular'}
              </button>
            </div>
            {shipError && <p className="text-xs text-red-600">{shipError}</p>}
            {shipQuote && (
              <div className="mt-2 space-y-1.5 text-xs">
                <p className="text-[#71717A]">
                  Entrega para {shipQuote.city} / {shipQuote.state}
                </p>
                {shipQuote.message && (
                  <p className="text-[11px] text-[#52525B] bg-[#F4F4F2] border border-[#E5E5E0] p-2.5 leading-relaxed">
                    {shipQuote.message}
                  </p>
                )}
                {shipQuote.options.map((opt) => (
                  <div
                    key={opt.id}
                    className="flex items-center justify-between py-2 px-3 bg-[#F4F4F2] border border-[#E5E5E0]"
                  >
                    <div>
                      <span className="font-semibold text-[#09090B]">{opt.name}</span>
                      <span className="block text-[#71717A]">
                        {opt.toBeArranged
                          ? 'Confirmado via WhatsApp'
                          : `${opt.daysMin} a ${opt.daysMax} dias úteis`}
                      </span>
                    </div>
                    <span className="font-bold text-[#09090B] tabular-nums">
                      {opt.toBeArranged ? 'A combinar' : opt.free ? 'Grátis' : formatBRL(opt.price)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </form>

          {/* Description */}
          <div className="pt-5 border-t border-[#E5E5E0] space-y-3">
            <h2 className="text-xs font-bold tracking-[0.1em] uppercase text-[#09090B]">
              Descrição Detalhada
            </h2>
            <p className="text-sm leading-relaxed text-[#3F3F46]">{product.description}</p>
            <p className="text-xs text-[#71717A]">
              Categorias: {product.categories.map((c) => CATEGORY_LABELS[c]).join(' · ')}
            </p>
            <div className="flex items-center gap-2 text-xs text-[#52525B] pt-2">
              <ShieldCheck className="w-4 h-4 text-[#8C6B28]" />
              <span>Compra protegida e garantia de troca em até 30 dias.</span>
            </div>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-20 pt-14 border-t border-[#E5E5E0]">
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#09090B] mb-8">
            Outras Camisas que Você Pode Gostar
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {related.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                settings={settings}
                onSelect={onSelectProduct}
                onQuickAdd={onQuickAdd}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
