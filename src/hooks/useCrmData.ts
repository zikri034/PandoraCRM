import { useCallback, useEffect, useState } from 'react';
import type {
  CrmDataset,
  KanalTiket,
  KategoriTiket,
  Pelanggan,
  PicTiket,
  Reservasi,
  SegmenMember,
  Settings,
  StatusReservasi,
  TiketKeluhan,
  VipVoucher,
  WinbackLog,
  WinbackTemplate,
  SurveiKepuasan,
} from '../types/database';
import type { AuthMode } from './useAuth';
import { supabase } from '../lib/supabase';
import {
  calculateBilling,
  DEFAULT_SETTINGS,
  findSlotConflict,
  nextSequentialCode,
  nextVoucherCode,
} from '../lib/crmLogic';
import { createDemoDataset, resetDemoDataSupabase } from '../lib/seedDemo';
import { hashWa } from '../lib/crypto';
import { getLocalDateOffset, isValidWa, maskWa, normalizeWa } from '../lib/formatters';

function createLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `loc-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function useCrmData(mode: AuthMode | null) {
  const [dataset, setDataset] = useState<CrmDataset>(() => createDemoDataset());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    if (!mode) return;
    if (mode === 'preview') return;
    if (!supabase) return;

    setLoading(true);
    setError(null);
    try {
      const [
        settingsRes,
        pelangganRes,
        reservasiRes,
        tiketRes,
        tplRes,
        logsRes,
        vouchersRes,
        surveiRes,
      ] = await Promise.all([
        supabase.from('settings').select('*').eq('id', 1).maybeSingle(),
        supabase.from('pelanggan').select('*').order('created_at', { ascending: true }),
        supabase.from('reservasi').select('*').order('created_at', { ascending: true }),
        supabase.from('tiket_keluhan').select('*').order('waktu_masuk', { ascending: true }),
        supabase.from('winback_templates').select('*').order('created_at', { ascending: true }),
        supabase.from('winback_logs').select('*').order('sent_at', { ascending: true }),
        supabase.from('vip_vouchers').select('*').order('tgl_terbit', { ascending: true }),
        supabase.from('survei_kepuasan').select('*').order('created_at', { ascending: true }),
      ]);

      const firstErr = [
        settingsRes.error,
        pelangganRes.error,
        reservasiRes.error,
        tiketRes.error,
        tplRes.error,
        logsRes.error,
        vouchersRes.error,
        surveiRes.error,
      ].find(Boolean);

      if (firstErr) {
        throw new Error(firstErr.message);
      }

      setDataset({
        settings: (settingsRes.data as Settings | null) ?? DEFAULT_SETTINGS,
        pelanggan: (pelangganRes.data as Pelanggan[]) ?? [],
        reservasi: (reservasiRes.data as Reservasi[]) ?? [],
        tiket_keluhan: (tiketRes.data as TiketKeluhan[]) ?? [],
        winback_templates: (tplRes.data as WinbackTemplate[]) ?? [],
        winback_logs: (logsRes.data as WinbackLog[]) ?? [],
        vip_vouchers: (vouchersRes.data as VipVoucher[]) ?? [],
        survei_kepuasan: (surveiRes.data as SurveiKepuasan[]) ?? [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data dari Supabase.');
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    if (mode === 'supabase') {
      void refreshAll();
    } else if (mode === 'preview') {
      setDataset(createDemoDataset());
      setError(null);
    }
  }, [mode, refreshAll]);

  const resetDemoData = useCallback(async () => {
    if (mode === 'supabase' && supabase) {
      await resetDemoDataSupabase(supabase);
      await refreshAll();
      return;
    }
    setDataset(createDemoDataset());
  }, [mode, refreshAll]);

  // ---------------- Modul 1: Pelanggan ----------------
  const savePelanggan = useCallback(
    async (
      input: {
        nama: string;
        no_wa?: string;
        segmen: SegmenMember;
        setuju_promo: boolean;
      },
      editingId?: string | null
    ): Promise<Pelanggan> => {
      const nama = input.nama.trim();
      const rawInput = (input.no_wa ?? '').trim();
      const no_wa = normalizeWa(rawInput);

      if (!nama) throw new Error('Nama panggilan wajib diisi.');
      if (!editingId && !rawInput) {
        throw new Error('No WhatsApp wajib diisi untuk member baru.');
      }
      if (rawInput && !isValidWa(no_wa)) {
        throw new Error('No WA harus diawali 62 dan terdiri dari 10–14 digit.');
      }

      let nextHash: string | null = null;
      let nextMasked: string | null = null;

      if (rawInput) {
        nextHash = await hashWa(no_wa);
        nextMasked = maskWa(no_wa);

        const duplicate = dataset.pelanggan.find(
          (p) => p.no_wa_hash === nextHash && p.id !== editingId
        );
        if (duplicate) {
          throw new Error(
            `No WA sudah terdaftar sebagai member (${duplicate.id_member} · ${duplicate.nama}).`
          );
        }
      }

      if (mode === 'supabase' && supabase) {
        if (nextHash) {
          let dupQuery = supabase
            .from('pelanggan')
            .select('id, id_member, nama')
            .eq('no_wa_hash', nextHash);
          if (editingId) {
            dupQuery = dupQuery.neq('id', editingId);
          }
          const { data: dupRows } = await dupQuery;
          if (dupRows && dupRows.length > 0) {
            const first = dupRows[0] as Pick<Pelanggan, 'id' | 'id_member' | 'nama'>;
            throw new Error(
              `No WA sudah terdaftar sebagai member (${first.id_member} · ${first.nama}).`
            );
          }
        }

        if (editingId) {
          const patch: Partial<Pelanggan> = {
            nama,
            segmen: input.segmen,
            setuju_promo: input.setuju_promo,
          };
          if (nextHash && nextMasked) {
            patch.no_wa_hash = nextHash;
            patch.no_wa_masked = nextMasked;
          }

          const { data, error: err } = await supabase
            .from('pelanggan')
            .update(patch)
            .eq('id', editingId)
            .select('*')
            .single();
          if (err) throw new Error(err.message);
          await refreshAll();
          return data as Pelanggan;
        }

        const { data: codeRows } = await supabase.from('pelanggan').select('id_member');
        const id_member = nextSequentialCode(
          ((codeRows as Array<{ id_member: string }> | null) ?? dataset.pelanggan).map(
            (p) => p.id_member
          ),
          'PDR'
        );
        const { data, error: err } = await supabase
          .from('pelanggan')
          .insert({
            id_member,
            nama,
            no_wa_hash: nextHash!,
            no_wa_masked: nextMasked!,
            segmen: input.segmen,
            setuju_promo: input.setuju_promo,
            tgl_daftar: getLocalDateOffset(0),
          })
          .select('*')
          .single();
        if (err) throw new Error(err.message);
        await refreshAll();
        return data as Pelanggan;
      }

      // Preview mode
      if (editingId) {
        let updatedItem!: Pelanggan;
        setDataset((prev) => ({
          ...prev,
          pelanggan: prev.pelanggan.map((p) => {
            if (p.id !== editingId) return p;
            updatedItem = {
              ...p,
              nama,
              no_wa_hash: nextHash ?? p.no_wa_hash,
              no_wa_masked: nextMasked ?? p.no_wa_masked,
              segmen: input.segmen,
              setuju_promo: input.setuju_promo,
            };
            return updatedItem;
          }),
        }));
        return updatedItem;
      }

      const newMember: Pelanggan = {
        id: createLocalId(),
        id_member: nextSequentialCode(
          dataset.pelanggan.map((p) => p.id_member),
          'PDR'
        ),
        nama,
        no_wa_hash: nextHash!,
        no_wa_masked: nextMasked!,
        segmen: input.segmen,
        setuju_promo: input.setuju_promo,
        tgl_daftar: getLocalDateOffset(0),
        created_at: new Date().toISOString(),
      };
      setDataset((prev) => ({ ...prev, pelanggan: [...prev.pelanggan, newMember] }));
      return newMember;
    },
    [dataset.pelanggan, mode, refreshAll]
  );

  const deletePelanggan = useCallback(
    async (id: string) => {
      if (mode === 'supabase' && supabase) {
        const { error: err } = await supabase.from('pelanggan').delete().eq('id', id);
        if (err) throw new Error(err.message);
        await refreshAll();
        return;
      }
      setDataset((prev) => ({
        ...prev,
        pelanggan: prev.pelanggan.filter((p) => p.id !== id),
        reservasi: prev.reservasi.filter((r) => r.pelanggan_id !== id),
        winback_logs: prev.winback_logs.filter((l) => l.pelanggan_id !== id),
        vip_vouchers: prev.vip_vouchers.filter((v) => v.pelanggan_id !== id),
        survei_kepuasan: prev.survei_kepuasan.filter((s) => s.pelanggan_id !== id),
      }));
    },
    [mode, refreshAll]
  );

  // ---------------- Modul 2: Reservasi & Billing ----------------
  const createReservasi = useCallback(
    async (input: {
      pelanggan_id: string;
      unit: number;
      tanggal: string;
      jam_mulai: string;
      durasi_jam: number;
      voucher_id?: string | null;
    }): Promise<Reservasi> => {
      if (!input.pelanggan_id) {
        throw new Error('Member belum dipilih atau belum terdaftar.');
      }
      if (!input.tanggal || !input.jam_mulai || input.durasi_jam < 1 || input.durasi_jam > 12) {
        throw new Error('Lengkapi unit, tanggal, jam mulai, dan durasi (1–12 jam).');
      }

      // Cek bentrok slot dari state terbaru (dan query ulang jika Supabase)
      let currentReservasi = dataset.reservasi;
      if (mode === 'supabase' && supabase) {
        const { data: latestRes, error: qErr } = await supabase
          .from('reservasi')
          .select('*')
          .eq('tanggal', input.tanggal)
          .eq('unit', input.unit)
          .neq('status', 'Batal');
        if (qErr) throw new Error(qErr.message);
        currentReservasi = (latestRes as Reservasi[]) ?? currentReservasi;
      }

      const conflict = findSlotConflict(currentReservasi, input);
      if (conflict) {
        throw new Error(
          `Slot bentrok dengan ${conflict.id_reservasi} (Unit ${conflict.unit}, jam ${conflict.jam_mulai.slice(0, 5)}, ${conflict.durasi_jam} jam). Pilih unit atau jam lain.`
        );
      }

      const activeVoucher = input.voucher_id
        ? dataset.vip_vouchers.find(
            (v) => v.id === input.voucher_id && v.pelanggan_id === input.pelanggan_id && v.status === 'Aktif'
          )
        : undefined;

      const useVoucher = Boolean(activeVoucher);
      const { diskon_rp, total_rp } = calculateBilling(
        input.durasi_jam,
        dataset.settings.tarif_per_jam,
        useVoucher
      );

      if (mode === 'supabase' && supabase) {
        const { data: resCodeRows } = await supabase.from('reservasi').select('id_reservasi');
        const id_reservasi = nextSequentialCode(
          ((resCodeRows as Array<{ id_reservasi: string }> | null) ?? dataset.reservasi).map(
            (r) => r.id_reservasi
          ),
          'RSV'
        );
        const { data, error: err } = await supabase
          .from('reservasi')
          .insert({
            id_reservasi,
            pelanggan_id: input.pelanggan_id,
            unit: input.unit,
            tanggal: input.tanggal,
            jam_mulai: input.jam_mulai,
            durasi_jam: input.durasi_jam,
            voucher_dipakai: useVoucher,
            diskon_rp,
            total_rp,
            status: 'Dipesan',
          })
          .select('*')
          .single();
        if (err || !data) throw new Error(err?.message ?? 'Gagal menyimpan reservasi.');

        const created = data as Reservasi;
        if (activeVoucher) {
          const { error: vErr } = await supabase
            .from('vip_vouchers')
            .update({ status: 'Terpakai', used_reservasi_id: created.id })
            .eq('id', activeVoucher.id);
          if (vErr) throw new Error(vErr.message);
        }

        await refreshAll();
        return created;
      }

      const newRes: Reservasi = {
        id: createLocalId(),
        id_reservasi: nextSequentialCode(
          dataset.reservasi.map((r) => r.id_reservasi),
          'RSV'
        ),
        pelanggan_id: input.pelanggan_id,
        unit: input.unit,
        tanggal: input.tanggal,
        jam_mulai: input.jam_mulai,
        durasi_jam: input.durasi_jam,
        voucher_dipakai: useVoucher,
        diskon_rp,
        total_rp,
        status: 'Dipesan',
        created_at: new Date().toISOString(),
      };

      setDataset((prev) => ({
        ...prev,
        reservasi: [...prev.reservasi, newRes],
        vip_vouchers: activeVoucher
          ? prev.vip_vouchers.map((v) =>
              v.id === activeVoucher.id
                ? { ...v, status: 'Terpakai', used_reservasi_id: newRes.id }
                : v
            )
          : prev.vip_vouchers,
      }));
      return newRes;
    },
    [dataset.reservasi, dataset.settings.tarif_per_jam, dataset.vip_vouchers, mode, refreshAll]
  );

  const updateReservasiStatus = useCallback(
    async (id: string, status: StatusReservasi) => {
      if (mode === 'supabase' && supabase) {
        const { error: err } = await supabase
          .from('reservasi')
          .update({ status })
          .eq('id', id);
        if (err) throw new Error(err.message);
        await refreshAll();
        return;
      }

      setDataset((prev) => ({
        ...prev,
        reservasi: prev.reservasi.map((r) => (r.id === id ? { ...r, status } : r)),
      }));
    },
    [mode, refreshAll]
  );

  // ---------------- Modul 3: Keluhan & Tiket ----------------
  const createTiket = useCallback(
    async (input: {
      pelanggan_id: string | null;
      kategori: KategoriTiket;
      kanal: KanalTiket;
      pic: PicTiket;
      isi: string;
    }): Promise<TiketKeluhan> => {
      const isi = input.isi.trim();
      if (!isi) throw new Error('Isi keluhan wajib diisi.');

      if (mode === 'supabase' && supabase) {
        const { data: tktCodeRows } = await supabase.from('tiket_keluhan').select('no_tiket');
        const no_tiket = nextSequentialCode(
          ((tktCodeRows as Array<{ no_tiket: string }> | null) ?? dataset.tiket_keluhan).map(
            (t) => t.no_tiket
          ),
          'TKT'
        );
        const { data, error: err } = await supabase
          .from('tiket_keluhan')
          .insert({
            no_tiket,
            pelanggan_id: input.pelanggan_id,
            kategori: input.kategori,
            kanal: input.kanal,
            isi,
            pic: input.pic,
            status: 'Baru',
            waktu_masuk: new Date().toISOString(),
            is_fcr: false,
            pic_notified: false,
          })
          .select('*')
          .single();
        if (err || !data) throw new Error(err?.message ?? 'Gagal mencatat tiket.');
        await refreshAll();
        return data as TiketKeluhan;
      }

      const created: TiketKeluhan = {
        id: createLocalId(),
        no_tiket: nextSequentialCode(
          dataset.tiket_keluhan.map((t) => t.no_tiket),
          'TKT'
        ),
        pelanggan_id: input.pelanggan_id,
        kategori: input.kategori,
        kanal: input.kanal,
        isi,
        pic: input.pic,
        status: 'Baru',
        waktu_masuk: new Date().toISOString(),
        waktu_balas: null,
        waktu_selesai: null,
        is_fcr: false,
        pic_notified: false,
      };
      setDataset((prev) => ({
        ...prev,
        tiket_keluhan: [...prev.tiket_keluhan, created],
      }));
      return created;
    },
    [dataset.tiket_keluhan, mode, refreshAll]
  );

  const replyTiket = useCallback(
    async (id: string) => {
      const nowIso = new Date().toISOString();
      if (mode === 'supabase' && supabase) {
        const { error: err } = await supabase
          .from('tiket_keluhan')
          .update({ status: 'Diproses', waktu_balas: nowIso })
          .eq('id', id);
        if (err) throw new Error(err.message);
        await refreshAll();
        return;
      }
      setDataset((prev) => ({
        ...prev,
        tiket_keluhan: prev.tiket_keluhan.map((t) =>
          t.id === id ? { ...t, status: 'Diproses', waktu_balas: t.waktu_balas ?? nowIso } : t
        ),
      }));
    },
    [mode, refreshAll]
  );

  const resolveTiket = useCallback(
    async (id: string, isFcr = false) => {
      const nowIso = new Date().toISOString();
      const target = dataset.tiket_keluhan.find((t) => t.id === id);
      const patch = isFcr
        ? {
            status: 'Selesai' as const,
            waktu_balas: target?.waktu_balas ?? nowIso,
            waktu_selesai: nowIso,
            is_fcr: true,
          }
        : {
            status: 'Selesai' as const,
            waktu_balas: target?.waktu_balas ?? nowIso,
            waktu_selesai: nowIso,
          };

      if (mode === 'supabase' && supabase) {
        const { error: err } = await supabase.from('tiket_keluhan').update(patch).eq('id', id);
        if (err) throw new Error(err.message);
        await refreshAll();
        return;
      }
      setDataset((prev) => ({
        ...prev,
        tiket_keluhan: prev.tiket_keluhan.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      }));
    },
    [dataset.tiket_keluhan, mode, refreshAll]
  );

  const markPicNotified = useCallback(
    async (id: string) => {
      if (mode === 'supabase' && supabase) {
        const { error: err } = await supabase
          .from('tiket_keluhan')
          .update({ pic_notified: true })
          .eq('id', id);
        if (err) throw new Error(err.message);
        await refreshAll();
        return;
      }
      setDataset((prev) => ({
        ...prev,
        tiket_keluhan: prev.tiket_keluhan.map((t) =>
          t.id === id ? { ...t, pic_notified: true } : t
        ),
      }));
    },
    [mode, refreshAll]
  );

  // ---------------- Modul 4: Win-Back Multi-Template & Log ----------------
  const saveWinbackTemplate = useCallback(
    async (
      input: { nama_template: string; isi_pesan: string; is_default?: boolean },
      editingId?: string | null
    ) => {
      const nama_template = input.nama_template.trim();
      const isi_pesan = input.isi_pesan.trim();
      if (!nama_template || !isi_pesan) {
        throw new Error('Nama template dan isi pesan wajib diisi.');
      }

      if (mode === 'supabase' && supabase) {
        if (input.is_default) {
          await supabase
            .from('winback_templates')
            .update({ is_default: false })
            .neq('id', editingId ?? '00000000-0000-0000-0000-000000000000');
        }
        if (editingId) {
          const { error: err } = await supabase
            .from('winback_templates')
            .update({
              nama_template,
              isi_pesan,
              is_default: Boolean(input.is_default),
            })
            .eq('id', editingId);
          if (err) throw new Error(err.message);
        } else {
          const { error: err } = await supabase.from('winback_templates').insert({
            nama_template,
            isi_pesan,
            is_default: Boolean(input.is_default),
          });
          if (err) throw new Error(err.message);
        }
        await refreshAll();
        return;
      }

      setDataset((prev) => {
        const resetDefault = input.is_default
          ? prev.winback_templates.map((t) => ({ ...t, is_default: false }))
          : prev.winback_templates;
        if (editingId) {
          return {
            ...prev,
            winback_templates: resetDefault.map((t) =>
              t.id === editingId
                ? {
                    ...t,
                    nama_template,
                    isi_pesan,
                    is_default: input.is_default ?? t.is_default,
                  }
                : t
            ),
          };
        }
        const created: WinbackTemplate = {
          id: createLocalId(),
          nama_template,
          isi_pesan,
          is_default: Boolean(input.is_default),
          created_at: new Date().toISOString(),
        };
        return { ...prev, winback_templates: [...resetDefault, created] };
      });
    },
    [mode, refreshAll]
  );

  const deleteWinbackTemplate = useCallback(
    async (id: string) => {
      if (dataset.winback_templates.length <= 1) {
        throw new Error('Sisakan minimal 1 template pesan Win-Back.');
      }
      if (mode === 'supabase' && supabase) {
        const { error: err } = await supabase.from('winback_templates').delete().eq('id', id);
        if (err) throw new Error(err.message);
        await refreshAll();
        return;
      }
      setDataset((prev) => ({
        ...prev,
        winback_templates: prev.winback_templates.filter((t) => t.id !== id),
      }));
    },
    [dataset.winback_templates.length, mode, refreshAll]
  );

  const logWinbackSent = useCallback(
    async (pelanggan_id: string, template_id: string | null) => {
      const sent_at = new Date().toISOString();
      if (mode === 'supabase' && supabase) {
        const { error: err } = await supabase.from('winback_logs').insert({
          pelanggan_id,
          template_id,
          sent_at,
        });
        if (err) throw new Error(err.message);
        await refreshAll();
        return;
      }
      const log: WinbackLog = {
        id: createLocalId(),
        pelanggan_id,
        template_id,
        sent_at,
      };
      setDataset((prev) => ({ ...prev, winback_logs: [...prev.winback_logs, log] }));
    },
    [mode, refreshAll]
  );

  // ---------------- Modul 5: Poin & VIP ----------------
  const issueVipVoucher = useCallback(
    async (member: Pelanggan): Promise<VipVoucher> => {
      const existingActive = dataset.vip_vouchers.find(
        (v) => v.pelanggan_id === member.id && v.status === 'Aktif'
      );
      if (existingActive) {
        throw new Error(`Member sudah memiliki E-Voucher aktif (${existingActive.kode_voucher}).`);
      }

      const kode_voucher = nextVoucherCode(
        member.id_member,
        dataset.vip_vouchers.map((v) => v.kode_voucher)
      );
      const tgl_terbit = getLocalDateOffset(0);

      if (mode === 'supabase' && supabase) {
        const { data, error: err } = await supabase
          .from('vip_vouchers')
          .insert({
            pelanggan_id: member.id,
            kode_voucher,
            status: 'Aktif',
            tgl_terbit,
          })
          .select('*')
          .single();
        if (err || !data) throw new Error(err?.message ?? 'Gagal menerbitkan E-Voucher.');
        await refreshAll();
        return data as VipVoucher;
      }

      const created: VipVoucher = {
        id: createLocalId(),
        pelanggan_id: member.id,
        kode_voucher,
        status: 'Aktif',
        tgl_terbit,
        used_reservasi_id: null,
      };
      setDataset((prev) => ({ ...prev, vip_vouchers: [...prev.vip_vouchers, created] }));
      return created;
    },
    [dataset.vip_vouchers, mode, refreshAll]
  );

  // ---------------- Modul 6: Survei Kepuasan (CSAT) ----------------
  const submitSurveiCsat = useCallback(
    async (input: {
      reservasi_id: string;
      pelanggan_id: string;
      skor_csat: number;
      komentar: string;
    }) => {
      if (input.skor_csat < 1 || input.skor_csat > 5) {
        throw new Error('Skor CSAT harus antara 1 sampai 5 bintang.');
      }
      const alreadyRated = dataset.survei_kepuasan.some(
        (s) => s.reservasi_id === input.reservasi_id
      );
      if (alreadyRated) {
        throw new Error('Reservasi ini sudah memiliki penilaian survei CSAT.');
      }

      const komentar = input.komentar.trim() || null;

      if (mode === 'supabase' && supabase) {
        const { error: err } = await supabase.from('survei_kepuasan').insert({
          reservasi_id: input.reservasi_id,
          pelanggan_id: input.pelanggan_id,
          skor_csat: input.skor_csat,
          komentar,
        });
        if (err) throw new Error(err.message);
        await refreshAll();
        return;
      }

      const created: SurveiKepuasan = {
        id: createLocalId(),
        reservasi_id: input.reservasi_id,
        pelanggan_id: input.pelanggan_id,
        skor_csat: input.skor_csat,
        komentar,
        created_at: new Date().toISOString(),
      };
      setDataset((prev) => ({
        ...prev,
        survei_kepuasan: [...prev.survei_kepuasan, created],
      }));
    },
    [dataset.survei_kepuasan, mode, refreshAll]
  );

  // ---------------- Modul 8: Pengaturan Sistem ----------------
  const updateSettings = useCallback(
    async (input: Omit<Settings, 'id' | 'updated_at'>) => {
      const payload = {
        ...input,
        id: 1,
        updated_at: new Date().toISOString(),
      };
      if (mode === 'supabase' && supabase) {
        const { error: err } = await supabase
          .from('settings')
          .upsert(payload, { onConflict: 'id' });
        if (err) throw new Error(err.message);
        await refreshAll();
        return;
      }
      setDataset((prev) => ({ ...prev, settings: payload }));
    },
    [mode, refreshAll]
  );

  return {
    dataset,
    loading,
    error,
    refreshAll,
    resetDemoData,
    savePelanggan,
    deletePelanggan,
    createReservasi,
    updateReservasiStatus,
    createTiket,
    replyTiket,
    resolveTiket,
    markPicNotified,
    saveWinbackTemplate,
    deleteWinbackTemplate,
    logWinbackSent,
    issueVipVoucher,
    submitSurveiCsat,
    updateSettings,
  };
}
