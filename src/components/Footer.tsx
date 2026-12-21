import React from 'react';
import { Instagram, Mail, MessageCircle } from 'lucide-react';
import type { AppView, ProductCategory, StoreSettings } from '../types';
import { buildWhatsAppUrl } from '../utils/format';

interface FooterProps {
  settings: StoreSettings;
  onNavigate: (view: AppView, category?: ProductCategory | 'all' | 'bestsellers' | 'new' | 'offers') => void;
  onOpenPolicy: (title: string, content: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ settings, onNavigate, onOpenPolicy }) => {
  const year = new Date().getFullYear();
  const whatsappUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    `Olá! Gostaria de falar com o atendimento da ${settings.storeName}.`
  );
  const igClean = settings.instagramHandle.replace(/^@/, '');
  const igUrl = `https://instagram.com/${encodeURIComponent(igClean)}`;

  return (
    <footer className="bg-[#09090B] text-zinc-300 border-t border-white/10">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-12">
          {/* Brand */}
          <div className="space-y-4">
            <h2 className="font-display text-3xl font-bold tracking-[0.06em] text-white">
              {settings.storeName}
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed max-w-xs">
              Especializada em camisas de futebol dos maiores clubes brasileiros, europeus e seleções mundiais. Qualidade, procedência e envio com rastreamento para todo o Brasil.
            </p>
            <div className="flex items-center gap-4 pt-2">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#DFC487] hover:text-white transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </a>
              <a
                href={igUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-white transition-colors"
              >
                <Instagram className="w-4 h-4" />
                {settings.instagramHandle}
              </a>
            </div>
          </div>

          {/* Categorias */}
          <div>
            <h3 className="text-xs font-semibold tracking-[0.14em] text-white uppercase mb-4">
              Categorias
            </h3>
            <ul className="space-y-2.5 text-sm text-zinc-400">
              <li>
                <button type="button" onClick={() => onNavigate('catalog', 'clubes-brasileiros')} className="hover:text-[#DFC487] transition-colors cursor-pointer">
                  Clubes Brasileiros
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('catalog', 'clubes-europeus')} className="hover:text-[#DFC487] transition-colors cursor-pointer">
                  Clubes Europeus
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('catalog', 'selecoes')} className="hover:text-[#DFC487] transition-colors cursor-pointer">
                  Seleções Mundiais
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('catalog', 'retro')} className="hover:text-[#DFC487] transition-colors cursor-pointer">
                  Camisas Retrô
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('catalog', 'versao-jogador')} className="hover:text-[#DFC487] transition-colors cursor-pointer">
                  Versão Jogador
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('catalog', 'femininas')} className="hover:text-[#DFC487] transition-colors cursor-pointer">
                  Feminina e Infantil
                </button>
              </li>
            </ul>
          </div>

          {/* Atendimento & Políticas */}
          <div>
            <h3 className="text-xs font-semibold tracking-[0.14em] text-white uppercase mb-4">
              Atendimento e Políticas
            </h3>
            <ul className="space-y-2.5 text-sm text-zinc-400">
              <li>
                <button type="button" onClick={() => onNavigate('track')} className="hover:text-[#DFC487] transition-colors cursor-pointer">
                  Rastrear Pedido
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicy('Política de Troca e Devolução', settings.exchangePolicy)}
                  className="hover:text-[#DFC487] transition-colors cursor-pointer"
                >
                  Trocas e Devoluções
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicy('Informações sobre Envio', settings.shippingPolicy)}
                  className="hover:text-[#DFC487] transition-colors cursor-pointer"
                >
                  Informações sobre Envio
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicy('Política de Privacidade (LGPD)', settings.privacyPolicy)}
                  className="hover:text-[#DFC487] transition-colors cursor-pointer"
                >
                  Política de Privacidade
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicy('Termos de Uso', settings.termsOfUse)}
                  className="hover:text-[#DFC487] transition-colors cursor-pointer"
                >
                  Termos de Uso
                </button>
              </li>
              <li>
                <a
                  href={`mailto:${settings.supportEmail}`}
                  className="inline-flex items-center gap-1.5 hover:text-[#DFC487] transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {settings.supportEmail}
                </a>
              </li>
            </ul>
          </div>

          {/* Pagamentos e Envio */}
          <div>
            <h3 className="text-xs font-semibold tracking-[0.14em] text-white uppercase mb-4">
              Pagamentos e Entrega
            </h3>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Transações criptografadas via intermediador oficial (Mercado Pago, PagBank ou Pagar.me). Nunca armazenamos dados de cartão.
            </p>
            <div className="mt-4 text-xs text-zinc-300 leading-7">
              {settings.pixDiscountPercent > 0 ? `PIX (${settings.pixDiscountPercent}% desconto)` : 'PIX'} · Visa · Mastercard · Elo · American Express · Débito · Boleto Bancário · Carteiras Digitais
            </div>
            <p className="mt-4 text-xs text-zinc-500">
              {settings.freeShippingEnabled
                ? `Frete grátis acima de R$ ${settings.freeShippingThreshold.toFixed(0)} para todo o Brasil.`
                : 'Envio para todo o Brasil com código de rastreamento.'}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="mt-5 text-xs text-zinc-500 hover:text-[#DFC487] underline underline-offset-4 cursor-pointer"
            >
              Acesso Administrativo
            </button>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <p>© {year} {settings.storeName}. Todos os direitos reservados.</p>
          <p>{settings.customDomain || 'Envio nacional com rastreamento'}</p>
        </div>
      </div>
    </footer>
  );
};
