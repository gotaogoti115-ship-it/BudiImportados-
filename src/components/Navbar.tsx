import React, { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import type { AppView, ProductCategory } from '../types';

interface NavbarProps {
  storeName: string;
  cartCount: number;
  currentView: AppView;
  onNavigate: (view: AppView, category?: ProductCategory | 'all' | 'bestsellers' | 'new' | 'offers') => void;
  onOpenCart: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  storeName,
  cartCount,
  currentView,
  onNavigate,
  onOpenCart,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ label: string; action: () => void; active: boolean }> = [
    {
      label: 'Catálogo',
      action: () => {
        onNavigate('catalog', 'all');
        setMobileMenuOpen(false);
      },
      active: currentView === 'catalog',
    },
    {
      label: 'Clubes',
      action: () => {
        onNavigate('catalog', 'clubes-europeus');
        setMobileMenuOpen(false);
      },
      active: false,
    },
    {
      label: 'Seleções',
      action: () => {
        onNavigate('catalog', 'selecoes');
        setMobileMenuOpen(false);
      },
      active: false,
    },
    {
      label: 'Retrô',
      action: () => {
        onNavigate('catalog', 'retro');
        setMobileMenuOpen(false);
      },
      active: false,
    },
    {
      label: 'Admin',
      action: () => {
        onNavigate('admin');
        setMobileMenuOpen(false);
      },
      active: currentView === 'admin',
    },
  ];

  return (
    <header className="sticky top-0 z-40 w-full bg-[#09090B]/95 backdrop-blur-md border-b border-white/10">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => {
            onNavigate('home');
            setMobileMenuOpen(false);
          }}
          className="font-display text-2xl sm:text-[26px] font-bold tracking-[0.06em] text-white hover:text-[#DFC487] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] rounded-sm"
        >
          {storeName}
        </button>

        {/* Zone 2: 5 concise single-line text links */}
        <nav className="hidden md:flex items-center gap-8" aria-label="Navegação principal">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.action}
              className={`group relative text-sm font-medium tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] rounded-sm ${
                item.active ? 'text-[#DFC487]' : 'text-zinc-300 hover:text-white'
              }`}
            >
              {item.label}
              <span
                className={`absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-[#C5A059] transition-transform duration-200 origin-left ${
                  item.active ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                }`}
              />
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Abrir sacola com ${cartCount} itens`}
            className="inline-flex items-center gap-2.5 bg-[#C5A059] hover:bg-[#B08D46] text-[#09090B] font-semibold text-xs sm:text-sm px-4 py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" strokeWidth={2} />
            <span>Sacola</span>
            <span className="tabular-nums font-bold">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((o) => !o)}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 text-zinc-200 hover:text-white cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#09090B] border-t border-white/10 px-4 py-4 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.action}
              className="block w-full text-left py-3 px-2 text-base font-medium text-zinc-200 hover:text-[#DFC487] border-b border-white/5 cursor-pointer"
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              onNavigate('track');
              setMobileMenuOpen(false);
            }}
            className="block w-full text-left py-3 px-2 text-base font-medium text-zinc-200 hover:text-[#DFC487] cursor-pointer"
          >
            Rastrear Pedido
          </button>
        </div>
      )}
    </header>
  );
};
