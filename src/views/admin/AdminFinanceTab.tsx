import React from 'react';
import type { AdminFinancialSummary, GatewayEnvStatus, StoreSettings } from '../../types';
import { formatBRL, getGatewayLabel, getPaymentMethodLabel } from '../../utils/format';

interface AdminFinanceTabProps {
  financial: AdminFinancialSummary;
  settings: StoreSettings;
  gatewayStatus: GatewayEnvStatus;
  onGoProducts: () => void;
  onGoSettings: () => void;
}

export const AdminFinanceTab: React.FC<AdminFinanceTabProps> = ({
  financial,
  settings,
  gatewayStatus,
  onGoProducts,
  onGoSettings,
}) => {
  const maxDayTotal = Math.max(
    1,
    ...financial.byDay.map((d) => d.paid + d.pending)
  );
  const activeReady = gatewayStatus[settings.activeGateway];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold text-[#09090B]">
            Financeiro e Desempenho
          </h2>
          <p className="text-sm text-[#71717A]">
            Dados calculados diretamente dos pedidos registrados no banco de dados da loja.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onGoProducts}
            className="text-xs font-semibold bg-[#C5A059] text-[#09090B] px-4 py-2 hover:bg-[#B08D46] transition-colors cursor-pointer whitespace-nowrap"
          >
            Editar Produtos e Fotos
          </button>
          <button
            type="button"
            onClick={onGoSettings}
            className="text-xs font-semibold border border-[#09090B] px-4 py-2 hover:bg-[#09090B] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            Configurar PIX e Parcelamento
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E5E0] p-5">
          <p className="text-xs font-medium text-[#71717A]">Pagamentos Recebidos</p>
          <p className="mt-2 font-display text-3xl font-bold text-[#09090B] tabular-nums">
            {formatBRL(financial.paidRevenue)}
          </p>
          <p className="mt-1 text-xs text-[#71717A] tabular-nums">
            {financial.paidOrders} pedido(s) pago(s)
          </p>
        </div>

        <div className="bg-white border border-[#E5E5E0] p-5">
          <p className="text-xs font-medium text-[#71717A]">Aguardando Pagamento</p>
          <p className="mt-2 font-display text-3xl font-bold text-[#8C6B28] tabular-nums">
            {formatBRL(financial.pendingRevenue)}
          </p>
          <p className="mt-1 text-xs text-[#71717A] tabular-nums">
            {financial.pendingOrders} pedido(s) pendente(s)
          </p>
        </div>

        <div className="bg-white border border-[#E5E5E0] p-5">
          <p className="text-xs font-medium text-[#71717A]">Ticket Médio</p>
          <p className="mt-2 font-display text-3xl font-bold text-[#09090B] tabular-nums">
            {formatBRL(financial.averageTicket)}
          </p>
          <p className="mt-1 text-xs text-[#71717A] tabular-nums">
            {financial.totalOrders} pedido(s) no total
          </p>
        </div>

        <div className="bg-white border border-[#E5E5E0] p-5">
          <p className="text-xs font-medium text-[#71717A]">Reembolsos / Cancelamentos</p>
          <p className="mt-2 font-display text-3xl font-bold text-[#09090B] tabular-nums">
            {formatBRL(financial.refundedTotal)}
          </p>
          <p className="mt-1 text-xs text-[#71717A] tabular-nums">
            {financial.canceledOrders} cancelado(s)/reembolsado(s)
          </p>
        </div>
      </div>

      {/* Gateway & Commercial Terms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E5E5E0] p-6 space-y-3">
          <h3 className="font-display text-2xl font-bold text-[#09090B]">
            Intermediador de Pagamento
          </h3>
          <p className="text-sm text-[#3F3F46]">
            Gateway ativo: <strong>{getGatewayLabel(settings.activeGateway)}</strong>
          </p>
          <p className="text-xs text-[#52525B]">
            Situação da integração:{' '}
            {activeReady ? (
              <strong className="text-emerald-700">Credenciais configuradas no servidor</strong>
            ) : (
              <strong className="text-[#8C6B28]">Aguardando chave de API nas variáveis de ambiente</strong>
            )}
          </p>
          <div className="pt-3 border-t border-[#E5E5E0] text-xs text-[#52525B] space-y-1 tabular-nums">
            {settings.pixDiscountPercent > 0 && (
              <p>Desconto no PIX: <strong>{settings.pixDiscountPercent}%</strong></p>
            )}
            <p>Parcelamento máximo: <strong>{settings.maxInstallments}x</strong> ({settings.interestFreeInstallments}x sem juros)</p>
            <p>Juros após parcelas sem juros: <strong>{settings.monthlyInterestRate}% a.m.</strong></p>
          </div>
        </div>

        {/* By Method */}
        <div className="bg-white border border-[#E5E5E0] p-6 space-y-4">
          <h3 className="font-display text-2xl font-bold text-[#09090B]">
            Vendas por Forma de Pagamento
          </h3>
          {financial.byMethod.length === 0 ? (
            <p className="text-sm text-[#71717A]">Nenhuma transação registrada ainda.</p>
          ) : (
            <div className="space-y-3">
              {financial.byMethod.map((row) => (
                <div key={row.method} className="flex items-center justify-between text-sm">
                  <span className="text-[#3F3F46]">
                    {getPaymentMethodLabel(row.method)} · <span className="text-[#71717A] tabular-nums">{row.count}</span>
                  </span>
                  <span className="font-bold text-[#09090B] tabular-nums">{formatBRL(row.total)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Daily Sales Bar Chart */}
      <div className="bg-white border border-[#E5E5E0] p-6 space-y-4">
        <h3 className="font-display text-2xl font-bold text-[#09090B]">
          Vendas por Dia
        </h3>
        {financial.byDay.length === 0 ? (
          <p className="text-sm text-[#71717A]">
            O gráfico será preenchido automaticamente conforme os primeiros pedidos forem realizados.
          </p>
        ) : (
          <div className="flex items-end gap-3 h-48 pt-6 border-b border-[#E5E5E0]">
            {financial.byDay.map((d) => {
              const paidPct = Math.round((d.paid / maxDayTotal) * 100);
              const pendingPct = Math.round((d.pending / maxDayTotal) * 100);
              return (
                <div key={d.date} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <div className="w-full max-w-[40px] flex flex-col justify-end h-full">
                    {pendingPct > 0 && (
                      <div
                        className="w-full bg-[#C5A059]/45"
                        style={{ height: `${Math.max(4, pendingPct)}%` }}
                        title={`Pendente: ${formatBRL(d.pending)}`}
                      />
                    )}
                    {paidPct > 0 && (
                      <div
                        className="w-full bg-[#09090B]"
                        style={{ height: `${Math.max(4, paidPct)}%` }}
                        title={`Pago: ${formatBRL(d.paid)}`}
                      />
                    )}
                  </div>
                  <span className="text-[10px] text-[#71717A] tabular-nums pb-1">
                    {d.date.slice(5).replace('-', '/')}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
