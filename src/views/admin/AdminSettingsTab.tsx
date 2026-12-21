import React, { useState } from 'react';
import { KeyRound, Save } from 'lucide-react';
import { updateAdminCredentialsApi, updateSettingsApi } from '../../api/client';
import type { GatewayEnvStatus, PaymentGateway, PixKeyType, StoreSettings } from '../../types';
import { formatCEP } from '../../utils/format';

interface AdminSettingsTabProps {
  token: string;
  settings: StoreSettings;
  gatewayStatus: GatewayEnvStatus;
  adminUsername: string;
  authMode: 'loading' | 'needs_bootstrap' | 'env' | 'local_hash';
  onRefresh: () => Promise<void>;
}

export const AdminSettingsTab: React.FC<AdminSettingsTabProps> = ({
  token,
  settings,
  gatewayStatus,
  adminUsername,
  authMode,
  onRefresh,
}) => {
  const [form, setForm] = useState<StoreSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Admin account security state
  const [curPassword, setCurPassword] = useState('');
  const [newUsername, setNewUsername] = useState(adminUsername);
  const [newPassword, setNewPassword] = useState('');
  const [newRecovery, setNewRecovery] = useState('');
  const [credSaving, setCredSaving] = useState(false);
  const [credMessage, setCredMessage] = useState('');
  const [credError, setCredError] = useState('');

  React.useEffect(() => {
    setForm(settings);
  }, [settings]);

  React.useEffect(() => {
    setNewUsername(adminUsername);
  }, [adminUsername]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      await updateSettingsApi(token, form);
      await onRefresh();
      setMessage('Configurações salvas com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveCredentials() {
    setCredMessage('');
    setCredError('');
    if (!curPassword) {
      setCredError('Informe sua senha atual para salvar alterações de acesso.');
      return;
    }
    if (newPassword && newPassword.length < 8) {
      setCredError('A nova senha deve ter pelo menos 8 caracteres.');
      return;
    }
    if (newRecovery && newRecovery.length < 6) {
      setCredError('O novo código de recuperação deve ter pelo menos 6 caracteres.');
      return;
    }
    setCredSaving(true);
    try {
      const res = await updateAdminCredentialsApi(token, {
        currentPassword: curPassword,
        newUsername: newUsername.trim(),
        newPassword: newPassword || undefined,
        newRecoveryCode: newRecovery || undefined,
      });
      setCredMessage(res.message);
      setCurPassword('');
      setNewPassword('');
      setNewRecovery('');
      await onRefresh();
    } catch (err) {
      setCredError(err instanceof Error ? err.message : 'Erro ao atualizar credenciais.');
    } finally {
      setCredSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <form onSubmit={handleSave} className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-bold text-[#09090B]">
              Configurações da Loja
            </h2>
            <p className="text-sm text-[#71717A]">
              Chave PIX, intermediador de pagamento, Correios / Melhor Envio, WhatsApp e políticas legais.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 bg-[#C5A059] hover:bg-[#B08D46] text-[#09090B] text-xs font-bold tracking-wider px-6 py-3 cursor-pointer shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Salvando...' : 'Salvar Configurações'}</span>
          </button>
        </div>

        {message && (
          <div className="p-3.5 bg-[#F4F4F2] border border-[#C5A059] text-sm text-[#09090B]">{message}</div>
        )}
        {error && (
          <div className="p-3.5 bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
        )}

        {/* Chave PIX da Loja */}
        <section className="bg-white border border-[#E5E5E0] p-6 space-y-4">
          <div>
            <h3 className="font-display text-2xl font-bold text-[#09090B]">
              Chave PIX da Loja (Recebimento Direto)
            </h3>
            <p className="text-xs text-[#71717A] mt-0.5">
              Utilizada para gerar QR Code e código PIX Copia e Cola oficial (BR Code) quando nenhum gateway automático estiver conectado. Confirme o cadastro da chave no seu banco.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Chave PIX</label>
              <input
                type="text"
                value={form.pixKey}
                onChange={(e) => setForm({ ...form, pixKey: e.target.value })}
                placeholder="Ex: 18 997148857"
                className="w-full border border-[#D4D4CE] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Tipo de chave</label>
              <select
                value={form.pixKeyType}
                onChange={(e) => setForm({ ...form, pixKeyType: e.target.value as PixKeyType })}
                className="w-full border border-[#D4D4CE] bg-white px-3 py-2 text-sm"
              >
                <option value="phone">Telefone celular</option>
                <option value="cpf">CPF</option>
                <option value="cnpj">CNPJ</option>
                <option value="email">E-mail</option>
                <option value="random">Chave aleatória</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Nome do recebedor</label>
              <input
                type="text"
                maxLength={25}
                value={form.pixReceiverName}
                onChange={(e) => setForm({ ...form, pixReceiverName: e.target.value })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Cidade (sem acentos)</label>
              <input
                type="text"
                maxLength={15}
                value={form.pixCity}
                onChange={(e) => setForm({ ...form, pixCity: e.target.value })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-sm"
              />
            </div>
          </div>
        </section>

        {/* Pagamentos / Gateways */}
        <section className="bg-white border border-[#E5E5E0] p-6 space-y-5">
          <h3 className="font-display text-2xl font-bold text-[#09090B]">
            Gateway de Pagamento e Parcelamento
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(
              [
                ['mercadopago', 'Mercado Pago', 'MERCADO_PAGO_ACCESS_TOKEN'],
                ['pagbank', 'PagBank', 'PAGBANK_TOKEN'],
                ['pagarme', 'Pagar.me', 'PAGARME_SECRET_KEY'],
              ] as Array<[PaymentGateway, string, string]>
            ).map(([id, name, envKey]) => {
              const active = form.activeGateway === id;
              const configured = gatewayStatus[id];
              return (
                <label
                  key={id}
                  className={`p-4 border cursor-pointer transition-colors ${
                    active ? 'border-[#C5A059] bg-[#C5A059]/8' : 'border-[#E5E5E0]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="gateway"
                      checked={active}
                      onChange={() => setForm({ ...form, activeGateway: id })}
                      className="accent-[#09090B]"
                    />
                    <span className="font-bold text-sm text-[#09090B]">{name}</span>
                  </div>
                  <p className="mt-2 text-[11px] text-[#52525B]">
                    {configured ? (
                      <span className="text-emerald-700 font-semibold">Conectado via servidor</span>
                    ) : (
                      <span>Defina <code className="font-mono">{envKey}</code> no ambiente</span>
                    )}
                  </p>
                </label>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Máx. parcelas</label>
              <input
                type="number"
                min={1}
                max={12}
                value={form.maxInstallments}
                onChange={(e) => setForm({ ...form, maxInstallments: Number(e.target.value) })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Sem juros até</label>
              <input
                type="number"
                min={1}
                max={12}
                value={form.interestFreeInstallments}
                onChange={(e) => setForm({ ...form, interestFreeInstallments: Number(e.target.value) })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Juros a.m. (%)</label>
              <input
                type="number"
                min={0}
                max={15}
                step="0.01"
                value={form.monthlyInterestRate}
                onChange={(e) => setForm({ ...form, monthlyInterestRate: Number(e.target.value) })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-2 text-sm">
            {[
              ['enablePix', 'PIX'],
              ['enableCreditCard', 'Cartão de Crédito'],
              ['enableDebitCard', 'Cartão de Débito'],
              ['enableBoleto', 'Boleto Bancário'],
              ['enableDigitalWallet', 'Carteiras Digitais'],
            ].map(([k, label]) => (
              <label key={k} className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form[k as keyof StoreSettings])}
                  onChange={(e) => setForm({ ...form, [k]: e.target.checked })}
                  className="accent-[#09090B]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </section>

        {/* Contato, Domínio e Correios */}
        <section className="bg-white border border-[#E5E5E0] p-6 space-y-4">
          <h3 className="font-display text-2xl font-bold text-[#09090B]">
            Identidade, WhatsApp, Domínio e Correios
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Nome da Loja</label>
              <input
                type="text"
                value={form.storeName}
                onChange={(e) => setForm({ ...form, storeName: e.target.value })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">WhatsApp Oficial (com DDI 55)</label>
              <input
                type="text"
                value={form.whatsappNumber}
                onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                placeholder="5518997148857"
                className="w-full border border-[#D4D4CE] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Instagram</label>
              <input
                type="text"
                value={form.instagramHandle}
                onChange={(e) => setForm({ ...form, instagramHandle: e.target.value })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">E-mail de suporte</label>
              <input
                type="email"
                value={form.supportEmail}
                onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Domínio próprio</label>
              <input
                type="text"
                value={form.customDomain}
                onChange={(e) => setForm({ ...form, customDomain: e.target.value })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">CEP de origem da loja</label>
              <input
                type="text"
                value={formatCEP(form.originCep)}
                onChange={(e) => setForm({ ...form, originCep: e.target.value.replace(/\D/g, '') })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                Valor mínimo para frete grátis (R$)
              </label>
              <input
                type="number"
                min={0}
                step="1"
                value={form.freeShippingThreshold}
                onChange={(e) => setForm({ ...form, freeShippingThreshold: Number(e.target.value) })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.freeShippingEnabled}
                  onChange={(e) => setForm({ ...form, freeShippingEnabled: e.target.checked })}
                  className="accent-[#09090B]"
                />
                <span>Ativar frete grátis acima do mínimo</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E5E5E0] text-xs">
            <div className="p-3.5 bg-[#FAFAFA] border border-[#E5E5E0]">
              <p className="font-semibold text-[#09090B]">API Direta dos Correios (PAC / SEDEX)</p>
              <p className="mt-1 text-[#52525B]">
                {gatewayStatus.correiosApi ? (
                  <span className="text-emerald-700 font-semibold">Conectada via CORREIOS_TOKEN</span>
                ) : (
                  <>Configure <code className="font-mono">CORREIOS_TOKEN</code> no ambiente do servidor.</>
                )}
              </p>
            </div>
            <div className="p-3.5 bg-[#FAFAFA] border border-[#E5E5E0]">
              <p className="font-semibold text-[#09090B]">Intermediador Melhor Envio</p>
              <p className="mt-1 text-[#52525B]">
                {gatewayStatus.melhorEnvio ? (
                  <span className="text-emerald-700 font-semibold">Conectado via MELHOR_ENVIO_TOKEN</span>
                ) : (
                  <>Configure <code className="font-mono">MELHOR_ENVIO_TOKEN</code> no ambiente do servidor.</>
                )}
              </p>
            </div>
          </div>
        </section>

        {/* Políticas */}
        <section className="bg-white border border-[#E5E5E0] p-6 space-y-4">
          <h3 className="font-display text-2xl font-bold text-[#09090B]">Políticas da Loja</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Trocas e Devoluções</label>
              <textarea
                rows={4}
                value={form.exchangePolicy}
                onChange={(e) => setForm({ ...form, exchangePolicy: e.target.value })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Envio e Prazos</label>
              <textarea
                rows={4}
                value={form.shippingPolicy}
                onChange={(e) => setForm({ ...form, shippingPolicy: e.target.value })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Privacidade (LGPD)</label>
              <textarea
                rows={4}
                value={form.privacyPolicy}
                onChange={(e) => setForm({ ...form, privacyPolicy: e.target.value })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Termos de Uso</label>
              <textarea
                rows={4}
                value={form.termsOfUse}
                onChange={(e) => setForm({ ...form, termsOfUse: e.target.value })}
                className="w-full border border-[#D4D4CE] px-3 py-2 text-xs"
              />
            </div>
          </div>
        </section>
      </form>

      {/* Segurança da Conta Administrativa */}
      <section className="bg-white border border-[#E5E5E0] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-[#8C6B28]" />
          <h3 className="font-display text-2xl font-bold text-[#09090B]">
            Segurança da Conta Administrativa
          </h3>
        </div>
        {authMode === 'env' ? (
          <p className="text-sm text-[#52525B]">
            Suas credenciais estão gerenciadas pelas variáveis de ambiente <code className="font-mono">ADMIN_USERNAME</code> e <code className="font-mono">ADMIN_PASSCODE</code> no servidor. Para alterá-las, atualize os Secrets do ambiente.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Senha atual *</label>
                <input
                  type="password"
                  value={curPassword}
                  onChange={(e) => setCurPassword(e.target.value)}
                  className="w-full border border-[#D4D4CE] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">Usuário</label>
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  className="w-full border border-[#D4D4CE] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                  Nova senha (opcional, mín. 8)
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full border border-[#D4D4CE] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                  Novo código recuperação (opcional)
                </label>
                <input
                  type="password"
                  value={newRecovery}
                  onChange={(e) => setNewRecovery(e.target.value)}
                  className="w-full border border-[#D4D4CE] px-3 py-2 text-sm"
                />
              </div>
            </div>
            {credMessage && <p className="text-xs text-emerald-700 font-semibold">{credMessage}</p>}
            {credError && <p className="text-xs text-red-600">{credError}</p>}
            <button
              type="button"
              disabled={credSaving}
              onClick={handleSaveCredentials}
              className="px-6 py-2.5 bg-[#09090B] hover:bg-[#C5A059] hover:text-[#09090B] text-white text-xs font-semibold tracking-wider cursor-pointer"
            >
              {credSaving ? 'Atualizando...' : 'Atualizar Usuário e Senha'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
