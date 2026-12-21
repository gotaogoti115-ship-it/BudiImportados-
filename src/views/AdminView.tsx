import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  KeyRound,
  Lock,
  LogOut,
  Megaphone,
  Package,
  Settings,
  ShoppingBag,
} from 'lucide-react';
import {
  bootstrapAdminApi,
  fetchAdminAuthStatus,
  fetchAdminOverview,
  loginAdminApi,
  recoverAdminApi,
  type AdminOverviewData,
} from '../api/client';
import { AdminFinanceTab } from './admin/AdminFinanceTab';
import { AdminMarketingTab } from './admin/AdminMarketingTab';
import { AdminOrdersTab } from './admin/AdminOrdersTab';
import { AdminProductsTab } from './admin/AdminProductsTab';
import { AdminSettingsTab } from './admin/AdminSettingsTab';

interface AdminViewProps {
  onStorefrontUpdated: () => Promise<void>;
}

type AdminTab = 'finance' | 'products' | 'orders' | 'marketing' | 'settings';

export const AdminView: React.FC<AdminViewProps> = ({ onStorefrontUpdated }) => {
  // Token kept strictly in React memory (never persisted to localStorage or sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'loading' | 'needs_bootstrap' | 'env' | 'local_hash'>('loading');
  const [hasRecovery, setHasRecovery] = useState(false);
  const [showRecoverForm, setShowRecoverForm] = useState(false);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<AdminTab>('finance');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  useEffect(() => {
    fetchAdminAuthStatus()
      .then((res) => {
        setAuthMode(res.mode);
        setHasRecovery(Boolean(res.hasRecovery));
      })
      .catch(() => setAuthMode('needs_bootstrap'));
  }, []);

  async function loadOverview(activeToken: string, autoSelectProducts = false) {
    setLoadingData(true);
    try {
      const overview = await fetchAdminOverview(activeToken);
      setData(overview);
      setHasRecovery(overview.hasRecovery);
      if (autoSelectProducts && overview.products.length === 0) {
        setTab('products');
      }
    } catch {
      setToken(null);
      setData(null);
    } finally {
      setLoadingData(false);
    }
  }

  async function handleRefresh() {
    if (!token) return;
    await Promise.all([loadOverview(token), onStorefrontUpdated()]);
  }

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');

    if (showRecoverForm) {
      if (password.length < 8) {
        setAuthError('A nova senha deve ter pelo menos 8 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('As novas senhas não coincidem.');
        return;
      }
      setAuthBusy(true);
      try {
        const res = await recoverAdminApi({
          recoveryCode: recoveryCode.trim(),
          newUsername: username.trim() || undefined,
          newPassword: password,
        });
        setToken(res.token);
        setShowRecoverForm(false);
        setPassword('');
        setConfirmPassword('');
        setRecoveryCode('');
        await loadOverview(res.token, true);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Código de recuperação inválido.');
      } finally {
        setAuthBusy(false);
      }
      return;
    }

    if (authMode === 'needs_bootstrap') {
      if (username.trim().length < 3) {
        setAuthError('Informe um usuário com pelo menos 3 caracteres.');
        return;
      }
      if (password.length < 8) {
        setAuthError('A senha inicial deve ter pelo menos 8 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('As senhas digitadas não coincidem.');
        return;
      }
      if (recoveryCode.trim() && recoveryCode.trim().length < 6) {
        setAuthError('O código de recuperação deve ter pelo menos 6 caracteres.');
        return;
      }
      setAuthBusy(true);
      try {
        const res = await bootstrapAdminApi({
          username: username.trim(),
          password,
          recoveryCode: recoveryCode.trim() || undefined,
        });
        setToken(res.token);
        setAuthMode('local_hash');
        setPassword('');
        setConfirmPassword('');
        setRecoveryCode('');
        await loadOverview(res.token, true);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Erro ao configurar acesso.');
      } finally {
        setAuthBusy(false);
      }
      return;
    }

    setAuthBusy(true);
    try {
      const res = await loginAdminApi({ username: username.trim(), password });
      setToken(res.token);
      setPassword('');
      await loadOverview(res.token, true);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Usuário ou senha incorretos.');
    } finally {
      setAuthBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 sm:py-24">
        <div className="bg-white border border-[#E5E5E0] p-8 space-y-6">
          <div className="text-center">
            <div className="w-12 h-12 mx-auto bg-[#09090B] text-[#DFC487] flex items-center justify-center">
              {showRecoverForm ? <KeyRound className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <h1 className="mt-4 font-display text-3xl font-bold text-[#09090B]">
              {showRecoverForm ? 'Recuperar Acesso' : 'Painel Administrativo'}
            </h1>
            <p className="mt-1 text-xs text-[#71717A] leading-relaxed">
              {showRecoverForm
                ? 'Informe o código de recuperação cadastrado para redefinir sua senha de administrador.'
                : authMode === 'needs_bootstrap'
                  ? 'Primeiro acesso: defina o usuário, a senha exclusiva (mín. 8 caracteres) e um código de recuperação do proprietário. As credenciais são armazenadas com hash seguro no servidor.'
                  : 'Acesso restrito ao proprietário para gerenciar produtos, imagens, pedidos, pagamentos, PIX e Correios.'}
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {showRecoverForm && (
              <div>
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                  Código de recuperação
                </label>
                <input
                  type="password"
                  required
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  className="w-full border border-[#D4D4CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                {showRecoverForm ? 'Novo usuário (opcional)' : 'Usuário'}
              </label>
              <input
                type="text"
                autoComplete="username"
                required={!showRecoverForm}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ex: seu usuário administrativo"
                className="w-full border border-[#D4D4CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                {showRecoverForm
                  ? 'Nova senha (mín. 8 caracteres)'
                  : authMode === 'needs_bootstrap'
                    ? 'Criar senha administrativa (mín. 8 caracteres)'
                    : 'Senha'}
              </label>
              <input
                type="password"
                autoComplete={authMode === 'needs_bootstrap' || showRecoverForm ? 'new-password' : 'current-password'}
                required
                minLength={authMode === 'needs_bootstrap' || showRecoverForm ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-[#D4D4CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
              />
            </div>

            {(authMode === 'needs_bootstrap' || showRecoverForm) && (
              <div>
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                  Confirmar senha
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full border border-[#D4D4CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
                />
              </div>
            )}

            {authMode === 'needs_bootstrap' && !showRecoverForm && (
              <div>
                <label className="block text-xs font-semibold text-[#3F3F46] mb-1">
                  Código de recuperação (recomendado, mín. 6 caracteres)
                </label>
                <input
                  type="password"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  placeholder="Guarde em local seguro"
                  className="w-full border border-[#D4D4CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#C5A059]"
                />
              </div>
            )}

            {authError && <p className="text-xs text-red-600">{authError}</p>}

            <button
              type="submit"
              disabled={authBusy || authMode === 'loading'}
              className="w-full py-3.5 bg-[#09090B] hover:bg-[#C5A059] hover:text-[#09090B] text-white text-xs font-bold tracking-[0.12em] transition-colors cursor-pointer"
            >
              {authBusy
                ? 'Verificando...'
                : showRecoverForm
                  ? 'REDEFINIR SENHA'
                  : authMode === 'needs_bootstrap'
                    ? 'ATIVAR ACESSO ADMINISTRATIVO'
                    : 'ENTRAR NO PAINEL'}
            </button>

            {authMode !== 'needs_bootstrap' && authMode !== 'loading' && (
              <div className="text-center pt-1">
                {showRecoverForm ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowRecoverForm(false);
                      setAuthError('');
                    }}
                    className="text-xs text-[#52525B] hover:text-[#09090B] underline underline-offset-4 cursor-pointer"
                  >
                    Voltar para login
                  </button>
                ) : hasRecovery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowRecoverForm(true);
                      setAuthError('');
                      setPassword('');
                    }}
                    className="text-xs text-[#52525B] hover:text-[#09090B] underline underline-offset-4 cursor-pointer"
                  >
                    Esqueci minha senha
                  </button>
                ) : null}
              </div>
            )}
          </form>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'finance', label: 'Financeiro', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'products', label: 'Produtos', icon: <Package className="w-4 h-4" /> },
    { id: 'orders', label: 'Pedidos', icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'marketing', label: 'Marketing', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'settings', label: 'Configurações', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#FAFAFA] flex flex-col lg:flex-row">
      {/* Dark Obsidian Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 bg-[#09090B] text-white border-b lg:border-b-0 lg:border-r border-white/10 p-4 lg:p-6 flex lg:flex-col justify-between gap-4">
        <div className="space-y-4 w-full">
          <div className="hidden lg:block pb-4 border-b border-white/10">
            <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#DFC487]">
              {data?.adminUsername ? `Conta: ${data.adminUsername}` : 'Gestão da Loja'}
            </p>
            <p className="font-display text-2xl font-bold text-white mt-0.5">
              DIBES ADMIN
            </p>
          </div>
          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'bg-[#C5A059] text-[#09090B]'
                    : 'text-zinc-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <button
          type="button"
          onClick={() => {
            setToken(null);
            setData(null);
          }}
          className="inline-flex items-center gap-2 text-xs text-zinc-400 hover:text-white lg:pt-4 lg:border-t lg:border-white/10 cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-4 h-4" />
          <span>Sair da conta</span>
        </button>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 p-5 sm:p-8 lg:p-10 max-w-[1200px]">
        {loadingData && !data ? (
          <div className="py-20 text-center text-sm text-[#71717A]">
            Carregando dados da loja...
          </div>
        ) : data ? (
          <>
            {tab === 'finance' && (
              <AdminFinanceTab
                financial={data.financial}
                settings={data.settings}
                gatewayStatus={data.gatewayStatus}
                onGoProducts={() => setTab('products')}
                onGoSettings={() => setTab('settings')}
              />
            )}
            {tab === 'products' && (
              <AdminProductsTab
                token={token}
                products={data.products}
                onRefresh={handleRefresh}
              />
            )}
            {tab === 'orders' && (
              <AdminOrdersTab
                token={token}
                orders={data.orders}
                onRefresh={handleRefresh}
              />
            )}
            {tab === 'marketing' && (
              <AdminMarketingTab
                token={token}
                coupons={data.coupons}
                banners={data.banners}
                reviews={data.reviews}
                onRefresh={handleRefresh}
              />
            )}
            {tab === 'settings' && (
              <AdminSettingsTab
                token={token}
                settings={data.settings}
                gatewayStatus={data.gatewayStatus}
                adminUsername={data.adminUsername}
                authMode={authMode}
                onRefresh={handleRefresh}
              />
            )}
          </>
        ) : null}
      </main>
    </div>
  );
};
