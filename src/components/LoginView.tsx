import React, { useState } from 'react';
import { Gamepad2, KeyRound, LogIn, Moon, ShieldAlert, Sparkles, Sun } from 'lucide-react';
import { DEMO_EMAIL, DEMO_PASSWORD } from '../hooks/useAuth';

interface LoginViewProps {
  isConfigured: boolean;
  error: string | null;
  isDark: boolean;
  onToggleDark: () => void;
  onSignIn: (emailOrAlias: string, password: string) => Promise<boolean>;
  onSignInDemo: () => Promise<boolean>;
  onEnterPreview: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  isConfigured,
  error,
  isDark,
  onToggleDark,
  onSignIn,
  onSignInDemo,
  onEnterPreview,
}) => {
  const [email, setEmail] = useState(DEMO_EMAIL);
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSignIn(email, password);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOneClickDemo = async () => {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    setSubmitting(true);
    try {
      await onSignInDemo();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10 bg-gradient-to-br from-slate-50 via-indigo-50/40 to-teal-50/40 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950/30">
      <button
        type="button"
        onClick={onToggleDark}
        aria-label="Ubah tema"
        className="fixed top-4 right-4 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 shadow-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition"
      >
        {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-6 sm:p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-600/20">
            <Gamepad2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Pandora CRM
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rental PS Pandora · Supabase Production Edition
            </p>
          </div>
        </div>

        {!isConfigured && (
          <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-2">
            <div className="flex items-start gap-2 font-semibold">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>Supabase `.env` belum dikonfigurasi</span>
            </div>
            <p className="leading-relaxed">
              Isi <code className="font-mono bg-amber-100 dark:bg-amber-900/60 px-1 rounded">VITE_SUPABASE_URL</code> dan{' '}
              <code className="font-mono bg-amber-100 dark:bg-amber-900/60 px-1 rounded">VITE_SUPABASE_ANON_KEY</code>{' '}
              untuk autentikasi dan database live, atau gunakan Mode Preview Lokal di bawah untuk mencoba seluruh modul.
            </p>
            <button
              type="button"
              onClick={onEnterPreview}
              className="w-full mt-1 inline-flex items-center justify-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-medium py-2 px-3 transition"
            >
              <Sparkles className="w-4 h-4" />
              Masuk Mode Preview Lokal (Tanpa Supabase)
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Email atau Username Alias
            </label>
            <input
              id="login-email"
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@pandora.test atau admin_pandora"
              autoComplete="username"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Kata Sandi
            </label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              autoComplete="current-password"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold py-2.5 px-4 text-sm shadow-sm transition"
            >
              <LogIn className="w-4 h-4" />
              {submitting ? 'Memproses...' : 'Masuk'}
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={handleOneClickDemo}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-teal-600/30 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/40 dark:hover:bg-teal-900/50 text-teal-800 dark:text-teal-200 font-medium py-2.5 px-4 text-sm transition"
            >
              <KeyRound className="w-4 h-4" />
              Masuk dengan Akun Demo
            </button>
          </div>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1">
          <p>
            Kredensial demo: <span className="font-mono font-medium">admin@pandora.test</span>{' '}
            (alias <span className="font-mono">admin_pandora</span>) /{' '}
            <span className="font-mono font-medium">demo123</span>
          </p>
          <p className="italic">Akun demo khusus pengujian, bukan kredensial pribadi.</p>
        </div>
      </div>
    </div>
  );
};
