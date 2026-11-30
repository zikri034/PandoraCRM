import { useCallback, useEffect, useState } from 'react';
import type { ActiveTab } from './types/database';
import { useAuth } from './hooks/useAuth';
import { useCrmData } from './hooks/useCrmData';
import { useRealtimeTiket } from './hooks/useRealtimeTiket';
import { Layout, type ToastNotice } from './components/Layout';
import { LoginView } from './components/LoginView';
import { PelangganView } from './components/PelangganView';
import { ReservasiView } from './components/ReservasiView';
import { KeluhanView } from './components/KeluhanView';
import { WinBackView } from './components/WinBackView';
import { PoinVipView } from './components/PoinVipView';
import { SurveiCsatView } from './components/SurveiCsatView';
import { DashboardView } from './components/DashboardView';
import { SettingsView } from './components/SettingsView';

export function App() {
  const auth = useAuth();
  const crm = useCrmData(auth.mode);

  const [activeTab, setActiveTab] = useState<ActiveTab>('pelanggan');
  const [preselectedCsatResId, setPreselectedCsatResId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const addToast = useCallback(
    (message: string, type: ToastNotice['type'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const realtime = useRealtimeTiket({
    mode: auth.mode,
    tiketList: crm.dataset.tiket_keluhan,
    pelangganList: crm.dataset.pelanggan,
    settings: crm.dataset.settings,
    onRemoteSync: crm.refreshAll,
  });

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    if (tab === 'keluhan') {
      realtime.markTicketsSeen();
    }
    if (tab !== 'csat') {
      setPreselectedCsatResId(null);
    }
  };

  const handleResetDemo = async () => {
    try {
      await crm.resetDemoData();
      addToast('Data demo berhasil direset ke kondisi awal (20 member, 21 reservasi, 4 tiket).', 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Gagal mereset data demo.', 'error');
    }
  };

  if (auth.loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Memeriksa sesi Pandora CRM...
      </div>
    );
  }

  if (!auth.user || !auth.mode) {
    return (
      <LoginView
        isConfigured={auth.isConfigured}
        error={auth.error}
        isDark={isDark}
        onToggleDark={() => setIsDark((d) => !d)}
        onSignIn={auth.signIn}
        onSignInDemo={auth.signInDemo}
        onEnterPreview={auth.enterLocalPreview}
      />
    );
  }

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      mode={auth.mode}
      userEmail={auth.user.email ?? 'admin@pandora.test'}
      isDark={isDark}
      onToggleDark={() => setIsDark((d) => !d)}
      overdueCount={realtime.overdueCount}
      unreadTicketCount={realtime.unreadCount}
      realtimeAlerts={realtime.alerts}
      onDismissRealtimeAlert={realtime.dismissAlert}
      toasts={toasts}
      onDismissToast={dismissToast}
      onResetDemo={handleResetDemo}
      onSignOut={auth.signOut}
      loading={crm.loading}
    >
      {crm.error && (
        <div className="mb-4 rounded-2xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          Kesalahan sinkronisasi Supabase: {crm.error}
        </div>
      )}

      {activeTab === 'pelanggan' && (
        <PelangganView
          pelanggan={crm.dataset.pelanggan}
          onSave={crm.savePelanggan}
          onDelete={crm.deletePelanggan}
          onToast={addToast}
        />
      )}

      {activeTab === 'reservasi' && (
        <ReservasiView
          pelanggan={crm.dataset.pelanggan}
          reservasi={crm.dataset.reservasi}
          vipVouchers={crm.dataset.vip_vouchers}
          survei={crm.dataset.survei_kepuasan}
          settings={crm.dataset.settings}
          onCreateReservasi={crm.createReservasi}
          onUpdateStatus={crm.updateReservasiStatus}
          onOpenSurveyForReservasi={(resId) => {
            setPreselectedCsatResId(resId);
            setActiveTab('csat');
          }}
          onToast={addToast}
        />
      )}

      {activeTab === 'keluhan' && (
        <KeluhanView
          pelanggan={crm.dataset.pelanggan}
          tiket={crm.dataset.tiket_keluhan}
          settings={crm.dataset.settings}
          overdueCount={realtime.overdueCount}
          now={realtime.now}
          onCreateTiket={crm.createTiket}
          onReplyTiket={crm.replyTiket}
          onResolveTiket={crm.resolveTiket}
          onMarkPicNotified={crm.markPicNotified}
          onPushLocalAlert={(t) => realtime.pushAlert(t, true)}
          isPreviewMode={auth.mode === 'preview'}
          onToast={addToast}
        />
      )}

      {activeTab === 'winback' && (
        <WinBackView
          pelanggan={crm.dataset.pelanggan}
          reservasi={crm.dataset.reservasi}
          templates={crm.dataset.winback_templates}
          logs={crm.dataset.winback_logs}
          settings={crm.dataset.settings}
          now={realtime.now}
          onSaveTemplate={crm.saveWinbackTemplate}
          onDeleteTemplate={crm.deleteWinbackTemplate}
          onLogWinbackSent={crm.logWinbackSent}
          onToast={addToast}
        />
      )}

      {activeTab === 'poin' && (
        <PoinVipView
          pelanggan={crm.dataset.pelanggan}
          reservasi={crm.dataset.reservasi}
          vipVouchers={crm.dataset.vip_vouchers}
          settings={crm.dataset.settings}
          now={realtime.now}
          onIssueVoucher={crm.issueVipVoucher}
          onToast={addToast}
        />
      )}

      {activeTab === 'csat' && (
        <SurveiCsatView
          pelanggan={crm.dataset.pelanggan}
          reservasi={crm.dataset.reservasi}
          survei={crm.dataset.survei_kepuasan}
          preselectedReservasiId={preselectedCsatResId}
          onSubmitSurvey={crm.submitSurveiCsat}
          onToast={addToast}
        />
      )}

      {activeTab === 'dashboard' && (
        <DashboardView dataset={crm.dataset} now={realtime.now} isDark={isDark} />
      )}

      {activeTab === 'settings' && (
        <SettingsView
          settings={crm.dataset.settings}
          onSaveSettings={crm.updateSettings}
          onToast={addToast}
        />
      )}
    </Layout>
  );
}

export default App;
