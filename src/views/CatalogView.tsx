import React, { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import {
  CATEGORY_LABELS,
  JERSEY_SIZES,
  type JerseySize,
  type Product,
  type ProductCategory,
  type StoreSettings,
} from '../types';
import { getEffectivePrice } from '../utils/format';

interface CatalogViewProps {
  products: Product[];
  settings: StoreSettings;
  initialFilter: ProductCategory | 'all' | 'bestsellers' | 'new' | 'offers';
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product, size: JerseySize) => void;
}

const ALL_CATEGORIES = Object.keys(CATEGORY_LABELS) as ProductCategory[];

export const CatalogView: React.FC<CatalogViewProps> = ({
  products,
  settings,
  initialFilter,
  onSelectProduct,
  onQuickAdd,
}) => {
  const [search, setSearch] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<
    ProductCategory | 'all' | 'bestsellers' | 'new' | 'offers'
  >(initialFilter);
  const [selectedClub, setSelectedClub] = useState('all');
  const [selectedSize, setSelectedSize] = useState<JerseySize | 'all'>('all');
  const [maxPrice, setMaxPrice] = useState<number>(500);
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc' | 'newest'>('featured');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  React.useEffect(() => {
    setSelectedFilter(initialFilter);
  }, [initialFilter]);

  const clubs = useMemo(() => {
    return Array.from(new Set(products.map((p) => p.club))).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (selectedFilter === 'bestsellers' && !p.bestseller) return false;
      if (selectedFilter === 'new' && !p.newRelease) return false;
      if (selectedFilter === 'offers' && !p.specialOffer && !(p.promoPrice !== null && p.promoPrice < p.price))
        return false;
      if (
        selectedFilter !== 'all' &&
        selectedFilter !== 'bestsellers' &&
        selectedFilter !== 'new' &&
        selectedFilter !== 'offers' &&
        !p.categories.includes(selectedFilter)
      ) {
        return false;
      }

      if (selectedClub !== 'all' && p.club !== selectedClub) return false;
      if (selectedSize !== 'all' && (p.stockBySize[selectedSize] ?? 0) <= 0) return false;
      if (getEffectivePrice(p) > maxPrice) return false;

      if (q) {
        const hay = `${p.name} ${p.club} ${p.league} ${p.country} ${p.season} ${p.version} ${p.model}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return getEffectivePrice(a) - getEffectivePrice(b);
      if (sortBy === 'price_desc') return getEffectivePrice(b) - getEffectivePrice(a);
      if (sortBy === 'newest') return (b.newRelease ? 1 : 0) - (a.newRelease ? 1 : 0);
      return (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
    });
  }, [products, search, selectedFilter, selectedClub, selectedSize, maxPrice, sortBy]);

  function clearFilters() {
    setSearch('');
    setSelectedFilter('all');
    setSelectedClub('all');
    setSelectedSize('all');
    setMaxPrice(500);
    setSortBy('featured');
  }

  const currentHeading =
    selectedFilter === 'all'
      ? 'Catálogo Completo'
      : selectedFilter === 'bestsellers'
        ? 'Mais Vendidos'
        : selectedFilter === 'new'
          ? 'Lançamentos'
          : selectedFilter === 'offers'
            ? 'Ofertas Especiais'
            : CATEGORY_LABELS[selectedFilter];

  const filterSidebar = (
    <div className="space-y-7">
      {/* Categorias */}
      <div>
        <h3 className="text-xs font-bold tracking-[0.12em] uppercase text-[#09090B] mb-3">
          Categorias
        </h3>
        <div className="flex flex-col items-start gap-1">
          {[
            { id: 'all', label: 'Todas as camisas' },
            { id: 'bestsellers', label: 'Mais Vendidos' },
            { id: 'new', label: 'Lançamentos' },
            { id: 'offers', label: 'Ofertas Especiais' },
            ...ALL_CATEGORIES.map((c) => ({ id: c, label: CATEGORY_LABELS[c] })),
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setSelectedFilter(opt.id as typeof selectedFilter);
                setMobileFiltersOpen(false);
              }}
              className={`w-full text-left py-1.5 px-2.5 text-sm transition-colors cursor-pointer ${
                selectedFilter === opt.id
                  ? 'bg-[#09090B] text-[#DFC487] font-semibold'
                  : 'text-[#52525B] hover:text-[#09090B] hover:bg-[#EFEFEB]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Clube / Seleção */}
      <div>
        <label className="block text-xs font-bold tracking-[0.12em] uppercase text-[#09090B] mb-2">
          Time ou Seleção
        </label>
        <select
          value={selectedClub}
          onChange={(e) => setSelectedClub(e.target.value)}
          className="w-full border border-[#D4D4CE] bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#C5A059]"
        >
          <option value="all">Todos os times e seleções</option>
          {clubs.map((club) => (
            <option key={club} value={club}>
              {club}
            </option>
          ))}
        </select>
      </div>

      {/* Tamanho */}
      <div>
        <h3 className="text-xs font-bold tracking-[0.12em] uppercase text-[#09090B] mb-2.5">
          Tamanho em estoque
        </h3>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedSize('all')}
            className={`px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
              selectedSize === 'all'
                ? 'bg-[#09090B] border-[#09090B] text-[#DFC487]'
                : 'bg-white border-[#D4D4CE] text-[#3F3F46] hover:border-[#09090B]'
            }`}
          >
            Todos
          </button>
          {JERSEY_SIZES.map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => setSelectedSize(sz)}
              className={`w-10 py-1.5 text-xs font-semibold border cursor-pointer ${
                selectedSize === sz
                  ? 'bg-[#09090B] border-[#09090B] text-[#DFC487]'
                  : 'bg-white border-[#D4D4CE] text-[#3F3F46] hover:border-[#09090B]'
              }`}
            >
              {sz}
            </button>
          ))}
        </div>
      </div>

      {/* Preço máximo */}
      <div>
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="font-bold tracking-[0.12em] uppercase text-[#09090B]">Preço máximo</span>
          <span className="font-semibold text-[#8C6B28] tabular-nums">R$ {maxPrice}</span>
        </div>
        <input
          type="range"
          min={150}
          max={500}
          step={10}
          value={maxPrice}
          onChange={(e) => setMaxPrice(Number(e.target.value))}
          className="w-full accent-[#09090B]"
        />
        <div className="flex justify-between text-[11px] text-[#71717A] tabular-nums mt-1">
          <span>R$ 150</span>
          <span>R$ 500</span>
        </div>
      </div>

      <button
        type="button"
        onClick={clearFilters}
        className="w-full py-2 text-xs font-semibold border border-[#D4D4CE] text-[#52525B] hover:border-[#09090B] hover:text-[#09090B] transition-colors cursor-pointer"
      >
        Limpar filtros
      </button>
    </div>
  );

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14">
      {/* Header & Search */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#E5E5E0]">
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#8C6B28]">
            DIBES IMPORTADOS
          </p>
          <h1 className="mt-1 font-display text-4xl sm:text-5xl font-bold text-[#09090B]">
            {currentHeading}
          </h1>
          <p className="mt-1 text-sm text-[#71717A] tabular-nums">
            {filtered.length} {filtered.length === 1 ? 'camisa encontrada' : 'camisas encontradas'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar clube, seleção ou modelo..."
              className="w-full border border-[#D4D4CE] bg-white pl-9 pr-8 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Ordenar por"
            className="border border-[#D4D4CE] bg-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
          >
            <option value="featured">Destaques</option>
            <option value="newest">Lançamentos</option>
            <option value="price_asc">Menor preço</option>
            <option value="price_desc">Maior preço</option>
          </select>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="lg:hidden inline-flex items-center justify-center gap-2 border border-[#09090B] px-4 py-2.5 text-xs font-semibold cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Filtros
          </button>
        </div>
      </div>

      {/* Main Layout */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block lg:col-span-3">{filterSidebar}</aside>

        {/* Mobile Filters */}
        {mobileFiltersOpen && (
          <div className="lg:hidden p-5 bg-white border border-[#E5E5E0]">{filterSidebar}</div>
        )}

        {/* Grid */}
        <div className="lg:col-span-9">
          {filtered.length === 0 ? (
            <div className="py-20 px-6 bg-white border border-[#E5E5E0] text-center">
              {products.length === 0 ? (
                <>
                  <p className="font-display text-3xl font-bold text-[#09090B]">
                    Catálogo em atualização
                  </p>
                  <p className="mt-2 text-sm text-[#71717A]">
                    Nenhuma camisa publicada ainda. Volte em breve.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-display text-3xl font-bold text-[#09090B]">
                    Nenhuma camisa encontrada
                  </p>
                  <p className="mt-2 text-sm text-[#71717A]">
                    Tente ajustar os filtros de time, tamanho ou faixa de preço.
                  </p>
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-6 bg-[#09090B] text-white text-xs font-semibold tracking-wider px-6 py-3 hover:bg-[#C5A059] hover:text-[#09090B] transition-colors cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {filtered.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  settings={settings}
                  onSelect={onSelectProduct}
                  onQuickAdd={onQuickAdd}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
