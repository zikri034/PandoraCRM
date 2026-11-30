import { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export type AuthMode = 'supabase' | 'preview';

export interface AuthState {
  loading: boolean;
  user: User | null;
  mode: AuthMode | null;
  isConfigured: boolean;
  error: string | null;
}

export const DEMO_EMAIL = 'admin@pandora.test';
export const DEMO_ALIAS = 'admin_pandora';
export const DEMO_PASSWORD = 'demo123';

function normalizeEmailInput(emailOrAlias: string): string {
  const trimmed = emailOrAlias.trim();
  if (trimmed.toLowerCase() === DEMO_ALIAS) {
    return DEMO_EMAIL;
  }
  return trimmed;
}

export function useAuth() {
  const [state, setState] = useState<AuthState>({
    loading: isSupabaseConfigured,
    user: null,
    mode: null,
    isConfigured: isSupabaseConfigured,
    error: null,
  });

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setState((prev) => ({ ...prev, loading: false }));
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) {
        setState({
          loading: false,
          user: null,
          mode: null,
          isConfigured: true,
          error: error.message,
        });
        return;
      }
      setState({
        loading: false,
        user: data.session?.user ?? null,
        mode: data.session?.user ? 'supabase' : null,
        isConfigured: true,
        error: null,
      });
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setState((prev) => ({
        ...prev,
        loading: false,
        user: session?.user ?? null,
        mode: session?.user ? 'supabase' : prev.mode === 'preview' ? 'preview' : null,
      }));
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (emailOrAlias: string, password: string): Promise<boolean> => {
    setState((prev) => ({ ...prev, error: null }));

    if (!isSupabaseConfigured || !supabase) {
      setState((prev) => ({
        ...prev,
        error:
          'Supabase belum dikonfigurasi pada file .env. Isi VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY atau masuk via Mode Preview Lokal.',
      }));
      return false;
    }

    const email = normalizeEmailInput(emailOrAlias);
    if (!email || !password) {
      setState((prev) => ({ ...prev, error: 'Email dan kata sandi wajib diisi.' }));
      return false;
    }

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      const friendly =
        error.message.includes('Invalid login credentials')
          ? 'Email atau kata sandi salah. Pastikan akun demo admin@pandora.test / demo123 sudah dibuat di Supabase Authentication.'
          : error.message;
      setState((prev) => ({ ...prev, error: friendly }));
      return false;
    }

    setState({
      loading: false,
      user: data.user,
      mode: 'supabase',
      isConfigured: true,
      error: null,
    });
    return true;
  }, []);

  const signInDemo = useCallback(async (): Promise<boolean> => {
    return signIn(DEMO_EMAIL, DEMO_PASSWORD);
  }, [signIn]);

  const enterLocalPreview = useCallback(() => {
    setState({
      loading: false,
      user: {
        id: 'preview-admin-id',
        email: DEMO_EMAIL,
        app_metadata: {},
        user_metadata: { role: 'demo_preview' },
        aud: 'authenticated',
        created_at: new Date().toISOString(),
      } as User,
      mode: 'preview',
      isConfigured: isSupabaseConfigured,
      error: null,
    });
  }, []);

  const signOut = useCallback(async () => {
    if (state.mode === 'supabase' && supabase) {
      await supabase.auth.signOut();
    }
    setState({
      loading: false,
      user: null,
      mode: null,
      isConfigured: isSupabaseConfigured,
      error: null,
    });
  }, [state.mode]);

  return {
    ...state,
    signIn,
    signInDemo,
    enterLocalPreview,
    signOut,
  };
}
