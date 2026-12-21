import React, { useState } from 'react';
import { PackageCheck, Search, Truck } from 'lucide-react';
import { trackOrderApi } from '../api/client';
import { ORDER_STATUS_LABELS, type OrderStatus } from '../types';
import { formatBRL, formatShortDate, getPaymentMethodLabel } from '../utils/format';

interface TrackOrderViewProps {
  initialOrderNumber?: string;
}

const PROGRESS_STEPS: OrderStatus[] = [
  'aguardando_pagamento',
  'pagamento_confirmado',
  'em_separacao',
  'enviado',
  'entregue',
];

export const TrackOrderView: React.FC<TrackOrderViewProps> = ({ initialOrderNumber = '' }) => {
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber);
  const [identifier, setIdentifier] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Awaited<ReturnType<typeof trackOrderApi>>['order'] | null>(null);

  async function handleTrack(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await trackOrderApi(orderNumber, identifier);
      setResult(res.order);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Pedido não encontrado.');
    } finally {
      setLoading(false);
    }
  }

  const stepIndex = result ? PROGRESS_STEPS.indexOf(result.status) : -1;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <div className="text-center mb-10">
        <p className="text-xs font-semibold tracking-[0.16em] uppercase text-[#8C6B28]">
          DIBES IMPORTADOS
        </p>
        <h1 className="mt-2 font-display text-4xl sm:text-5xl font-bold text-[#09090B]">
          Rastrear Pedido
        </h1>
        <p className="mt-2 text-sm text-[#52525B]">
          Consulte o status do pagamento, separação e código de rastreamento da entrega.
        </p>
      </div>

      <form onSubmit={handleTrack} className="bg-white border border-[#E5E5E0] p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
              Número do pedido
            </label>
            <input
              type="text"
              required
              placeholder="Ex: DB-1001"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
              className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm uppercase focus:outline-none focus:border-[#C5A059]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
              E-mail ou últimos dígitos do CPF
            </label>
            <input
              type="text"
              required
              placeholder="voce@exemplo.com"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="w-full border border-[#D4D4CE] px-3 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
            />
          </div>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 bg-[#09090B] hover:bg-[#C5A059] hover:text-[#09090B] text-white font-semibold text-xs tracking-wider py-3.5 transition-colors cursor-pointer"
        >
          <Search className="w-4 h-4" />
          <span>{loading ? 'Consultando...' : 'Consultar Pedido'}</span>
        </button>
      </form>

      {result && (
        <div className="mt-8 bg-white border border-[#E5E5E0] p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E5E5E0]">
            <div>
              <h2 className="font-display text-3xl font-bold text-[#09090B]">
                Pedido {result.orderNumber}
              </h2>
              <p className="text-xs text-[#71717A] mt-1 tabular-nums">
                Realizado em {formatShortDate(result.createdAt)} · Destino: {result.cityState}
              </p>
            </div>
            <span className="text-xs font-bold tracking-wider px-3 py-1.5 bg-[#09090B] text-[#DFC487]">
              {ORDER_STATUS_LABELS[result.status]}
            </span>
          </div>

          {stepIndex >= 0 && (
            <div className="grid grid-cols-5 gap-2 text-center">
              {PROGRESS_STEPS.map((st, idx) => (
                <div key={st} className="space-y-2">
                  <div
                    className={`h-1.5 w-full ${idx <= stepIndex ? 'bg-[#C5A059]' : 'bg-[#E5E5E0]'}`}
                  />
                  <p
                    className={`text-[10px] leading-tight font-medium ${
                      idx <= stepIndex ? 'text-[#09090B]' : 'text-[#A1A1AA]'
                    }`}
                  >
                    {ORDER_STATUS_LABELS[st]}
                  </p>
                </div>
              ))}
            </div>
          )}

          {result.trackingCode && (
            <div className="p-4 bg-[#F4F4F2] border border-[#E5E5E0] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Truck className="w-5 h-5 text-[#8C6B28]" />
                <div>
                  <p className="text-xs text-[#71717A]">Código de rastreamento</p>
                  <p className="text-sm font-bold font-mono text-[#09090B]">{result.trackingCode}</p>
                </div>
              </div>
              <PackageCheck className="w-5 h-5 text-[#09090B]" />
            </div>
          )}

          <div className="space-y-2 text-sm">
            {result.items.map((item) => (
              <div key={`${item.productId}-${item.size}`} className="flex justify-between text-[#3F3F46]">
                <span>
                  {item.quantity}x {item.name} ({item.size})
                </span>
                <span className="tabular-nums font-medium">
                  {formatBRL(item.unitPrice * item.quantity)}
                </span>
              </div>
            ))}
            <div className="pt-3 border-t border-[#E5E5E0] flex justify-between font-bold text-[#09090B]">
              <span>Total ({getPaymentMethodLabel(result.payment.method)})</span>
              <span className="tabular-nums">{formatBRL(result.total)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
