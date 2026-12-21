import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  CreditCard,
  MessageCircle,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react';
import { submitReviewApi } from '../api/client';
import { ProductCard } from '../components/ProductCard';
import type {
  AppView,
  CustomerReview,
  JerseySize,
  Product,
  ProductCategory,
  PromoBanner,
  StoreSettings,
} from '../types';
import { buildWhatsAppUrl, isSafeMediaUrl } from '../utils/format';

interface HomeViewProps {
  products: Product[];
  banners: PromoBanner[];
  reviews: CustomerReview[];
  settings: StoreSettings;
  onNavigate: (view: AppView, category?: ProductCategory | 'all' | 'bestsellers' | 'new' | 'offers') => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product, size: JerseySize) => void;
  onReviewAdded: (review: CustomerReview) => void;
}

type ShowcaseTab = 'featured' | 'bestsellers' | 'new' | 'offers' | 'retro';

export const HomeView: React.FC<HomeViewProps> = ({
  products,
  banners,
  reviews,
  settings,
  onNavigate,
  onSelectProduct,
  onQuickAdd,
  onReviewAdded,
}) => {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('featured');
  const [openFaqId, setOpenFaqId] = useState<string | null>(settings.faqs[0]?.id ?? null);

  // Review form state
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [revName, setRevName] = useState('');
  const [revCity, setRevCity] = useState('');
  const [revProduct, setRevProduct] = useState(products[0]?.name || '');
  const [revRating, setRevRating] = useState(5);
  const [revOrder, setRevOrder] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revMsg, setRevMsg] = useState('');
  const [revErr, setRevErr] = useState('');
  const [revLoading, setRevLoading] = useState(false);

  const heroBanner = banners.find((b) => b.order === 1) || banners[0];
  const secondaryBanners = banners.filter((b) => b.id !== heroBanner?.id).slice(0, 5);

  const heroImageUrl =
    heroBanner && isSafeMediaUrl(heroBanner.imageUrl)
      ? heroBanner.imageUrl
      : '/src/assets/images/hero_dibes_campaign_1797885898401.jpg';

  const tabProducts = products.filter((p) => {
    if (activeTab === 'featured') return p.featured;
    if (activeTab === 'bestsellers') return p.bestseller;
    if (activeTab === 'new') return p.newRelease;
    if (activeTab === 'offers') return p.specialOffer || (p.promoPrice !== null && p.promoPrice < p.price);
    return p.categories.includes('retro');
  });

  const visibleProducts = (tabProducts.length > 0 ? tabProducts : products).slice(0, 6);

  function handleBannerClick(target: string) {
    if (target === 'catalog') {
      onNavigate('catalog', 'all');
    } else {
      onNavigate('catalog', target as ProductCategory);
    }
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    setRevErr('');
    setRevMsg('');
    setRevLoading(true);
    try {
      const res = await submitReviewApi({
        authorName: revName,
        city: revCity,
        productName: revProduct,
        rating: revRating,
        comment: revComment,
        orderNumber: revOrder || undefined,
      });
      setRevMsg(res.message);
      if (res.review.approved) {
        onReviewAdded(res.review);
      }
      setRevName('');
      setRevCity('');
      setRevOrder('');
      setRevComment('');
      setShowReviewForm(false);
    } catch (err) {
      setRevErr(err instanceof Error ? err.message : 'Erro ao enviar avaliação.');
    } finally {
      setRevLoading(false);
    }
  }

  return (
    <div className="bg-[#FAFAFA]">
      {/* 1. HERO CAMPAIGN */}
      <section className="relative w-full bg-[#09090B] text-white overflow-hidden">
        <div className="relative max-w-[1380px] mx-auto min-h-[540px] sm:min-h-[600px] lg:min-h-[660px] flex items-center">
          {/* Background Image with Measured Contrast Scrim */}
          <img
            src={heroImageUrl}
            alt="Campanha oficial DIBES IMPORTADOS — camisas de futebol premium"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center lg:object-right opacity-90"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#09090B] via-[#09090B]/80 to-[#09090B]/15"
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#09090B]/75 via-transparent to-transparent"
            aria-hidden="true"
          />

          <div className="relative z-10 w-full px-4 sm:px-6 lg:px-10 py-16 sm:py-24">
            <div className="max-w-2xl animate-fade-in-up">
              <p className="text-xs sm:text-sm font-semibold tracking-[0.2em] text-[#DFC487] uppercase">
                {settings.storeName}
              </p>

              <h1 className="mt-4 font-display font-extrabold text-[clamp(2.85rem,6vw,4.75rem)] leading-[0.98] tracking-[0.01em] text-white text-balance">
                {heroBanner?.title || settings.tagline}
              </h1>

              <p className="mt-5 text-base sm:text-lg text-zinc-200 leading-relaxed max-w-lg">
                {heroBanner?.subtitle || settings.subtitle}
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => handleBannerClick(heroBanner?.ctaTarget || 'catalog')}
                  className="inline-flex items-center gap-3 bg-[#C5A059] hover:bg-[#DFC487] text-[#09090B] font-bold text-sm tracking-[0.1em] px-8 py-4 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{heroBanner?.ctaLabel || 'COMPRAR AGORA'}</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={2.5} />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('catalog', 'new')}
                  className="text-sm font-medium text-zinc-200 hover:text-[#DFC487] underline underline-offset-8 decoration-white/30 hover:decoration-[#DFC487] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Ver lançamentos
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Hairline Benefits Strip */}
        <div className="relative z-10 border-t border-white/10 bg-[#0E0E11]">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-5 grid grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
            <div className="flex items-start gap-3">
              <Truck className="w-5 h-5 text-[#C5A059] shrink-0 mt-0.5" strokeWidth={1.7} />
              <div>
                <p className="font-semibold text-white">Envio com Rastreio</p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {settings.freeShippingEnabled
                    ? `Frete grátis acima de R$ ${settings.freeShippingThreshold.toFixed(0)}`
                    : 'Entrega para todo o Brasil'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CreditCard className="w-5 h-5 text-[#C5A059] shrink-0 mt-0.5" strokeWidth={1.7} />
              <div>
                <p className="font-semibold text-white">PIX ou até {settings.maxInstallments}x</p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {settings.pixDiscountPercent > 0
                    ? `${settings.pixDiscountPercent}% de desconto no PIX`
                    : 'Cartões, débito e boleto'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#C5A059] shrink-0 mt-0.5" strokeWidth={1.7} />
              <div>
                <p className="font-semibold text-white">Compra Protegida</p>
                <p className="text-xs text-zinc-400 mt-0.5">Troca garantida em até 30 dias</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MessageCircle className="w-5 h-5 text-[#C5A059] shrink-0 mt-0.5" strokeWidth={1.7} />
              <div>
                <p className="font-semibold text-white">Atendimento Direto</p>
                <p className="text-xs text-zinc-400 mt-0.5">Suporte de tamanhos via WhatsApp</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. CURATED SHOWCASE GRID (Destaques / Mais Vendidos / Lançamentos / Ofertas / Retrô) */}
      <section className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-16 sm:py-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#E5E5E0]">
          <div>
            <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#09090B]">
              Coleção em Destaque
            </h2>
            <p className="mt-2 text-sm text-[#52525B]">
              Mantos selecionados dos principais clubes do Brasil, da Europa e seleções mundiais.
            </p>
          </div>

          {/* Interactive Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EFEFEB]" role="tablist">
            {(
              [
                ['featured', 'Destaques'],
                ['bestsellers', 'Mais Vendidos'],
                ['new', 'Lançamentos'],
                ['offers', 'Ofertas'],
                ['retro', 'Retrô'],
              ] as Array<[ShowcaseTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => setActiveTab(key)}
                className={`px-3.5 py-2 text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === key
                    ? 'bg-[#09090B] text-[#DFC487]'
                    : 'text-[#52525B] hover:text-[#09090B]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {products.length === 0 ? (
          <div className="mt-10 bg-white border border-[#E5E5E0] py-16 px-6 text-center">
            <p className="font-display text-3xl font-bold text-[#09090B]">
              Catálogo em atualização
            </p>
            <p className="mt-2 text-sm text-[#71717A]">
              Em breve novas camisas estarão disponíveis aqui.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
              {visibleProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  settings={settings}
                  onSelect={onSelectProduct}
                  onQuickAdd={onQuickAdd}
                />
              ))}
            </div>

            <div className="mt-12 flex justify-center">
              <button
                type="button"
                onClick={() => onNavigate('catalog', 'all')}
                className="inline-flex items-center gap-2.5 border border-[#09090B] bg-transparent hover:bg-[#09090B] text-[#09090B] hover:text-white text-xs font-bold tracking-[0.12em] px-8 py-3.5 transition-colors cursor-pointer"
              >
                <span>Ver Catálogo Completo ({products.length} Camisas)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </>
        )}
      </section>

      {/* 3. EDITORIAL COLLECTIONS (Generated Photography) */}
      {secondaryBanners.length > 0 && (
        <section className="bg-[#09090B] text-white py-16 sm:py-20">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
                  Explore por Universo
                </h2>
                <p className="mt-2 text-sm text-zinc-400">
                  Do futebol brasileiro aos gigantes europeus, seleções mundiais e edições históricas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('catalog', 'all')}
                className="text-sm font-medium text-[#DFC487] hover:text-white underline underline-offset-8 transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap"
              >
                Todas as categorias
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {secondaryBanners.map((banner, idx) => (
                <button
                  key={banner.id}
                  type="button"
                  onClick={() => handleBannerClick(banner.ctaTarget)}
                  className={`group relative overflow-hidden bg-[#141417] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] ${
                    idx === 3 ? 'lg:col-span-2 aspect-[16/9]' : 'aspect-[4/3]'
                  }`}
                >
                  <img
                    src={banner.imageUrl}
                    alt={banner.title}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent"
                    aria-hidden="true"
                  />
                  <div className="relative z-10 h-full p-6 sm:p-8 flex flex-col justify-end">
                    <h3 className="font-display text-3xl sm:text-4xl font-bold text-white leading-tight">
                      {banner.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-zinc-200 max-w-md">{banner.subtitle}</p>
                    <span className="mt-4 inline-flex items-center gap-2 text-xs font-semibold tracking-[0.12em] text-[#DFC487] group-hover:text-white transition-colors">
                      {banner.ctaLabel}
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. CREDIBILIDADE, AVALIAÇÕES REAIS & FAQ */}
      <section className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-16 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16">
        {/* Avaliações Reais */}
        <div className="lg:col-span-6">
          <div className="flex items-end justify-between gap-4 pb-5 border-b border-[#E5E5E0]">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#09090B]">
                Avaliações de Clientes
              </h2>
              <p className="mt-1 text-sm text-[#52525B]">
                Somente depoimentos reais enviados por clientes da loja.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowReviewForm((v) => !v)}
              className="text-xs font-semibold tracking-wider text-[#09090B] border border-[#09090B] px-3.5 py-2 hover:bg-[#09090B] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {showReviewForm ? 'Cancelar' : 'Avaliar compra'}
            </button>
          </div>

          {revMsg && (
            <div className="mt-4 p-4 bg-[#F4F4F2] border border-[#C5A059] text-sm text-[#09090B]">
              {revMsg}
            </div>
          )}

          {showReviewForm && (
            <form onSubmit={handleSubmitReview} className="mt-5 p-5 bg-white border border-[#E5E5E0] space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Seu nome</label>
                  <input
                    type="text"
                    required
                    value={revName}
                    onChange={(e) => setRevName(e.target.value)}
                    className="w-full border border-[#D4D4CE] px-3 py-2 text-sm focus:outline-none focus:border-[#C5A059]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Cidade / UF</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: São Paulo / SP"
                    value={revCity}
                    onChange={(e) => setRevCity(e.target.value)}
                    className="w-full border border-[#D4D4CE] px-3 py-2 text-sm focus:outline-none focus:border-[#C5A059]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Camisa adquirida</label>
                  <input
                    type="text"
                    required
                    value={revProduct}
                    onChange={(e) => setRevProduct(e.target.value)}
                    className="w-full border border-[#D4D4CE] px-3 py-2 text-sm focus:outline-none focus:border-[#C5A059]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                    Nº do pedido (opcional, verifica a compra)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: DB-1001"
                    value={revOrder}
                    onChange={(e) => setRevOrder(e.target.value)}
                    className="w-full border border-[#D4D4CE] px-3 py-2 text-sm focus:outline-none focus:border-[#C5A059]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Nota</label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRevRating(n)}
                      className="p-1 cursor-pointer"
                      aria-label={`${n} estrelas`}
                    >
                      <Star
                        className={`w-5 h-5 ${n <= revRating ? 'fill-[#C5A059] text-[#C5A059]' : 'text-zinc-300'}`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Seu depoimento</label>
                <textarea
                  required
                  minLength={8}
                  rows={3}
                  value={revComment}
                  onChange={(e) => setRevComment(e.target.value)}
                  className="w-full border border-[#D4D4CE] px-3 py-2 text-sm focus:outline-none focus:border-[#C5A059]"
                />
              </div>
              {revErr && <p className="text-xs text-red-600">{revErr}</p>}
              <button
                type="submit"
                disabled={revLoading}
                className="bg-[#09090B] text-white text-xs font-semibold tracking-wider px-6 py-2.5 hover:bg-[#C5A059] hover:text-[#09090B] transition-colors cursor-pointer"
              >
                {revLoading ? 'Enviando...' : 'Enviar Avaliação'}
              </button>
            </form>
          )}

          {reviews.length === 0 ? (
            <div className="mt-6 py-12 px-6 border border-dashed border-[#D4D4CE] bg-white text-center">
              <p className="text-base font-semibold text-[#09090B]">
                Ainda não há avaliações publicadas
              </p>
              <p className="mt-2 text-sm text-[#71717A] max-w-sm mx-auto">
                Não exibimos avaliações fictícias. Se você já comprou conosco, compartilhe sua experiência acima ou fale pelo nosso WhatsApp.
              </p>
              <a
                href={buildWhatsAppUrl(
                  settings.whatsappNumber,
                  'Olá! Gostaria de saber mais sobre a qualidade das camisas da DIBES IMPORTADOS.'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-[#8C6B28] hover:text-[#09090B] underline underline-offset-4"
              >
                <MessageCircle className="w-4 h-4" />
                Tirar dúvidas no WhatsApp
              </a>
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              {reviews.slice(0, 5).map((rev) => (
                <article key={rev.id} className="p-5 bg-white border border-[#E5E5E0]">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#09090B]">{rev.authorName}</p>
                      <p className="text-xs text-[#71717A]">
                        {rev.city} · {rev.productName}
                        {rev.verifiedPurchase ? ' · Compra verificada' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0" aria-label={`Nota ${rev.rating} de 5`}>
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${i < rev.rating ? 'fill-[#C5A059] text-[#C5A059]' : 'text-zinc-200'}`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-[#3F3F46] leading-relaxed">{rev.comment}</p>
                </article>
              ))}
            </div>
          )}
        </div>

        {/* FAQ Accordion */}
        <div className="lg:col-span-6">
          <div className="pb-5 border-b border-[#E5E5E0]">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#09090B]">
              Perguntas Frequentes
            </h2>
            <p className="mt-1 text-sm text-[#52525B]">
              Transparência total sobre pagamentos, entregas, tamanhos e trocas.
            </p>
          </div>

          <div className="mt-4 divide-y divide-[#E5E5E0]">
            {settings.faqs.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id} className="py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-semibold text-[#09090B]">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#71717A] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#09090B]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-3 text-sm text-[#52525B] leading-relaxed pr-6">
                      {faq.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
