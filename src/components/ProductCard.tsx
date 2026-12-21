import React from 'react';
import { ShoppingBag } from 'lucide-react';
import type { JerseySize, Product, StoreSettings } from '../types';
import { formatBRL, getEffectivePrice, getTotalStock } from '../utils/format';
import { JerseyPreview } from './JerseyPreview';

interface ProductCardProps {
  product: Product;
  settings: StoreSettings;
  onSelect: (product: Product) => void;
  onQuickAdd: (product: Product, size: JerseySize) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  settings,
  onSelect,
  onQuickAdd,
}) => {
  const effectivePrice = getEffectivePrice(product);
  const hasPromo = effectivePrice < product.price;
  const discountPct = hasPromo
    ? Math.round(((product.price - effectivePrice) / product.price) * 100)
    : 0;
  const pixPrice =
    settings.pixDiscountPercent > 0
      ? effectivePrice * (1 - settings.pixDiscountPercent / 100)
      : effectivePrice;
  const totalStock = getTotalStock(product);
  const firstAvailableSize = (['M', 'G', 'P', 'GG', 'XG'] as JerseySize[]).find(
    (s) => (product.stockBySize[s] ?? 0) > 0
  );

  const subtleTag = hasPromo
    ? `-${discountPct}%`
    : product.newRelease
      ? 'Lançamento'
      : product.version === 'Retrô'
        ? 'Edição Retrô'
        : null;

  return (
    <article className="group flex flex-col bg-white border border-[#E5E5E0] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#C5A059]/60 hover:shadow-[0_14px_32px_rgba(9,9,11,0.06)]">
      {/* Product Visual Slot */}
      <button
        type="button"
        onClick={() => onSelect(product)}
        className="relative aspect-[4/4.2] w-full overflow-hidden bg-[#F2F2EE] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059]"
      >
        <JerseyPreview product={product} showPhotoNotice={product.images.length === 0} />

        {subtleTag && (
          <span className="absolute top-3 left-3 bg-[#09090B] text-[#DFC487] text-[11px] font-semibold tracking-wider px-2.5 py-1">
            {subtleTag}
          </span>
        )}

        {totalStock === 0 && (
          <span className="absolute top-3 right-3 bg-white/95 text-[#09090B] text-[11px] font-semibold tracking-wider px-2.5 py-1">
            Esgotado
          </span>
        )}
      </button>

      {/* Clean Unboxed Metadata */}
      <div className="flex flex-col flex-1 p-4 sm:p-5">
        <p className="text-[12px] text-[#71717A] tracking-wide truncate">
          {product.club} <span aria-hidden="true">·</span> {product.season} <span aria-hidden="true">·</span> {product.version}
        </p>

        <button
          type="button"
          onClick={() => onSelect(product)}
          className="mt-1.5 text-left text-[16px] font-semibold text-[#09090B] leading-snug hover:text-[#8C6B28] transition-colors line-clamp-2 cursor-pointer"
        >
          {product.name}
        </button>

        {/* Price Block aligned to card bottom */}
        <div className="mt-auto pt-4">
          <div className="flex items-baseline gap-2.5">
            <span className="text-[18px] font-bold text-[#09090B] tabular-nums">
              {formatBRL(effectivePrice)}
            </span>
            {hasPromo && (
              <span className="text-[13px] text-[#71717A] line-through tabular-nums">
                {formatBRL(product.price)}
              </span>
            )}
          </div>

          <p className="mt-1 text-[12px] text-[#52525B] tabular-nums">
            {settings.pixDiscountPercent > 0 ? (
              <>
                <span className="font-semibold text-[#8C6B28]">{formatBRL(pixPrice)}</span> no PIX
                <span aria-hidden="true"> · </span>
              </>
            ) : null}
            até {settings.maxInstallments}x de {formatBRL(effectivePrice / Math.min(settings.maxInstallments, settings.interestFreeInstallments || 1))}
          </p>

          <button
            type="button"
            disabled={!firstAvailableSize}
            onClick={() => firstAvailableSize && onQuickAdd(product, firstAvailableSize)}
            className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold tracking-wider bg-[#09090B] text-white hover:bg-[#C5A059] hover:text-[#09090B] disabled:bg-zinc-200 disabled:text-zinc-500 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" strokeWidth={2} />
            <span>{firstAvailableSize ? `Adicionar (${firstAvailableSize})` : 'Indisponível'}</span>
          </button>
        </div>
      </div>
    </article>
  );
};
