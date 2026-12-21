import React, { useState } from 'react';
import { Check, Plus, Star, Trash2, Upload } from 'lucide-react';
import {
  createBannerApi,
  createCouponApi,
  createReviewAdminApi,
  deleteBannerApi,
  deleteCouponApi,
  deleteReviewApi,
  toggleReviewApprovalApi,
  updateCouponApi,
  uploadProductImageApi,
} from '../../api/client';
import type { Coupon, CustomerReview, PromoBanner } from '../../types';
import { formatBRL } from '../../utils/format';

interface AdminMarketingTabProps {
  token: string;
  coupons: Coupon[];
  banners: PromoBanner[];
  reviews: CustomerReview[];
  onRefresh: () => Promise<void>;
}

export const AdminMarketingTab: React.FC<AdminMarketingTabProps> = ({
  token,
  coupons,
  banners,
  reviews,
  onRefresh,
}) => {
  // Coupon form
  const [cCode, setCCode] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cType, setCType] = useState<'percent' | 'fixed'>('percent');
  const [cValue, setCValue] = useState(10);
  const [cMin, setCMin] = useState(199);
  const [cMaxUses, setCMaxUses] = useState(100);
  const [cExpires, setCExpires] = useState('2027-12-31');

  // Banner form
  const [bTitle, setBTitle] = useState('');
  const [bSub, setBSub] = useState('');
  const [bCta, setBCta] = useState('Ver Coleção');
  const [bTarget, setBTarget] = useState('catalog');
  const [bImage, setBImage] = useState('');
  const [bOrder, setBOrder] = useState(banners.length + 1);
  const [uploading, setUploading] = useState(false);

  // Review form
  const [rAuthor, setRAuthor] = useState('');
  const [rCity, setRCity] = useState('');
  const [rProduct, setRProduct] = useState('');
  const [rComment, setRComment] = useState('');
  const [rRating, setRRating] = useState(5);

  const [error, setError] = useState('');

  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await createCouponApi(token, {
        code: cCode.trim().toUpperCase(),
        description: cDesc.trim(),
        type: cType,
        value: cValue,
        minOrderValue: cMin,
        maxUses: cMaxUses,
        expiresAt: cExpires,
        active: true,
      });
      setCCode('');
      setCDesc('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar cupom.');
    }
  }

  async function handleToggleCoupon(c: Coupon) {
    await updateCouponApi(token, c.id, {
      code: c.code,
      description: c.description,
      type: c.type,
      value: c.value,
      minOrderValue: c.minOrderValue,
      maxUses: c.maxUses,
      expiresAt: c.expiresAt,
      active: !c.active,
    });
    await onRefresh();
  }

  async function handleBannerUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
        reader.readAsDataURL(file);
      });
      const res = await uploadProductImageApi(token, dataUrl);
      setBImage(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha no upload.');
    } finally {
      setUploading(false);
    }
  }

  async function handleCreateBanner(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await createBannerApi(token, {
        title: bTitle,
        subtitle: bSub,
        ctaLabel: bCta,
        ctaTarget: bTarget,
        imageUrl: bImage,
        active: true,
        order: bOrder,
      });
      setBTitle('');
      setBSub('');
      setBImage('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar banner.');
    }
  }

  async function handleCreateReview(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await createReviewAdminApi(token, {
        authorName: rAuthor,
        city: rCity,
        productName: rProduct,
        rating: rRating,
        comment: rComment,
        verifiedPurchase: true,
        approved: true,
      });
      setRAuthor('');
      setRCity('');
      setRProduct('');
      setRComment('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar avaliação.');
    }
  }

  return (
    <div className="space-y-10">
      <div>
        <h2 className="font-display text-3xl font-bold text-[#09090B]">
          Marketing, Cupons e Avaliações
        </h2>
        <p className="text-sm text-[#71717A]">
          Gerencie cupons de desconto, banners promocionais e modere depoimentos reais de clientes.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
      )}

      {/* Cupons */}
      <section className="bg-white border border-[#E5E5E0] p-6 space-y-5">
        <h3 className="font-display text-2xl font-bold text-[#09090B]">Cupons de Desconto</h3>
        <form onSubmit={handleCreateCoupon} className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
          <div className="sm:col-span-1">
            <label className="block text-[11px] font-semibold text-[#52525B] mb-1">Código</label>
            <input
              type="text"
              required
              placeholder="VIP15"
              value={cCode}
              onChange={(e) => setCCode(e.target.value.toUpperCase())}
              className="w-full border border-[#D4D4CE] px-3 py-2 text-xs uppercase"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-[#52525B] mb-1">Descrição</label>
            <input
              type="text"
              required
              placeholder="15% off em lançamentos"
              value={cDesc}
              onChange={(e) => setCDesc(e.target.value)}
              className="w-full border border-[#D4D4CE] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#52525B] mb-1">Tipo</label>
            <select
              value={cType}
              onChange={(e) => setCType(e.target.value as 'percent' | 'fixed')}
              className="w-full border border-[#D4D4CE] bg-white px-2 py-2 text-xs"
            >
              <option value="percent">%</option>
              <option value="fixed">R$ fixo</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#52525B] mb-1">Valor</label>
            <input
              type="number"
              step="0.01"
              required
              value={cValue}
              onChange={(e) => setCValue(Number(e.target.value))}
              className="w-full border border-[#D4D4CE] px-3 py-2 text-xs tabular-nums"
            />
          </div>
          <div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 bg-[#09090B] text-white text-xs font-semibold py-2 px-3 hover:bg-[#C5A059] hover:text-[#09090B] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Criar
            </button>
          </div>
        </form>

        <div className="divide-y divide-[#E5E5E0] text-sm">
          {coupons.map((c) => (
            <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold text-[#09090B] tabular-nums">
                  {c.code}{' '}
                  <span className="font-normal text-[#8C6B28]">
                    ({c.type === 'percent' ? `${c.value}%` : formatBRL(c.value)} off)
                  </span>
                </p>
                <p className="text-xs text-[#71717A] tabular-nums">
                  {c.description} · Mín. {formatBRL(c.minOrderValue)} · Usos: {c.usedCount}/{c.maxUses || '∞'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleToggleCoupon(c)}
                  className="text-xs font-semibold underline underline-offset-4 cursor-pointer"
                >
                  {c.active ? 'Ativo (Pausar)' : 'Inativo (Ativar)'}
                </button>
                <button
                  type="button"
                  onClick={() => deleteCouponApi(token, c.id).then(onRefresh)}
                  aria-label="Excluir cupom"
                  className="text-[#71717A] hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Banners Promocionais */}
      <section className="bg-white border border-[#E5E5E0] p-6 space-y-5">
        <h3 className="font-display text-2xl font-bold text-[#09090B]">Banners Promocionais</h3>
        <form onSubmit={handleCreateBanner} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <input
            type="text"
            required
            placeholder="Título do banner"
            value={bTitle}
            onChange={(e) => setBTitle(e.target.value)}
            className="border border-[#D4D4CE] px-3 py-2 text-xs"
          />
          <input
            type="text"
            placeholder="Subtítulo"
            value={bSub}
            onChange={(e) => setBSub(e.target.value)}
            className="border border-[#D4D4CE] px-3 py-2 text-xs"
          />
          <input
            type="text"
            required
            placeholder="Texto do botão"
            value={bCta}
            onChange={(e) => setBCta(e.target.value)}
            className="border border-[#D4D4CE] px-3 py-2 text-xs"
          />
          <select
            value={bTarget}
            onChange={(e) => setBTarget(e.target.value)}
            className="border border-[#D4D4CE] bg-white px-3 py-2 text-xs"
          >
            <option value="catalog">Catálogo Completo</option>
            <option value="clubes-brasileiros">Clubes Brasileiros</option>
            <option value="clubes-europeus">Clubes Europeus</option>
            <option value="selecoes">Seleções</option>
            <option value="retro">Retrô</option>
            <option value="versao-jogador">Versão Jogador</option>
            <option value="versao-torcedor">Versão Torcedor</option>
          </select>
          <div className="flex gap-2">
            <input
              type="text"
              required
              placeholder="URL da imagem"
              value={bImage}
              onChange={(e) => setBImage(e.target.value)}
              className="flex-1 min-w-0 border border-[#D4D4CE] px-3 py-2 text-xs"
            />
            <label className="inline-flex items-center px-3 border border-[#09090B] text-xs font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleBannerUpload} className="hidden" />
            </label>
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              value={bOrder}
              onChange={(e) => setBOrder(Number(e.target.value))}
              className="w-16 border border-[#D4D4CE] px-2 py-2 text-xs tabular-nums"
              title="Ordem de exibição"
            />
            <button
              type="submit"
              disabled={uploading}
              className="flex-1 bg-[#09090B] text-white text-xs font-semibold py-2 hover:bg-[#C5A059] hover:text-[#09090B] cursor-pointer"
            >
              Adicionar Banner
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {banners.map((b) => (
            <div key={b.id} className="border border-[#E5E5E0] bg-[#FAFAFA] overflow-hidden">
              <img src={b.imageUrl} alt={b.title} className="w-full h-28 object-cover" />
              <div className="p-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#09090B] truncate">{b.title}</p>
                  <p className="text-[11px] text-[#71717A]">Ordem {b.order} · {b.ctaTarget}</p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteBannerApi(token, b.id).then(onRefresh)}
                  aria-label="Excluir banner"
                  className="text-[#71717A] hover:text-red-600 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Avaliações Reais */}
      <section className="bg-white border border-[#E5E5E0] p-6 space-y-5">
        <div>
          <h3 className="font-display text-2xl font-bold text-[#09090B]">
            Moderação de Avaliações Reais
          </h3>
          <p className="text-xs text-[#71717A]">
            Adicione apenas avaliações reais autorizadas por clientes ou aprove envios recebidos pela loja.
          </p>
        </div>

        <form onSubmit={handleCreateReview} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            placeholder="Nome real do cliente"
            value={rAuthor}
            onChange={(e) => setRAuthor(e.target.value)}
            className="border border-[#D4D4CE] px-3 py-2 text-xs"
          />
          <input
            type="text"
            required
            placeholder="Cidade / UF"
            value={rCity}
            onChange={(e) => setRCity(e.target.value)}
            className="border border-[#D4D4CE] px-3 py-2 text-xs"
          />
          <input
            type="text"
            required
            placeholder="Camisa comprada"
            value={rProduct}
            onChange={(e) => setRProduct(e.target.value)}
            className="border border-[#D4D4CE] px-3 py-2 text-xs"
          />
          <select
            value={rRating}
            onChange={(e) => setRRating(Number(e.target.value))}
            className="border border-[#D4D4CE] bg-white px-3 py-2 text-xs"
          >
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>{n} estrelas</option>
            ))}
          </select>
          <textarea
            required
            rows={2}
            placeholder="Texto real do depoimento..."
            value={rComment}
            onChange={(e) => setRComment(e.target.value)}
            className="sm:col-span-3 border border-[#D4D4CE] px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="bg-[#09090B] text-white text-xs font-semibold py-2 px-4 hover:bg-[#C5A059] hover:text-[#09090B] cursor-pointer"
          >
            Publicar Avaliação Real
          </button>
        </form>

        {reviews.length === 0 ? (
          <p className="text-sm text-[#71717A]">Nenhuma avaliação cadastrada.</p>
        ) : (
          <div className="divide-y divide-[#E5E5E0]">
            {reviews.map((r) => (
              <div key={r.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#09090B] inline-flex items-center gap-2">
                    {r.authorName}
                    <span className="inline-flex items-center gap-0.5 text-[#C5A059] text-xs">
                      <Star className="w-3 h-3 fill-[#C5A059]" /> {r.rating}
                    </span>
                  </p>
                  <p className="text-xs text-[#71717A]">
                    {r.city} · {r.productName} · {r.approved ? 'Publicada' : 'Pendente'}
                  </p>
                  <p className="text-xs text-[#3F3F46] mt-1">{r.comment}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleReviewApprovalApi(token, r.id, !r.approved).then(onRefresh)}
                    className="inline-flex items-center gap-1 border border-[#D4D4CE] px-2.5 py-1 text-xs font-semibold cursor-pointer hover:border-[#09090B]"
                  >
                    <Check className="w-3 h-3" />
                    {r.approved ? 'Ocultar' : 'Aprovar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteReviewApi(token, r.id).then(onRefresh)}
                    className="p-1 text-[#71717A] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
