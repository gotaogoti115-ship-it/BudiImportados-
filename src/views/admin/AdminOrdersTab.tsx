import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { updateOrderApi } from '../../api/client';
import { ORDER_STATUS_LABELS, type Order, type OrderStatus } from '../../types';
import {
  formatBRL,
  formatCEP,
  formatCPF,
  formatPhone,
  formatShortDate,
  getGatewayLabel,
  getPaymentMethodLabel,
} from '../../utils/format';

interface AdminOrdersTabProps {
  token: string;
  orders: Order[];
  onRefresh: () => Promise<void>;
}

const STATUS_OPTIONS = Object.keys(ORDER_STATUS_LABELS) as OrderStatus[];

export const AdminOrdersTab: React.FC<AdminOrdersTabProps> = ({ token, orders, onRefresh }) => {
  const [filter, setFilter] = useState<'all' | 'paid' | 'pending' | 'canceled'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(orders[0]?.id ?? null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [trackingDraft, setTrackingDraft] = useState<Record<string, string>>({});
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});

  const filtered = orders.filter((o) => {
    const isPaid =
      o.payment.status === 'paid' ||
      ['pagamento_confirmado', 'em_separacao', 'enviado', 'entregue'].includes(o.status);
    const isCanceled = ['cancelado', 'reembolsado'].includes(o.status);
    if (filter === 'paid') return isPaid && !isCanceled;
    if (filter === 'pending') return !isPaid && !isCanceled;
    if (filter === 'canceled') return isCanceled;
    return true;
  });

  async function handleUpdate(
    order: Order,
    patch: { status?: OrderStatus; paymentStatus?: Order['payment']['status']; trackingCode?: string; notes?: string }
  ) {
    setSavingId(order.id);
    try {
      await updateOrderApi(token, order.id, patch);
      await onRefresh();
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold text-[#09090B]">Pedidos</h2>
          <p className="text-sm text-[#71717A] tabular-nums">
            {orders.length} {orders.length === 1 ? 'pedido registrado' : 'pedidos registrados'}
          </p>
        </div>

        <div className="flex flex-wrap gap-1 p-1 bg-[#EFEFEB]">
          {(
            [
              ['all', 'Todos'],
              ['paid', 'Pagos'],
              ['pending', 'Pendentes'],
              ['canceled', 'Cancelados / Reembolsados'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                filter === k ? 'bg-[#09090B] text-[#DFC487]' : 'text-[#52525B] hover:text-[#09090B]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E5E5E0] py-16 px-6 text-center">
          <p className="font-display text-2xl font-bold text-[#09090B]">
            Nenhum pedido encontrado
          </p>
          <p className="mt-1 text-sm text-[#71717A]">
            Quando clientes finalizarem compras na loja, os pedidos aparecerão aqui em tempo real.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => {
            const open = expandedId === order.id;
            const trackingVal = trackingDraft[order.id] ?? order.trackingCode;
            const notesVal = notesDraft[order.id] ?? order.notes;
            return (
              <div key={order.id} className="bg-white border border-[#E5E5E0]">
                <button
                  type="button"
                  onClick={() => setExpandedId(open ? null : order.id)}
                  className="w-full p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 text-left cursor-pointer hover:bg-[#FAFAFA]"
                >
                  <div>
                    <p className="text-sm font-bold text-[#09090B]">
                      {order.orderNumber} · {order.customer.fullName}
                    </p>
                    <p className="text-xs text-[#71717A] tabular-nums mt-0.5">
                      {formatShortDate(order.createdAt)} · {getPaymentMethodLabel(order.payment.method)} (
                      {order.payment.isStaticPix ? 'PIX da Loja' : getGatewayLabel(order.payment.gateway)})
                      {order.payment.status === 'awaiting_manual_verification' && (
                        <span className="ml-2 font-semibold text-[#8C6B28]">
                          · Cliente informou PIX
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="text-xs font-semibold text-[#8C6B28]">
                      {ORDER_STATUS_LABELS[order.status]}
                    </span>
                    <span className="text-base font-bold text-[#09090B] tabular-nums">
                      {formatBRL(order.total)}
                    </span>
                    {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </button>

                {open && (
                  <div className="p-5 border-t border-[#E5E5E0] bg-[#FAFAFA] grid grid-cols-1 lg:grid-cols-12 gap-6 text-sm">
                    {/* Customer & Items */}
                    <div className="lg:col-span-7 space-y-4">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-[#09090B] mb-2">
                          Cliente e Entrega
                        </h4>
                        <p className="text-[#3F3F46] leading-relaxed tabular-nums">
                          {order.customer.fullName} · CPF {formatCPF(order.customer.cpf)}
                          <br />
                          {order.customer.email} · {formatPhone(order.customer.phone)}
                          <br />
                          {order.customer.street}, {order.customer.number}{' '}
                          {order.customer.complement ? `(${order.customer.complement})` : ''} — {order.customer.neighborhood}
                          <br />
                          {order.customer.city} / {order.customer.state} · CEP {formatCEP(order.customer.cep)}
                        </p>
                      </div>

                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-[#09090B] mb-2">
                          Itens do Pedido
                        </h4>
                        <div className="space-y-1.5">
                          {order.items.map((item) => (
                            <div key={`${item.productId}-${item.size}`} className="flex justify-between">
                              <span>
                                {item.quantity}x {item.name} ({item.size})
                              </span>
                              <span className="tabular-nums font-medium">
                                {formatBRL(item.unitPrice * item.quantity)}
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="mt-2 pt-2 border-t border-[#E5E5E0] flex justify-between text-xs text-[#52525B]">
                          <span>Frete: {order.shippingOption.name}</span>
                          <span className="tabular-nums">
                            {order.shippingOption.toBeArranged
                              ? 'A combinar'
                              : order.shippingOption.free
                                ? 'Grátis'
                                : formatBRL(order.shippingOption.price)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="lg:col-span-5 space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                          Status do pedido
                        </label>
                        <select
                          value={order.status}
                          disabled={savingId === order.id}
                          onChange={(e) => handleUpdate(order, { status: e.target.value as OrderStatus })}
                          className="w-full border border-[#D4D4CE] bg-white px-3 py-2 text-sm"
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {ORDER_STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      </div>

                      {order.payment.customerReportedPaidAt && (
                        <div className="p-3 bg-[#C5A059]/12 border border-[#C5A059] text-xs text-[#09090B]">
                          <strong>PIX informado pelo cliente</strong> em{' '}
                          {formatShortDate(order.payment.customerReportedPaidAt)}.
                          {order.payment.customerPaymentNote && (
                            <span className="block mt-1 text-[#3F3F46]">
                              Comprovante/obs: {order.payment.customerPaymentNote}
                            </span>
                          )}
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                          Status do pagamento
                        </label>
                        <select
                          value={order.payment.status}
                          disabled={savingId === order.id}
                          onChange={(e) =>
                            handleUpdate(order, {
                              paymentStatus: e.target.value as Order['payment']['status'],
                            })
                          }
                          className="w-full border border-[#D4D4CE] bg-white px-3 py-2 text-sm"
                        >
                          <option value="pending">Pendente</option>
                          <option value="awaiting_manual_verification">Conferir PIX informado</option>
                          <option value="awaiting_gateway_config">Aguardando Gateway</option>
                          <option value="paid">Pago</option>
                          <option value="failed">Falhou</option>
                          <option value="refunded">Reembolsado</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                          Código de rastreamento
                        </label>
                        <input
                          type="text"
                          value={trackingVal}
                          onChange={(e) =>
                            setTrackingDraft((prev) => ({ ...prev, [order.id]: e.target.value }))
                          }
                          placeholder="Ex: BR123456789XX"
                          className="w-full border border-[#D4D4CE] bg-white px-3 py-2 text-sm font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                          Observações internas
                        </label>
                        <textarea
                          rows={2}
                          value={notesVal}
                          onChange={(e) =>
                            setNotesDraft((prev) => ({ ...prev, [order.id]: e.target.value }))
                          }
                          className="w-full border border-[#D4D4CE] bg-white px-3 py-2 text-xs"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={savingId === order.id}
                        onClick={() =>
                          handleUpdate(order, {
                            trackingCode: trackingVal,
                            notes: notesVal,
                          })
                        }
                        className="w-full py-2.5 bg-[#09090B] hover:bg-[#C5A059] hover:text-[#09090B] text-white text-xs font-semibold tracking-wider transition-colors cursor-pointer"
                      >
                        {savingId === order.id ? 'Salvando...' : 'Salvar Rastreio e Notas'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
