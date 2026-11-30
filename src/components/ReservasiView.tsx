import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  ClipboardCopy,
  MessageCircle,
  Star,
  Ticket,
  XCircle,
} from 'lucide-react';
import type {
  Pelanggan,
  Reservasi,
  Settings,
  StatusReservasi,
  SurveiKepuasan,
  VipVoucher,
} from '../types/database';
import { calculateBilling } from '../lib/crmLogic';
import { hashWaSync } from '../lib/crypto';
import {
  buildWaNote,
  buildWaUrl,
  formatRupiah,
  formatTimeShort,
  getLocalDateOffset,
  isValidWa,
  normalizeWa,
} from '../lib/formatters';

interface ReservasiViewProps {
  pelanggan: Pelanggan[];
  reservasi: Reservasi[];
  vipVouchers: VipVoucher[];
  survei: SurveiKepuasan[];
  settings: Settings;
  onCreateReservasi: (input: {
    pelanggan_id: string;
    unit: number;
    tanggal: string;
    jam_mulai: string;
    durasi_jam: number;
    voucher_id?: string | null;
  }) => Promise<Reservasi>;
  onUpdateStatus: (id: string, status: StatusReservasi) => Promise<void>;
  onOpenSurveyForReservasi: (reservasiId: string) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const ReservasiView: React.FC<ReservasiViewProps> = ({
  pelanggan,
  reservasi,
  vipVouchers,
  survei,
  settings,
  onCreateReservasi,
  onUpdateStatus,
  onOpenSurveyForReservasi,
  onToast,
}) => {
  const [waSearch, setWaSearch] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [unit, setUnit] = useState(1);
  const [tanggal, setTanggal] = useState(() => getLocalDateOffset(0));
  const [jamMulai, setJamMulai] = useState('14:00');
  const [durasiJam, setDurasiJam] = useState(2);
  const [useVoucher, setUseVoucher] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [formMsg, setFormMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  useEffect(() => {
    if (unit > settings.jumlah_unit) {
      setUnit(1);
    }
  }, [settings.jumlah_unit, unit]);

  const memberMap = useMemo(() => new Map(pelanggan.map((p) => [p.id, p])), [pelanggan]);
  const ratedResIds = useMemo(() => new Set(survei.map((s) => s.reservasi_id)), [survei]);
  const voucherByResId = useMemo(
    () =>
      new Map(
        vipVouchers
          .filter((v) => v.used_reservasi_id)
          .map((v) => [v.used_reservasi_id!, v.kode_voucher])
      ),
    [vipVouchers]
  );

  const selectedMember = useMemo(
    () => pelanggan.find((p) => p.id === selectedMemberId) ?? null,
    [pelanggan, selectedMemberId]
  );

  const activeVoucherForMember = useMemo(
    () =>
      selectedMember
        ? vipVouchers.find((v) => v.pelanggan_id === selectedMember.id && v.status === 'Aktif') ??
          null
        : null,
    [selectedMember, vipVouchers]
  );

  const billing = useMemo(
    () =>
      calculateBilling(
        durasiJam,
        settings.tarif_per_jam,
        Boolean(useVoucher && activeVoucherForMember)
      ),
    [durasiJam, settings.tarif_per_jam, useVoucher, activeVoucherForMember]
  );

  const handleWaInput = (val: string) => {
    setWaSearch(val);
    const cleaned = normalizeWa(val);
    if (!cleaned || !isValidWa(cleaned)) {
      if (!cleaned) setSelectedMemberId('');
      setUseVoucher(false);
      return;
    }
    const targetHash = hashWaSync(cleaned);
    const found = pelanggan.find((p) => p.no_wa_hash === targetHash);
    setSelectedMemberId(found ? found.id : '');
    if (!found) setUseVoucher(false);
  };

  const handleMemberSelect = (memberId: string) => {
    setSelectedMemberId(memberId);
    setWaSearch('');
    setUseVoucher(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    if (!selectedMember) {
      setFormMsg({
        text: 'Member belum terdaftar. Daftarkan terlebih dahulu di menu Pelanggan atau pilih dari dropdown.',
        ok: false,
      });
      return;
    }
    setSaving(true);
    try {
      const created = await onCreateReservasi({
        pelanggan_id: selectedMember.id,
        unit,
        tanggal,
        jam_mulai: jamMulai,
        durasi_jam: durasiJam,
        voucher_id: useVoucher && activeVoucherForMember ? activeVoucherForMember.id : null,
      });
      setHighlightId(created.id);
      setUseVoucher(false);
      setFormMsg({
        text: `Reservasi ${created.id_reservasi} tersimpan. Total ${formatRupiah(created.total_rp)}.`,
        ok: true,
      });
      onToast(`Reservasi ${created.id_reservasi} berhasil dibuat.`, 'success');
    } catch (err) {
      setFormMsg({
        text: err instanceof Error ? err.message : 'Gagal menyimpan reservasi.',
        ok: false,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyNote = async (res: Reservasi) => {
    const member = memberMap.get(res.pelanggan_id);
    const note = buildWaNote({
      reservasi: res,
      memberNama: member?.nama ?? 'Member',
      kodeVoucher: voucherByResId.get(res.id) ?? null,
    });
    try {
      await navigator.clipboard.writeText(note);
      onToast(`Nota ${res.id_reservasi} disalin ke clipboard.`, 'success');
    } catch {
      onToast('Clipboard tidak diizinkan browser. Gunakan tombol Kirim WA.', 'info');
    }
  };

  const handleSendWaNote = (res: Reservasi) => {
    const member = memberMap.get(res.pelanggan_id);
    if (!member) {
      onToast('Data member tidak ditemukan untuk mengirim WA.', 'error');
      return;
    }
    const note = buildWaNote({
      reservasi: res,
      memberNama: member.nama,
      kodeVoucher: voucherByResId.get(res.id) ?? null,
    });
    window.open(buildWaUrl(note), '_blank', 'noopener,noreferrer');
    onToast('WhatsApp dibuka dengan nota terisi. Pilih kontak tujuan di WA.', 'info');
  };

  const filteredList = useMemo(
    () =>
      reservasi
        .filter((r) => !statusFilter || r.status === statusFilter)
        .slice()
        .reverse(),
    [reservasi, statusFilter]
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold tracking-tight">Reservasi Slot &amp; Billing</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Modul WO2 — Deteksi bentrok jadwal otomatis, tarif aktif{' '}
          <span className="font-semibold text-indigo-600 dark:text-indigo-400">
            {formatRupiah(settings.tarif_per_jam)}/jam
          </span>{' '}
          ({settings.jumlah_unit} unit PS), penukaran E-Voucher VIP, serta salin/kirim nota WA.
        </p>
      </div>

      {/* Form Reservasi */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Cari No WA Member (Hash SHA-256)
            </label>
            <input
              type="text"
              value={waSearch}
              onChange={(e) => handleWaInput(e.target.value)}
              placeholder={selectedMember ? selectedMember.no_wa_masked : 'Ketik lengkap 62812...'}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Atau Pilih Member
            </label>
            <select
              value={selectedMemberId}
              onChange={(e) => handleMemberSelect(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">-- Pilih Member --</option>
              {pelanggan.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id_member} · {m.nama} ({m.segmen})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Unit PS
            </label>
            <select
              value={unit}
              onChange={(e) => setUnit(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {Array.from({ length: settings.jumlah_unit }, (_, i) => i + 1).map((u) => (
                <option key={u} value={u}>
                  Unit {u}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Durasi (jam)
            </label>
            <input
              type="number"
              min={1}
              max={12}
              value={durasiJam}
              onChange={(e) => setDurasiJam(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Tanggal
            </label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Jam Mulai
            </label>
            <input
              type="time"
              value={jamMulai}
              onChange={(e) => setJamMulai(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="lg:col-span-2 flex flex-col justify-end">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2 flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">Total Tagihan</span>
              <span className="text-base font-bold text-indigo-600 dark:text-indigo-400">
                {formatRupiah(billing.total_rp)}
              </span>
            </div>
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold py-2.5 px-4 text-sm transition"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>Simpan</span>
            </button>
          </div>
        </div>

        {/* Status Member & Penukaran E-Voucher VIP */}
        {selectedMember && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5 text-xs">
            <div>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {selectedMember.id_member} · {selectedMember.nama}
              </span>
              <span className="ml-2 px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                {selectedMember.segmen}
              </span>
            </div>

            {activeVoucherForMember ? (
              <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 px-3 py-1.5 rounded-lg">
                <input
                  type="checkbox"
                  checked={useVoucher}
                  onChange={(e) => setUseVoucher(e.target.checked)}
                  className="rounded border-teal-400 text-teal-600 focus:ring-teal-500"
                />
                <Ticket className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>
                  Gunakan E-Voucher 1 Jam ({activeVoucherForMember.kode_voucher}) — Potong{' '}
                  {formatRupiah(settings.tarif_per_jam)}
                </span>
              </label>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">
                Tidak ada E-Voucher VIP aktif
              </span>
            )}
          </div>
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

      {/* Tabel Reservasi */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">Daftar Reservasi ({filteredList.length})</h3>
          <div className="flex gap-1.5">
            {['', 'Dipesan', 'Selesai', 'Batal'].map((st) => (
              <button
                key={st || 'all'}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                  statusFilter === st
                    ? 'bg-indigo-600 border-indigo-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {st || 'Semua'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60">
                <th className="py-2.5 px-3 font-semibold">ID</th>
                <th className="py-2.5 px-3 font-semibold">Member</th>
                <th className="py-2.5 px-3 font-semibold">Unit</th>
                <th className="py-2.5 px-3 font-semibold">Jadwal</th>
                <th className="py-2.5 px-3 font-semibold">Durasi</th>
                <th className="py-2.5 px-3 font-semibold">Total</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 font-semibold text-right">Aksi &amp; Nota</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredList.map((r) => {
                const member = memberMap.get(r.pelanggan_id);
                const hasSurvey = ratedResIds.has(r.id);
                return (
                  <tr
                    key={r.id}
                    className={
                      r.id === highlightId
                        ? 'bg-amber-50/70 dark:bg-amber-950/20'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }
                  >
                    <td className="py-2.5 px-3 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {r.id_reservasi}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-medium">{member?.nama ?? '-'}</span>
                      <span className="block text-[11px] font-mono text-slate-400">
                        {member?.id_member ?? ''}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-xs">Unit {r.unit}</td>
                    <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                      {r.tanggal} · {formatTimeShort(r.jam_mulai)}
                    </td>
                    <td className="py-2.5 px-3 text-xs">{r.durasi_jam} jam</td>
                    <td className="py-2.5 px-3 text-xs font-semibold">
                      {formatRupiah(r.total_rp)}
                      {r.voucher_dipakai && (
                        <span className="block text-[11px] font-normal text-teal-600 dark:text-teal-400">
                          Diskon VIP -{formatRupiah(r.diskon_rp)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                          r.status === 'Selesai'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : r.status === 'Dipesan'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                      {r.status === 'Dipesan' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(r.id, 'Selesai')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 px-2 py-1 text-xs font-medium"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Selesai
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(r.id, 'Batal')}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-950/50 dark:hover:bg-red-900/60 text-red-700 dark:text-red-300 px-2 py-1 text-xs font-medium"
                          >
                            <XCircle className="w-3 h-3" />
                            Batal
                          </button>
                        </>
                      )}

                      {r.status === 'Selesai' && !hasSurvey && (
                        <button
                          type="button"
                          onClick={() => onOpenSurveyForReservasi(r.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 px-2 py-1 text-xs font-medium"
                          title="Isi Survei Kepuasan CSAT"
                        >
                          <Star className="w-3 h-3" />
                          CSAT
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleCopyNote(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200"
                        title="Salin Nota ke Clipboard"
                      >
                        <ClipboardCopy className="w-3 h-3" />
                        Salin Nota
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSendWaNote(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 px-2 py-1 text-xs font-medium"
                        title="Kirim Nota via WhatsApp"
                      >
                        <MessageCircle className="w-3 h-3" />
                        Kirim WA
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredList.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                    Belum ada data reservasi.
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
