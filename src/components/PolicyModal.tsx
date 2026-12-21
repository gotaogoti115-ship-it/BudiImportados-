import React from 'react';
import { X } from 'lucide-react';

interface PolicyModalProps {
  title: string | null;
  content: string;
  onClose: () => void;
}

export const PolicyModal: React.FC<PolicyModalProps> = ({ title, content, onClose }) => {
  if (!title) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/65 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className="relative z-10 w-full max-w-2xl bg-white border border-[#E5E5E0] shadow-2xl p-6 sm:p-8 max-h-[85vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E5E5E0]">
          <h2 className="font-display text-3xl font-bold text-[#09090B]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 text-[#52525B] hover:text-[#09090B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="mt-5 text-sm leading-7 text-[#3F3F46] whitespace-pre-line">{content}</div>
        <div className="mt-8 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 bg-[#09090B] text-white text-xs font-semibold tracking-wider hover:bg-[#C5A059] hover:text-[#09090B] transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
