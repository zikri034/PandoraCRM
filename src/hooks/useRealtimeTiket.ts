import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Pelanggan, Settings, TiketKeluhan } from '../types/database';
import type { AuthMode } from './useAuth';
import { supabase } from '../lib/supabase';
import { getTicketSlaStatus } from '../lib/crmLogic';

export interface RealtimeAlert {
  id: string;
  title: string;
  body: string;
  pic: string;
  noTiket: string;
  createdAt: string;
  severity: 'info' | 'warning';
}

export function useRealtimeTiket(params: {
  mode: AuthMode | null;
  tiketList: TiketKeluhan[];
  pelangganList: Pelanggan[];
  settings: Settings;
  onRemoteSync: () => Promise<void>;
}) {
  const { mode, tiketList, pelangganList, settings, onRemoteSync } = params;
  const [alerts, setAlerts] = useState<RealtimeAlert[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [now, setNow] = useState(() => new Date());

  // Tick setiap 30 detik agar indikator SLA akurat secara live
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const pushAlert = useCallback(
    (tiket: TiketKeluhan, isNew = true) => {
      const member = pelangganList.find((p) => p.id === tiket.pelanggan_id);
      const alertId = `${tiket.id}-${Date.now()}`;
      setAlerts((prev) => [
        {
          id: alertId,
          title: isNew ? `Tiket Baru Masuk: ${tiket.no_tiket}` : `Update Tiket: ${tiket.no_tiket}`,
          body: `${tiket.kategori} (${tiket.kanal}) · ${member ? member.nama : 'Anonim'} — "${tiket.isi}"`,
          pic: tiket.pic,
          noTiket: tiket.no_tiket,
          createdAt: new Date().toISOString(),
          severity: isNew ? 'warning' : 'info',
        },
        ...prev.slice(0, 3),
      ]);
      if (isNew) {
        setUnreadCount((c) => c + 1);
      }
    },
    [pelangganList]
  );

  const dismissAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const markTicketsSeen = useCallback(() => {
    setUnreadCount(0);
  }, []);

  useEffect(() => {
    if (mode !== 'supabase' || !supabase) return;

    const channel = supabase
      .channel('tiket-notif')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'tiket_keluhan' },
        (payload) => {
          const inserted = payload.new as TiketKeluhan;
          pushAlert(inserted, true);
          void onRemoteSync();
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'tiket_keluhan' },
        () => {
          void onRemoteSync();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reservasi' },
        () => {
          void onRemoteSync();
        }
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [mode, onRemoteSync, pushAlert]);

  const overdueTickets = useMemo(
    () =>
      tiketList.filter((t) => getTicketSlaStatus(t, settings, now).isOverdue),
    [tiketList, settings, now]
  );

  return {
    alerts,
    dismissAlert,
    pushAlert,
    unreadCount,
    markTicketsSeen,
    overdueTickets,
    overdueCount: overdueTickets.length,
    now,
  };
}
