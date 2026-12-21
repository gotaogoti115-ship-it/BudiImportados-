import React, { useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import {
  createProductApi,
  deleteProductApi,
  updateProductApi,
  uploadProductImageApi,
} from '../../api/client';
import { JerseyPreview } from '../../components/JerseyPreview';
import {
  CATEGORY_LABELS,
  JERSEY_SIZES,
  type JerseyPattern,
  type Product,
  type ProductCategory,
} from '../../types';
import { formatBRL, getEffectivePrice, getTotalStock } from '../../utils/format';

interface AdminProductsTabProps {
  token: string;
  products: Product[];
  onRefresh: () => Promise<void>;
}

const ALL_CATEGORIES = Object.keys(CATEGORY_LABELS) as ProductCategory[];

const EMPTY_FORM: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> = {
  sku: '',
  name: '',
  club: '',
  league: 'Futebol',
  country: 'Brasil',
  season: '2024/25',
  model: 'Titular',
  version: 'Torcedor',
  gender: 'Masculina',
  description: '',
  price: 0,
  promoPrice: null,
  weightKg: 0.28,
  heightCm: 4,
  widthCm: 24,
  lengthCm: 30,
  categories: ['clubes-europeus'],
  images: [],
  visualSpec: {
    primaryColor: '#09090B',
    secondaryColor: '#C5A059',
    accentColor: '#C5A059',
    pattern: 'solid',
    monogram: 'DB',
    collarStyle: 'crew',
  },
  stockBySize: { P: 5, M: 5, G: 5, GG: 5, XG: 2 },
  featured: true,
  bestseller: false,
  newRelease: true,
  specialOffer: false,
  active: true,
};

function generateSku(club: string): string {
  const clean = club
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4) || 'CAM';
  const suffix = Date.now().toString(36).slice(-4).toUpperCase();
  return `DB-${clean}-${suffix}`;
}

function deriveMonogram(club: string): string {
  const clean = club
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 3);
  return clean || 'DB';
}

export const AdminProductsTab: React.FC<AdminProductsTabProps> = ({
  token,
  products,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [form, setForm] = useState<Omit<Product, 'id' | 'createdAt' | 'updatedAt'>>(EMPTY_FORM);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const formRef = useRef<HTMLFormElement | null>(null);

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${p.name} ${p.club} ${p.sku} ${p.league}`.toLowerCase().includes(q);
  });

  function scrollToForm() {
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function startCreate() {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      categories: ['clubes-europeus'],
      stockBySize: { P: 5, M: 5, G: 5, GG: 5, XG: 2 },
      visualSpec: { ...EMPTY_FORM.visualSpec },
      images: [],
    });
    setShowMoreOptions(false);
    setError('');
    setShowForm(true);
    scrollToForm();
  }

  function startEdit(p: Product) {
    setEditingId(p.id);
    setForm({
      sku: p.sku,
      name: p.name,
      club: p.club,
      league: p.league,
      country: p.country,
      season: p.season,
      model: p.model,
      version: p.version,
      gender: p.gender,
      description: p.description,
      price: p.price,
      promoPrice: p.promoPrice,
      weightKg: p.weightKg ?? 0.28,
      heightCm: p.heightCm ?? 4,
      widthCm: p.widthCm ?? 24,
      lengthCm: p.lengthCm ?? 30,
      categories: [...p.categories],
      images: [...p.images],
      visualSpec: { ...p.visualSpec },
      stockBySize: { ...p.stockBySize },
      featured: p.featured,
      bestseller: p.bestseller,
      newRelease: p.newRelease,
      specialOffer: p.specialOffer,
      active: p.active,
    });
    setShowMoreOptions(false);
    setError('');
    setShowForm(true);
    scrollToForm();
  }

  async function readFileAsDataUrl(file: File): Promise<string> {
    if (file.size > 5 * 1024 * 1024) {
      throw new Error(`O arquivo ${file.name} excede o limite de 5MB.`);
    }
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Erro ao ler arquivo.'));
      reader.readAsDataURL(file);
    });
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    setError('');
    try {
      const uploadedUrls: string[] = [];
      for (const file of files.slice(0, 8 - form.images.length)) {
        const dataUrl = await readFileAsDataUrl(file);
        const res = await uploadProductImageApi(token, dataUrl);
        uploadedUrls.push(res.url);
      }
      if (uploadedUrls.length > 0) {
        setForm((prev) => ({ ...prev, images: [...prev.images, ...uploadedUrls].slice(0, 8) }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha no upload.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleReplaceImage(index: number, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await uploadProductImageApi(token, dataUrl);
      setForm((prev) => ({
        ...prev,
        images: prev.images.map((img, i) => (i === index ? res.url : img)),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao substituir imagem.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  function handleSetMainImage(index: number) {
    if (index === 0) return;
    setForm((prev) => {
      const next = [...prev.images];
      const [chosen] = next.splice(index, 1);
      next.unshift(chosen);
      return { ...prev, images: next };
    });
  }

  function handleAddImageUrl() {
    const url = imageUrlInput.trim();
    if (!url) return;
    setForm((prev) => ({ ...prev, images: [...prev.images, url].slice(0, 8) }));
    setImageUrlInput('');
  }

  function toggleCategory(cat: ProductCategory) {
    setForm((prev) => {
      const exists = prev.categories.includes(cat);
      const next = exists ? prev.categories.filter((c) => c !== cat) : [...prev.categories, cat];
      return { ...prev, categories: next.length > 0 ? next : prev.categories };
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const cleanName = form.name.trim();
    const cleanClub = form.club.trim();
    if (cleanName.length < 2) {
      setError('Informe o nome da camisa.');
      return;
    }
    if (!cleanClub) {
      setError('Informe o time ou seleção.');
      return;
    }
    if (!Number.isFinite(form.price) || form.price <= 0) {
      setError('Informe um preço válido maior que zero.');
      return;
    }
    if (form.promoPrice !== null && (form.promoPrice <= 0 || form.promoPrice >= form.price)) {
      setError('O preço promocional deve ser maior que zero e menor que o preço normal.');
      return;
    }

    const payload: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> = {
      ...form,
      name: cleanName,
      club: cleanClub,
      sku: form.sku.trim() || generateSku(cleanClub),
      league: form.league.trim() || 'Futebol',
      country: form.country.trim() || 'Brasil',
      season: form.season.trim() || '2024/25',
      model: form.model.trim() || 'Titular',
      description:
        form.description.trim().length >= 5
          ? form.description.trim()
          : `${cleanName} — ${cleanClub}.`,
      categories: form.categories.length > 0 ? form.categories : ['clubes-europeus'],
      weightKg: Math.max(0.05, Number(form.weightKg) || 0.28),
      heightCm: Math.max(2, Number(form.heightCm) || 4),
      widthCm: Math.max(11, Number(form.widthCm) || 24),
      lengthCm: Math.max(16, Number(form.lengthCm) || 30),
      visualSpec: {
        ...form.visualSpec,
        monogram: form.visualSpec.monogram.trim() || deriveMonogram(cleanClub),
      },
      specialOffer: form.promoPrice !== null && form.promoPrice < form.price ? true : form.specialOffer,
    };

    setSaving(true);
    try {
      if (editingId) {
        await updateProductApi(token, editingId, payload);
      } else {
        await createProductApi(token, payload);
      }
      await onRefresh();
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar produto.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteProductApi(token, id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir produto.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold text-[#09090B]">
            Produtos
          </h2>
          <p className="text-sm text-[#71717A] tabular-nums">
            {products.length === 0
              ? 'Nenhuma camisa cadastrada ainda.'
              : `${products.length} ${products.length === 1 ? 'camisa cadastrada' : 'camisas cadastradas'}`}
          </p>
        </div>
        <button
          type="button"
          onClick={startCreate}
          className="inline-flex items-center justify-center gap-2 bg-[#C5A059] hover:bg-[#B08D46] text-[#09090B] text-xs font-bold tracking-wider px-5 py-3 transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          Adicionar Produto
        </button>
      </div>

      {!showForm && products.length > 0 && (
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome ou time..."
          className="w-full max-w-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
        />
      )}

      {/* Simplified Create / Edit Form */}
      {showForm && (
        <form
          ref={formRef}
          onSubmit={handleSave}
          className="bg-white border-2 border-[#C5A059] p-5 sm:p-7 space-y-6 scroll-mt-20"
        >
          <div className="flex items-center justify-between pb-4 border-b border-[#E5E5E0]">
            <div>
              <h3 className="font-display text-2xl font-bold text-[#09090B]">
                {editingId ? 'Editar Produto' : 'Adicionar Novo Produto'}
              </h3>
              <p className="text-xs text-[#71717A] mt-0.5">
                Preencha apenas o essencial. Os demais campos são opcionais.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Fechar formulário"
              className="p-1.5 text-[#52525B] hover:text-[#09090B] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 1. Fotos */}
          <div className="space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#09090B]">
              Fotos da Camisa ({form.images.length}/8)
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 bg-[#09090B] text-white text-xs font-semibold px-4 py-2.5 cursor-pointer hover:bg-[#C5A059] hover:text-[#09090B] transition-colors">
                <Upload className="w-4 h-4" />
                <span>{uploading ? 'Enviando...' : 'Escolher Foto(s)'}</span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <div className="flex gap-2 flex-1 min-w-[220px]">
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="Ou cole o link da foto (opcional)"
                  className="flex-1 border border-[#D4D4CE] px-3 py-2 text-xs focus:outline-none focus:border-[#C5A059]"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="px-3.5 py-2 border border-[#09090B] text-xs font-semibold cursor-pointer"
                >
                  Adicionar
                </button>
              </div>
            </div>

            {form.images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                {form.images.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className={`border bg-[#FAFAFA] overflow-hidden ${
                      idx === 0 ? 'border-[#C5A059] ring-1 ring-[#C5A059]' : 'border-[#E5E5E0]'
                    }`}
                  >
                    <div className="relative aspect-[4/4.2] bg-[#F2F2EE]">
                      <img src={url} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover" />
                      {idx === 0 && (
                        <span className="absolute top-2 left-2 bg-[#09090B] text-[#DFC487] text-[10px] font-bold px-2 py-0.5">
                          Principal
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            images: prev.images.filter((_, i) => i !== idx),
                          }))
                        }
                        aria-label="Excluir foto"
                        className="absolute top-2 right-2 w-6 h-6 bg-[#09090B]/90 text-white flex items-center justify-center cursor-pointer hover:bg-red-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="p-2 flex flex-col gap-1.5">
                      {idx !== 0 && (
                        <button
                          type="button"
                          onClick={() => handleSetMainImage(idx)}
                          className="w-full py-1 text-[11px] font-semibold bg-[#09090B] text-white hover:bg-[#C5A059] hover:text-[#09090B] cursor-pointer"
                        >
                          Usar como principal
                        </button>
                      )}
                      <label className="w-full py-1 text-center text-[11px] font-semibold border border-[#D4D4CE] bg-white hover:border-[#09090B] cursor-pointer">
                        Trocar foto
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => handleReplaceImage(idx, e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 2. Campos Essenciais */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#E5E5E0]">
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                Nome da camisa *
              </label>
              <input
                type="text"
                required
                placeholder="Ex: Camisa Real Madrid 24/25"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                Time ou seleção *
              </label>
              <input
                type="text"
                required
                placeholder="Ex: Real Madrid, Flamengo, Brasil..."
                value={form.club}
                onChange={(e) => setForm({ ...form, club: e.target.value })}
                className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                Preço (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min={0.01}
                required
                placeholder="299.90"
                value={form.price || ''}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#C5A059]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                Preço promocional (opcional)
              </label>
              <input
                type="number"
                step="0.01"
                min={0.01}
                placeholder="Ex: 249.90"
                value={form.promoPrice ?? ''}
                onChange={(e) =>
                  setForm({ ...form, promoPrice: e.target.value ? Number(e.target.value) : null })
                }
                className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#C5A059]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                Descrição (opcional)
              </label>
              <textarea
                rows={2}
                placeholder="Detalhes sobre tecido, versão, estampa ou envio..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-sm focus:outline-none focus:border-[#C5A059]"
              />
            </div>
          </div>

          {/* 3. Estoque por tamanho */}
          <div className="pt-4 border-t border-[#E5E5E0]">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#09090B] mb-2.5">
              Quantidade em Estoque por Tamanho
            </label>
            <div className="grid grid-cols-5 gap-2.5 sm:gap-3">
              {JERSEY_SIZES.map((sz) => (
                <div key={sz}>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1 text-center">
                    {sz}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.stockBySize[sz]}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        stockBySize: { ...form.stockBySize, [sz]: Math.max(0, Number(e.target.value)) },
                      })
                    }
                    className="w-full border border-[#D4D4CE] px-2 py-2 text-sm text-center tabular-nums focus:outline-none focus:border-[#C5A059]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 4. Categorias */}
          <div className="pt-4 border-t border-[#E5E5E0]">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#09090B] mb-2.5">
              Categoria
            </label>
            <div className="flex flex-wrap gap-2">
              {ALL_CATEGORIES.map((cat) => {
                const selected = form.categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`px-3 py-1.5 text-xs font-semibold border cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#09090B] border-[#09090B] text-[#DFC487]'
                        : 'bg-white border-[#D4D4CE] text-[#52525B] hover:border-[#09090B]'
                    }`}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Visibilidade rápida */}
          <div className="flex flex-wrap gap-5 pt-2 text-sm">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
                className="accent-[#09090B]"
              />
              <span>Mostrar na loja</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.featured}
                onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                className="accent-[#09090B]"
              />
              <span>Destaque na página inicial</span>
            </label>
          </div>

          {/* Opções Extras Recolhíveis */}
          <div className="border-t border-[#E5E5E0] pt-4">
            <button
              type="button"
              onClick={() => setShowMoreOptions((v) => !v)}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#52525B] hover:text-[#09090B] cursor-pointer"
            >
              {showMoreOptions ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              <span>
                {showMoreOptions
                  ? 'Ocultar mais opções'
                  : 'Mais opções (versão, temporada, frete, código e cores)'}
              </span>
            </button>

            {showMoreOptions && (
              <div className="mt-4 p-4 bg-[#FAFAFA] border border-[#E5E5E0] space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#52525B] mb-1">Versão</label>
                    <select
                      value={form.version}
                      onChange={(e) => setForm({ ...form, version: e.target.value as Product['version'] })}
                      className="w-full border border-[#D4D4CE] bg-white px-3 py-2 text-sm"
                    >
                      <option value="Torcedor">Torcedor</option>
                      <option value="Jogador">Jogador</option>
                      <option value="Retrô">Retrô</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#52525B] mb-1">Gênero</label>
                    <select
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value as Product['gender'] })}
                      className="w-full border border-[#D4D4CE] bg-white px-3 py-2 text-sm"
                    >
                      <option value="Masculina">Masculina</option>
                      <option value="Feminina">Feminina</option>
                      <option value="Infantil">Infantil</option>
                      <option value="Unissex">Unissex</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#52525B] mb-1">Temporada</label>
                    <input
                      type="text"
                      value={form.season}
                      onChange={(e) => setForm({ ...form, season: e.target.value })}
                      className="w-full border border-[#D4D4CE] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#52525B] mb-1">Modelo</label>
                    <input
                      type="text"
                      value={form.model}
                      onChange={(e) => setForm({ ...form, model: e.target.value })}
                      className="w-full border border-[#D4D4CE] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#52525B] mb-1">Liga / Competição</label>
                    <input
                      type="text"
                      value={form.league}
                      onChange={(e) => setForm({ ...form, league: e.target.value })}
                      className="w-full border border-[#D4D4CE] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#52525B] mb-1">País</label>
                    <input
                      type="text"
                      value={form.country}
                      onChange={(e) => setForm({ ...form, country: e.target.value })}
                      className="w-full border border-[#D4D4CE] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#52525B] mb-1">Código SKU</label>
                    <input
                      type="text"
                      placeholder="Gerado automaticamente"
                      value={form.sku}
                      onChange={(e) => setForm({ ...form, sku: e.target.value })}
                      className="w-full border border-[#D4D4CE] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[#3F3F46] mb-2">
                    Peso e dimensões para frete (Correios)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#52525B] mb-1">Peso (kg)</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0.05}
                        value={form.weightKg}
                        onChange={(e) => setForm({ ...form, weightKg: Math.max(0.05, Number(e.target.value)) })}
                        className="w-full border border-[#D4D4CE] bg-white px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#52525B] mb-1">Altura (cm)</label>
                      <input
                        type="number"
                        min={2}
                        value={form.heightCm}
                        onChange={(e) => setForm({ ...form, heightCm: Math.max(2, Number(e.target.value)) })}
                        className="w-full border border-[#D4D4CE] bg-white px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#52525B] mb-1">Largura (cm)</label>
                      <input
                        type="number"
                        min={11}
                        value={form.widthCm}
                        onChange={(e) => setForm({ ...form, widthCm: Math.max(11, Number(e.target.value)) })}
                        className="w-full border border-[#D4D4CE] bg-white px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#52525B] mb-1">Comprimento (cm)</label>
                      <input
                        type="number"
                        min={16}
                        value={form.lengthCm}
                        onChange={(e) => setForm({ ...form, lengthCm: Math.max(16, Number(e.target.value)) })}
                        className="w-full border border-[#D4D4CE] bg-white px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-5 text-xs">
                  {[
                    ['bestseller', 'Mais Vendida'],
                    ['newRelease', 'Lançamento'],
                    ['specialOffer', 'Oferta Especial'],
                  ].map(([key, label]) => (
                    <label key={key} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(form[key as keyof typeof form])}
                        onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                        className="accent-[#09090B]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>

                <div>
                  <p className="text-xs font-semibold text-[#3F3F46] mb-2">
                    Cores ilustrativas (caso ainda não tenha foto)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[#52525B] mb-1">Base</label>
                      <input
                        type="color"
                        value={form.visualSpec.primaryColor}
                        onChange={(e) =>
                          setForm({ ...form, visualSpec: { ...form.visualSpec, primaryColor: e.target.value } })
                        }
                        className="w-full h-8 border border-[#D4D4CE]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#52525B] mb-1">Secundária</label>
                      <input
                        type="color"
                        value={form.visualSpec.secondaryColor}
                        onChange={(e) =>
                          setForm({ ...form, visualSpec: { ...form.visualSpec, secondaryColor: e.target.value } })
                        }
                        className="w-full h-8 border border-[#D4D4CE]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#52525B] mb-1">Detalhe</label>
                      <input
                        type="color"
                        value={form.visualSpec.accentColor}
                        onChange={(e) =>
                          setForm({ ...form, visualSpec: { ...form.visualSpec, accentColor: e.target.value } })
                        }
                        className="w-full h-8 border border-[#D4D4CE]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#52525B] mb-1">Padrão</label>
                      <select
                        value={form.visualSpec.pattern}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            visualSpec: { ...form.visualSpec, pattern: e.target.value as JerseyPattern },
                          })
                        }
                        className="w-full h-8 border border-[#D4D4CE] bg-white text-xs px-1.5"
                      >
                        <option value="solid">Lisa</option>
                        <option value="stripes-vertical">Listras verticais</option>
                        <option value="stripes-horizontal">Listras horizontais</option>
                        <option value="half">Bipartida</option>
                        <option value="sash">Faixa diagonal</option>
                        <option value="chevron">Chevron</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#52525B] mb-1">Gola</label>
                      <select
                        value={form.visualSpec.collarStyle}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            visualSpec: { ...form.visualSpec, collarStyle: e.target.value as 'crew' | 'v' | 'polo' },
                          })
                        }
                        className="w-full h-8 border border-[#D4D4CE] bg-white text-xs px-1.5"
                      >
                        <option value="crew">Redonda</option>
                        <option value="v">Em V</option>
                        <option value="polo">Polo</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#52525B] mb-1">Sigla</label>
                      <input
                        type="text"
                        maxLength={5}
                        value={form.visualSpec.monogram}
                        onChange={(e) =>
                          setForm({ ...form, visualSpec: { ...form.visualSpec, monogram: e.target.value } })
                        }
                        className="w-full h-8 border border-[#D4D4CE] bg-white text-xs px-2 uppercase"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E5E5E0]">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-5 py-2.5 border border-[#D4D4CE] text-xs font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-[#C5A059] hover:bg-[#B08D46] text-[#09090B] text-xs font-bold tracking-wider cursor-pointer"
            >
              {saving ? 'Salvando...' : editingId ? 'Salvar Alterações' : 'Publicar Produto'}
            </button>
          </div>
        </form>
      )}

      {/* Empty State or Product Table */}
      {products.length === 0 ? (
        !showForm && (
          <div className="bg-white border border-[#E5E5E0] py-16 px-6 text-center space-y-4">
            <h3 className="font-display text-3xl font-bold text-[#09090B]">
              Sua vitrine está pronta para os seus produtos
            </h3>
            <p className="text-sm text-[#71717A] max-w-md mx-auto">
              As camisas de exemplo foram removidas. Adicione suas próprias camisas com foto, preço e estoque em poucos segundos.
            </p>
            <button
              type="button"
              onClick={startCreate}
              className="inline-flex items-center gap-2 bg-[#C5A059] hover:bg-[#B08D46] text-[#09090B] text-xs font-bold tracking-wider px-6 py-3.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Adicionar Primeira Camisa
            </button>
          </div>
        )
      ) : (
        <div className="bg-white border border-[#E5E5E0] overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[700px]">
            <thead className="bg-[#F4F4F2] border-b border-[#E5E5E0] text-xs text-[#52525B] uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4 font-semibold">Produto</th>
                <th className="py-3 px-4 font-semibold">Foto</th>
                <th className="py-3 px-4 font-semibold">Preço</th>
                <th className="py-3 px-4 font-semibold">Estoque</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E0]">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-[#FAFAFA]">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-12 bg-[#F2F2EE] shrink-0 overflow-hidden">
                        <JerseyPreview product={p} showPhotoNotice={false} />
                      </div>
                      <div>
                        <button
                          type="button"
                          onClick={() => startEdit(p)}
                          className="font-semibold text-[#09090B] hover:text-[#8C6B28] text-left cursor-pointer"
                        >
                          {p.name}
                        </button>
                        <p className="text-xs text-[#71717A]">
                          {p.club} · {p.version}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    {p.images.length > 0 ? (
                      <span className="font-semibold text-emerald-700">
                        {p.images.length} foto(s)
                      </span>
                    ) : (
                      <span className="text-[#8C6B28]">Sem foto</span>
                    )}
                  </td>
                  <td className="py-3 px-4 tabular-nums">
                    <span className="font-bold text-[#09090B]">{formatBRL(getEffectivePrice(p))}</span>
                    {p.promoPrice !== null && p.promoPrice < p.price && (
                      <span className="block text-xs text-[#71717A] line-through">
                        {formatBRL(p.price)}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 tabular-nums text-xs text-[#3F3F46]">
                    <span className="font-bold text-[#09090B]">{getTotalStock(p)}</span> un.
                  </td>
                  <td className="py-3 px-4 text-xs font-medium">
                    {p.active ? 'Ativa' : 'Oculta'}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(p)}
                        aria-label={`Editar ${p.name}`}
                        className="inline-flex items-center gap-1.5 border border-[#09090B] text-[#09090B] hover:bg-[#09090B] hover:text-white text-xs font-semibold px-3 py-1.5 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p.id)}
                        aria-label={`Excluir ${p.name}`}
                        className="p-1.5 text-[#52525B] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
