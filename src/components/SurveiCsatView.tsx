import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquareHeart, Send, Star } from 'lucide-react';
import type { Pelanggan, Reservasi, SurveiKepuasan } from '../types/database';
import { formatDateTimeId, formatDecimalId } from '../lib/formatters';

interface SurveiCsatViewProps {
  pelanggan: Pelanggan[];
  reservasi: Reservasi[];
  survei: SurveiKepuasan[];
  preselectedReservasiId?: string | null;
  onSubmitSurvey: (input: {
    reservasi_id: string;
    pelanggan_id: string;
    skor_csat: number;
    komentar: string;
  }) => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Sangat Kecewa',
  2: 'Kurang Puas',
  3: 'Cukup',
  4: 'Puas',
  5: 'Sangat Puas',
};

export const SurveiCsatView: React.FC<SurveiCsatViewProps> = ({
  pelanggan,
  reservasi,
  survei,
  preselectedReservasiId,
  onSubmitSurvey,
  onToast,
}) => {
  const memberMap = useMemo(() => new Map(pelanggan.map((p) => [p.id, p])), [pelanggan]);
  const resMap = useMemo(() => new Map(reservasi.map((r) => [r.id, r])), [reservasi]);
  const ratedResIds = useMemo(() => new Set(survei.map((s) => s.reservasi_id)), [survei]);

  const unratedCompleted = useMemo(
    () =>
      reservasi
        .filter((r) => r.status === 'Selesai' && !ratedResIds.has(r.id))
        .slice()
        .reverse(),
    [reservasi, ratedResIds]
  );

  const [selectedResId, setSelectedResId] = useState<string>('');
  const [skor, setSkor] = useState<number>(5);
  const [komentar, setKomentar] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (preselectedReservasiId && unratedCompleted.some((r) => r.id === preselectedReservasiId)) {
      setSelectedResId(preselectedReservasiId);
    } else if (!unratedCompleted.some((r) => r.id === selectedResId)) {
      setSelectedResId(unratedCompleted[0]?.id ?? '');
    }
  }, [preselectedReservasiId, unratedCompleted, selectedResId]);

  const stats = useMemo(() => {
    const total = survei.length;
    const avg = total > 0 ? survei.reduce((s, x) => s + x.skor_csat, 0) / total : null;
    const satisfied = survei.filter((x) => x.skor_csat >= 4).length;
    const satisfiedPct = total > 0 ? Math.round((satisfied / total) * 100) : null;
    const dist = [5, 4, 3, 2, 1].map((star) => {
      const count = survei.filter((x) => x.skor_csat === star).length;
      return {
        star,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
      };
    });
    return { total, avg, satisfiedPct, dist };
  }, [survei]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetRes = resMap.get(selectedResId);
    if (!targetRes) {
      onToast('Pilih reservasi berstatus Selesai terlebih dahulu.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitSurvey({
        reservasi_id: targetRes.id,
        pelanggan_id: targetRes.pelanggan_id,
        skor_csat: skor,
        komentar,
      });
      setKomentar('');
      setSkor(5);
      onToast(`Survei CSAT untuk ${targetRes.id_reservasi} berhasil disimpan.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan survei CSAT.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold tracking-tight">Survei Kepuasan Pasca-Main (CSAT)</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Tindak Lanjut 13.3 #2 — Penilaian bintang 1–5 per reservasi selesai (maksimal 1 survei
          per reservasi) yang otomatis terhitung ke KPI ke-7 di Dashboard.
        </p>
      </div>

      {/* Ringkasan CSAT */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1">
          <span className="text-xs text-slate-500 dark:text-slate-400">Rata-rata Skor CSAT</span>
          <p className="text-3xl font-bold text-indigo-600 dark:text-indigo-400">
            {stats.avg !== null ? `${formatDecimalId(stats.avg, 2)} / 5` : '-'}
          </p>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Target: ≥ 4,20 / 5
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1">
          <span className="text-xs text-slate-500 dark:text-slate-400">Total Responden &amp; Puas</span>
          <p className="text-3xl font-bold text-emerald-700 dark:text-emerald-400">
            {stats.total}
            {stats.satisfiedPct !== null && (
              <span className="ml-2 text-sm font-semibold">({stats.satisfiedPct}% skor 4–5)</span>
            )}
          </p>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {unratedCompleted.length} sesi selesai belum dinilai
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1.5">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Distribusi Bintang
          </span>
          {stats.dist.map((row) => (
            <div key={row.star} className="flex items-center gap-2 text-xs">
              <span className="w-8 font-mono text-slate-600 dark:text-slate-300">{row.star}★</span>
              <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-amber-400 rounded-full"
                  style={{ width: `${row.pct}%` }}
                />
              </div>
              <span className="w-6 text-right font-mono text-slate-500">{row.count}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Form Input CSAT */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4"
      >
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <MessageSquareHeart className="w-4 h-4 text-indigo-600" />
          Catat Penilaian Pasca-Main
        </h3>

        {unratedCompleted.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Seluruh reservasi berstatus <span className="font-semibold">Selesai</span> sudah memiliki
            penilaian CSAT. Selesaikan reservasi baru di menu Reservasi &amp; Billing untuk menambah survei.
          </p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Pilih Reservasi Selesai
              </label>
              <select
                value={selectedResId}
                onChange={(e) => setSelectedResId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {unratedCompleted.map((r) => {
                  const member = memberMap.get(r.pelanggan_id);
                  return (
                    <option key={r.id} value={r.id}>
                      {r.id_reservasi} · {member?.nama ?? '-'} (Unit {r.unit}, {r.tanggal})
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Skor Kepuasan (1–5 Bintang)
              </label>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setSkor(val)}
                    aria-label={`Skor ${val} bintang`}
                    className={`p-2 rounded-xl border transition ${
                      val <= skor
                        ? 'border-amber-300 bg-amber-50 text-amber-500 dark:bg-amber-950/50 dark:border-amber-700'
                        : 'border-slate-200 dark:border-slate-700 text-slate-300 dark:text-slate-600'
                    }`}
                  >
                    <Star className={`w-5 h-5 ${val <= skor ? 'fill-amber-400' : ''}`} />
                  </button>
                ))}
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300 ml-1">
                  {skor}/5 · {RATING_LABELS[skor]}
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Komentar Pelanggan (opsional)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={komentar}
                    onChange={(e) => setKomentar(e.target.value)}
                    placeholder="Masukan kualitas unit, stik, atau kasir..."
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold px-4 py-2 text-sm transition"
                  >
                    <Send className="w-4 h-4" />
                    Kirim
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </form>

      {/* Daftar Komentar Terbaru */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-semibold">Ulasan Terbaru ({survei.length})</h3>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {survei
            .slice()
            .reverse()
            .map((item) => {
              const member = memberMap.get(item.pelanggan_id);
              const res = resMap.get(item.reservasi_id);
              return (
                <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm">{member?.nama ?? '-'}</span>
                      <span className="font-mono text-xs text-indigo-600 dark:text-indigo-400">
                        {res?.id_reservasi ?? '-'}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-amber-500">
                        {Array.from({ length: 5 }, (_, idx) => (
                          <Star
                            key={idx}
                            className={`w-3.5 h-3.5 ${
                              idx < item.skor_csat ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                            }`}
                          />
                        ))}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {item.komentar || <span className="italic text-slate-400">Tanpa komentar</span>}
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400 whitespace-nowrap">
                    {formatDateTimeId(item.created_at)}
                  </span>
                </div>
              );
            })}
          {survei.length === 0 && (
            <p className="py-6 text-center text-xs text-slate-500">Belum ada survei CSAT masuk.</p>
          )}
        </div>
      </div>
    </div>
  );
};
