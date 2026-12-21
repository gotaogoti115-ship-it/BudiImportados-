import React from 'react';
import { MessageCircle } from 'lucide-react';
import { buildWhatsAppUrl } from '../utils/format';

interface FloatingWhatsAppProps {
  whatsappNumber: string;
  storeName: string;
}

export const FloatingWhatsApp: React.FC<FloatingWhatsAppProps> = ({ whatsappNumber, storeName }) => {
  const url = buildWhatsAppUrl(
    whatsappNumber,
    `Olá! Vim pela loja ${storeName} e gostaria de tirar uma dúvida sobre tamanhos ou disponibilidade.`
  );
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Atendimento pelo WhatsApp"
      className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 bg-[#09090B] hover:bg-[#C5A059] text-[#DFC487] hover:text-[#09090B] border border-[#C5A059]/60 px-4 py-3 shadow-[0_10px_30px_rgba(9,9,11,0.35)] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059]"
    >
      <MessageCircle className="w-5 h-5 shrink-0" />
      <span className="hidden sm:inline text-xs font-semibold tracking-wider whitespace-nowrap">
        WhatsApp
      </span>
    </a>
  );
};
