import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCheck,
  CheckCircle2,
  MessageSquarePlus,
  Send,
  Zap,
} from 'lucide-react';
import type {
  KanalTiket,
  KategoriTiket,
  Pelanggan,
  PicTiket,
  Settings,
  TiketKeluhan,
} from '../types/database';
import { autoPicForCategory, getTicketSlaStatus } from '../lib/crmLogic';
import { hashWaSync } from '../lib/crypto';
import {
  buildPicNotifMessage,
  formatDateTimeId,
  isValidWa,
  normalizeWa,
} from '../lib/formatters';

interface KeluhanViewProps {
  pelanggan: Pelanggan[];
  tiket: TiketKeluhan[];
  settings: Settings;
  overdueCount: number;
  now: Date;
  onCreateTiket: (input: {
    pelanggan_id: string | null;
    kategori: KategoriTiket;
    kanal: KanalTiket;
    pic: PicTiket;
    isi: string;
  }) => Promise<TiketKeluhan>;
  onReplyTiket: (id: string) => Promise<void>;
  onResolveTiket: (id: string, isFcr?: boolean) => Promise<void>;
  onMarkPicNotified: (id: string) => Promise<void>;
  onPushLocalAlert: (tiket: TiketKeluhan) => void;
  isPreviewMode: boolean;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const KATEGORI_OPTIONS: KategoriTiket[] = ['Billing', 'Antrean', 'Perangkat', 'Lainnya'];
const KANAL_OPTIONS: KanalTiket[] = ['WA', 'Lisan', 'Instagram'];
const PIC_OPTIONS: PicTiket[] = ['Kasir', 'Admin', 'Teknisi'];

export const KeluhanView: React.FC<KeluhanViewProps> = ({
  pelanggan,
  tiket,
  settings,
  overdueCount,
  now,
  onCreateTiket,
  onReplyTiket,
  onResolveTiket,
  onMarkPicNotified,
  onPushLocalAlert,
  isPreviewMode,
  onToast,
}) => {
  const [waInput, setWaInput] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [kategori, setKategori] = useState<KategoriTiket>('Billing');
  const [kanal, setKanal] = useState<KanalTiket>('WA');
  const [pic, setPic] = useState<PicTiket>('Kasir');
  const [isi, setIsi] = useState('');
  const [formMsg, setFormMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  const memberMap = useMemo(() => new Map(pelanggan.map((p) => [p.id, p])), [pelanggan]);

  const counts = useMemo(() => {
    return {
      baru: tiket.filter((t) => t.status === 'Baru').length,
      diproses: tiket.filter((t) => t.status === 'Diproses').length,
      selesai: tiket.filter((t) => t.status === 'Selesai').length,
      fcr: tiket.filter((t) => t.is_fcr).length,
    };
  }, [tiket]);

  const handleWaChange = (val: string) => {
    setWaInput(val);
    const cleaned = normalizeWa(val);
    if (!cleaned || !isValidWa(cleaned)) {
      if (!cleaned) setSelectedMemberId('');
      return;
    }
    const targetHash = hashWaSync(cleaned);
    const found = pelanggan.find((p) => p.no_wa_hash === targetHash);
    setSelectedMemberId(found ? found.id : '');
  };

  const handleKategoriChange = (nextKat: KategoriTiket) => {
    setKategori(nextKat);
    setPic(autoPicForCategory(nextKat));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    if (waInput.trim() && !selectedMemberId) {
      setFormMsg({
        text: 'No WA member tidak ditemukan; kosongkan kolom WA bila laporan anonim.',
        ok: false,
      });
      return;
    }

    setSaving(true);
    try {
      const created = await onCreateTiket({
        pelanggan_id: selectedMemberId || null,
        kategori,
        kanal,
        pic,
        isi,
      });
      if (isPreviewMode) {
        onPushLocalAlert(created);
      }
      setIsi('');
      setWaInput('');
      setSelectedMemberId('');
      setFormMsg({
        text: `Tiket ${created.no_tiket} dicatat (PIC: ${created.pic}). Notifikasi Realtime aktif.`,
        ok: true,
      });
      onToast(`Tiket ${created.no_tiket} masuk ke antrean ${created.pic}.`, 'success');
    } catch (err) {
      setFormMsg({
        text: err instanceof Error ? err.message : 'Gagal mencatat tiket keluhan.',
        ok: false,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleNotifPicWa = async (t: TiketKeluhan) => {
    const member = t.pelanggan_id ? memberMap.get(t.pelanggan_id) : undefined;
    const message = buildPicNotifMessage(t, member?.nama);
    try {
      await onMarkPicNotified(t.id);
      window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
      onToast(`Notifikasi WA untuk PIC ${t.pic} (${t.no_tiket}) dibuka.`, 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal update status notif PIC.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold tracking-tight">Keluhan &amp; Tiket (SLA &amp; FCR)</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Modul WT1 — Auto-PIC, notifikasi Realtime PIC, SLA respon ≤ {settings.sla_respon_menit} mnt,
          SLA selesai ≤ {settings.sla_selesai_jam} jam, dan penyelesaian langsung kontak pertama (FCR).
        </p>
      </div>

      {/* Banner SLA Kuning */}
      {overdueCount > 0 && (
        <div
          role="status"
          className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-4 py-3 flex items-center gap-3 text-amber-900 dark:text-amber-200 shadow-sm"
        >
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
          <p className="text-sm font-semibold">
            {overdueCount} tiket melewati SLA — segera balas atau selesaikan
          </p>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Tiket Baru</span>
          <p className="text-2xl font-bold text-red-700 dark:text-red-400 mt-0.5">{counts.baru}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Diproses</span>
          <p className="text-2xl font-bold text-amber-700 dark:text-amber-400 mt-0.5">
            {counts.diproses}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Selesai</span>
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
            {counts.selesai}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Selesai FCR</span>
          <p className="text-2xl font-bold text-teal-700 dark:text-teal-400 mt-0.5">{counts.fcr}</p>
        </div>
      </div>

      {/* Form Catat Tiket */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              No WA Member (opsional, hash)
            </label>
            <input
              type="text"
              value={waInput}
              onChange={(e) => handleWaChange(e.target.value)}
              placeholder="62812... / kosong = anonim"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Kategori
            </label>
            <select
              value={kategori}
              onChange={(e) => handleKategoriChange(e.target.value as KategoriTiket)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {KATEGORI_OPTIONS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Kanal
            </label>
            <select
              value={kanal}
              onChange={(e) => setKanal(e.target.value as KanalTiket)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {KANAL_OPTIONS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              PIC (Otomatis)
            </label>
            <select
              value={pic}
              onChange={(e) => setPic(e.target.value as PicTiket)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {PIC_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2 flex gap-2 items-end">
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Isi Keluhan
              </label>
              <input
                type="text"
                value={isi}
                onChange={(e) => setIsi(e.target.value)}
                placeholder="Tuliskan detail keluhan pelanggan..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold py-2 px-4 text-sm whitespace-nowrap transition"
            >
              <MessageSquarePlus className="w-4 h-4" />
              Catat Tiket
            </button>
          </div>
        </div>

        {selectedMemberId && (
          <p className="text-xs text-teal-700 dark:text-teal-400">
            Member terdeteksi: <b>{memberMap.get(selectedMemberId)?.nama}</b> (
            {memberMap.get(selectedMemberId)?.id_member})
          </p>
        )}

        {formMsg && (
          <p
            className={`text-xs font-medium ${
              formMsg.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
            }`}
          >
            {formMsg.text}
          </p>
        )}
      </form>

      {/* Tabel Tiket */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60">
                <th className="py-2.5 px-3 font-semibold">No Tiket</th>
                <th className="py-2.5 px-3 font-semibold">Member</th>
                <th className="py-2.5 px-3 font-semibold">Kategori</th>
                <th className="py-2.5 px-3 font-semibold">Isi Keluhan</th>
                <th className="py-2.5 px-3 font-semibold">PIC</th>
                <th className="py-2.5 px-3 font-semibold">Masuk &amp; Respon</th>
                <th className="py-2.5 px-3 font-semibold">Status &amp; SLA</th>
                <th className="py-2.5 px-3 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {tiket
                .slice()
                .reverse()
                .map((t) => {
                  const member = t.pelanggan_id ? memberMap.get(t.pelanggan_id) : undefined;
                  const sla = getTicketSlaStatus(t, settings, now);

                  return (
                    <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                        {t.no_tiket}
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        {member ? (
                          <span>
                            <b>{member.nama}</b>
                            <span className="block font-mono text-[11px] text-slate-400">
                              {member.id_member}
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-400">Anonim</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                        {t.kategori} ({t.kanal})
                      </td>
                      <td className="py-2.5 px-3 text-xs max-w-xs">{t.isi}</td>
                      <td className="py-2.5 px-3 text-xs font-medium">{t.pic}</td>
                      <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                        <span>{formatDateTimeId(t.waktu_masuk)}</span>
                        <span className="block text-[11px] text-slate-500">
                          Balas: {sla.responseMinutes !== null ? `${sla.responseMinutes} mnt` : '-'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 space-y-1">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                            t.status === 'Selesai'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : t.status === 'Diproses'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                          }`}
                        >
                          {t.status}
                        </span>
                        {sla.label && (
                          <span className="block w-fit px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-600 text-white">
                            {sla.label}
                          </span>
                        )}
                        {t.is_fcr && (
                          <span className="block w-fit px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                            FCR ✓
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                        {t.status === 'Baru' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onReplyTiket(t.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2.5 py-1 text-xs font-medium"
                            >
                              <Send className="w-3 h-3" />
                              Balas
                            </button>
                            <button
                              type="button"
                              onClick={() => onResolveTiket(t.id, true)}
                              className="inline-flex items-center gap-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 px-2.5 py-1 text-xs font-medium"
                              title="Tuntaskan langsung pada kontak pertama (FCR)"
                            >
                              <Zap className="w-3 h-3" />
                              Selesai langsung
                            </button>
                          </>
                        )}

                        {t.status === 'Diproses' && (
                          <button
                            type="button"
                            onClick={() => onResolveTiket(t.id, false)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 text-xs font-medium"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Selesaikan
                          </button>
                        )}

                        {t.status !== 'Selesai' && (
                          <button
                            type="button"
                            onClick={() => handleNotifPicWa(t)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition ${
                              t.pic_notified
                                ? 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                : 'border-amber-300 bg-amber-50 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200'
                            }`}
                            title="Kirim detail tiket ke PIC lewat WhatsApp"
                          >
                            {t.pic_notified ? (
                              <CheckCheck className="w-3 h-3 text-teal-600" />
                            ) : (
                              <BellRing className="w-3 h-3" />
                            )}
                            Notif PIC via WA
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              {tiket.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                    Belum ada tiket keluhan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
