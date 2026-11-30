import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  Bell,
  CalendarClock,
  Gamepad2,
  LogOut,
  Menu,
  Moon,
  RotateCcw,
  Send,
  Settings as SettingsIcon,
  Star,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { ActiveTab } from '../types/database';
import type { AuthMode } from '../hooks/useAuth';
import type { RealtimeAlert } from '../hooks/useRealtimeTiket';

export interface ToastNotice {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface LayoutProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  mode: AuthMode;
  userEmail: string;
  isDark: boolean;
  onToggleDark: () => void;
  overdueCount: number;
  unreadTicketCount: number;
  realtimeAlerts: RealtimeAlert[];
  onDismissRealtimeAlert: (id: string) => void;
  toasts: ToastNotice[];
  onDismissToast: (id: string) => void;
  onResetDemo: () => Promise<void>;
  onSignOut: () => Promise<void>;
  loading: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'pelanggan', label: 'Pelanggan', icon: Users },
  { id: 'reservasi', label: 'Reservasi & Billing', icon: CalendarClock },
  { id: 'keluhan', label: 'Keluhan', icon: AlertCircle },
  { id: 'winback', label: 'Win-Back', icon: Send },
  { id: 'poin', label: 'Poin & VIP', icon: Award },
  { id: 'csat', label: 'Survei CSAT', icon: Star },
  { id: 'dashboard', label: 'Dashboard KPI', icon: BarChart3 },
  { id: 'settings', label: 'Pengaturan', icon: SettingsIcon },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onSelectTab,
  mode,
  userEmail,
  isDark,
  onToggleDark,
  overdueCount,
  unreadTicketCount,
  realtimeAlerts,
  onDismissRealtimeAlert,
  toasts,
  onDismissToast,
  onResetDemo,
  onSignOut,
  loading,
  children,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!confirmReset) return;
    const t = window.setTimeout(() => setConfirmReset(false), 3000);
    return () => window.clearTimeout(t);
  }, [confirmReset]);

  const handleResetClick = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    setResetting(true);
    try {
      await onResetDemo();
    } finally {
      setResetting(false);
    }
  };

  const keluhanBadgeCount = overdueCount + unreadTicketCount;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Topbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              aria-label="Toggle navigasi"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <Gamepad2 className="w-4 h-4" />
              </div>
              <div className="leading-tight">
                <span className="font-bold text-sm sm:text-base tracking-tight">Pandora CRM</span>
                <span
                  className={`ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
                    mode === 'supabase'
                      ? 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}
                >
                  {mode === 'supabase' ? 'Supabase Live' : 'Preview Lokal'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400 mr-1">
              {userEmail}
            </span>

            <button
              type="button"
              onClick={handleResetClick}
              disabled={resetting || loading}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition ${
                confirmReset
                  ? 'bg-amber-600 border-amber-600 text-white hover:bg-amber-700'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
              title="Reset Data Demo (konfirmasi 2-klik)"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
              <span>
                {resetting
                  ? 'Mereset...'
                  : confirmReset
                  ? 'Klik lagi untuk Reset (3d)'
                  : 'Reset Data Demo'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleDark}
              aria-label="Ubah mode warna"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-red-50 hover:text-red-700 hover:border-red-200 dark:hover:bg-red-950/40 dark:hover:text-red-300 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>

        {/* Desktop Nav Tabs */}
        <nav className="hidden lg:block border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="max-w-7xl mx-auto px-4 flex items-center gap-1 overflow-x-auto py-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {item.id === 'keluhan' && keluhanBadgeCount > 0 && (
                    <span
                      className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        isActive
                          ? 'bg-white text-red-700'
                          : 'bg-red-600 text-white'
                      }`}
                    >
                      {keluhanBadgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <nav className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 grid grid-cols-2 gap-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition ${
                    isActive
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                  {item.id === 'keluhan' && keluhanBadgeCount > 0 && (
                    <span className="ml-auto px-1.5 rounded-full text-[10px] font-bold bg-red-600 text-white">
                      {keluhanBadgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">{children}</main>

      {/* Toast & Realtime PIC Alert Stack */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {realtimeAlerts.map((alert) => (
          <div
            key={alert.id}
            className="pointer-events-auto rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-slate-900 shadow-lg p-3.5 text-xs space-y-1.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-300">
                <Bell className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{alert.title}</span>
              </div>
              <button
                type="button"
                onClick={() => onDismissRealtimeAlert(alert.id)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-slate-700 dark:text-slate-300 leading-snug">{alert.body}</p>
            <div className="flex items-center justify-between pt-1">
              <span className="px-2 py-0.5 rounded-full bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 font-semibold">
                PIC: {alert.pic}
              </span>
              <button
                type="button"
                onClick={() => {
                  onSelectTab('keluhan');
                  onDismissRealtimeAlert(alert.id);
                }}
                className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Lihat Tiket →
              </button>
            </div>
          </div>
        ))}

        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-xl border shadow-lg px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                : toast.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-200'
                : 'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-200'
            }`}
          >
            <span className="font-medium">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismissToast(toast.id)}
              className="opacity-70 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
