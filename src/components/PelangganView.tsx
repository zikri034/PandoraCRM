import React, { useEffect, useMemo, useState } from 'react';
import { Lock, Pencil, Search, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import type { Pelanggan, SegmenMember } from '../types/database';
import { formatHashPreview, hashWaSync } from '../lib/crypto';
import { isValidWa, normalizeWa } from '../lib/formatters';

interface PelangganViewProps {
  pelanggan: Pelanggan[];
  onSave: (
    input: {
      nama: string;
      no_wa?: string;
      segmen: SegmenMember;
      setuju_promo: boolean;
    },
    editingId?: string | null
  ) => Promise<Pelanggan>;
  onDelete: (id: string) => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const SEGMEN_OPTIONS: SegmenMember[] = ['Reguler', 'VIP', 'Ketua Komunitas'];

export const PelangganView: React.FC<PelangganViewProps> = ({
  pelanggan,
  onSave,
  onDelete,
  onToast,
}) => {
  const [nama, setNama] = useState('');
  const [noWa, setNoWa] = useState('');
  const [segmen, setSegmen] = useState<SegmenMember>('Reguler');
  const [setujuPromo, setSetujuPromo] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSegmen, setFilterSegmen] = useState<string>('');
  const [formMsg, setFormMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const t = window.setTimeout(() => setConfirmDeleteId(null), 3000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteId]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const cleanedWa = normalizeWa(searchQuery);
    const queryHash = isValidWa(cleanedWa) ? hashWaSync(cleanedWa) : null;
    return pelanggan
      .filter((p) => {
        const matchesQuery =
          !q ||
          p.nama.toLowerCase().includes(q) ||
          p.id_member.toLowerCase().includes(q) ||
          p.no_wa_masked.toLowerCase().includes(q) ||
          (queryHash !== null && p.no_wa_hash === queryHash);
        const matchesSegmen = !filterSegmen || p.segmen === filterSegmen;
        return matchesQuery && matchesSegmen;
      })
      .slice()
      .reverse();
  }, [pelanggan, searchQuery, filterSegmen]);

  const resetForm = () => {
    setNama('');
    setNoWa('');
    setSegmen('Reguler');
    setSetujuPromo(true);
    setEditingId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    setSaving(true);
    try {
      const saved = await onSave(
        { nama, no_wa: noWa, segmen, setuju_promo: setujuPromo },
        editingId
      );
      setHighlightId(saved.id);
      setFormMsg({
        text: editingId
          ? `Data member ${saved.id_member} berhasil diperbarui.`
          : `Member baru ${saved.id_member} (${saved.nama}) berhasil ditambahkan.`,
        ok: true,
      });
      onToast(editingId ? 'Data member diperbarui.' : `Member ${saved.id_member} tersimpan.`, 'success');
      resetForm();
    } catch (err) {
      setFormMsg({
        text: err instanceof Error ? err.message : 'Gagal menyimpan data member.',
        ok: false,
      });
    } finally {
      setSaving(false);
    }
  };

  const editingMember = useMemo(
    () => (editingId ? pelanggan.find((p) => p.id === editingId) ?? null : null),
    [pelanggan, editingId]
  );

  const handleEdit = (member: Pelanggan) => {
    setEditingId(member.id);
    setNama(member.nama);
    setNoWa('');
    setSegmen(member.segmen);
    setSetujuPromo(member.setuju_promo);
    setFormMsg(null);
  };

  const handleDelete = async (member: Pelanggan) => {
    if (confirmDeleteId !== member.id) {
      setConfirmDeleteId(member.id);
      return;
    }
    setConfirmDeleteId(null);
    try {
      await onDelete(member.id);
      if (editingId === member.id) resetForm();
      onToast(`Member ${member.id_member} (${member.nama}) dihapus.`, 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus member.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold tracking-tight">Data Pelanggan &amp; ID Member</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Modul WO1 — ID Member otomatis (<span className="font-mono">PDR-XXX</span>), validasi WA
          awalan <span className="font-mono">62</span>, hashing satu arah{' '}
          <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">SHA-256</span>{' '}
          (zero plaintext di database), dan persetujuan promo sesuai UU PDP.
        </p>
      </div>

      {/* Form Tambah / Ubah */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Nama panggilan
            </label>
            <input
              type="text"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Contoh: Bima"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {editingMember ? 'No WhatsApp Baru (opsional)' : 'No WhatsApp (62...)'}
            </label>
            <input
              type="text"
              value={noWa}
              onChange={(e) => setNoWa(e.target.value)}
              placeholder={
                editingMember
                  ? `Biarkan kosong (${editingMember.no_wa_masked})`
                  : '6281234567890'
              }
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Segmen
            </label>
            <select
              value={segmen}
              onChange={(e) => setSegmen(e.target.value as SegmenMember)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {SEGMEN_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Setuju promo (UU PDP)
            </label>
            <select
              value={setujuPromo ? '1' : '0'}
              onChange={(e) => setSetujuPromo(e.target.value === '1')}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="1">Ya (Opt-in)</option>
              <option value="0">Tidak</option>
            </select>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold py-2 px-3.5 text-sm transition"
            >
              <UserPlus className="w-4 h-4" />
              <span>{editingId ? 'Simpan' : 'Tambah Member'}</span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Batal Ubah"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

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

      {/* Tabel & Pencarian */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, ID member, atau masukkan No WA lengkap..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <select
              aria-label="Filter segmen"
              value={filterSegmen}
              onChange={(e) => setFilterSegmen(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">Semua Segmen</option>
              {SEGMEN_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>

            <span className="px-3 py-1.5 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 whitespace-nowrap">
              {filtered.length} dari {pelanggan.length} member
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60">
                <th className="py-2.5 px-3 font-semibold">ID Member</th>
                <th className="py-2.5 px-3 font-semibold">Nama</th>
                <th className="py-2.5 px-3 font-semibold">No WA (Masking &amp; Hash)</th>
                <th className="py-2.5 px-3 font-semibold">Segmen</th>
                <th className="py-2.5 px-3 font-semibold">Setuju Promo</th>
                <th className="py-2.5 px-3 font-semibold">Tgl Daftar</th>
                <th className="py-2.5 px-3 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((member) => (
                <tr
                  key={member.id}
                  className={
                    member.id === highlightId
                      ? 'bg-amber-50/70 dark:bg-amber-950/20'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }
                >
                  <td className="py-2.5 px-3 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {member.id_member}
                  </td>
                  <td className="py-2.5 px-3 font-medium">{member.nama}</td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                    <div>{member.no_wa_masked}</div>
                    <span
                      title={`SHA-256 Hash: ${member.no_wa_hash}`}
                      className="mt-0.5 inline-flex items-center gap-1 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-500 dark:text-slate-400"
                    >
                      <Lock className="w-2.5 h-2.5 text-teal-600 dark:text-teal-400" />
                      {formatHashPreview(member.no_wa_hash)}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                        member.segmen === 'VIP'
                          ? 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300'
                          : member.segmen === 'Ketua Komunitas'
                          ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {member.segmen}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                        member.setuju_promo
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {member.setuju_promo ? 'Ya' : 'Tidak'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-500 dark:text-slate-400">
                    {member.tgl_daftar}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => handleEdit(member)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      <Pencil className="w-3 h-3" />
                      Ubah
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(member)}
                      className={`inline-flex items-center gap-1 text-xs font-medium rounded-md px-2 py-0.5 transition ${
                        confirmDeleteId === member.id
                          ? 'bg-red-600 text-white'
                          : 'text-red-600 dark:text-red-400 hover:underline'
                      }`}
                    >
                      <Trash2 className="w-3 h-3" />
                      {confirmDeleteId === member.id ? 'Yakin Hapus?' : 'Hapus'}
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                    Tidak ada member yang cocok dengan filter pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
          Nomor WA di-hash satu arah dengan SHA-256 (zero plaintext di database) dan hanya versi tersamarkan yang ditampilkan (UU PDP).
        </p>
      </div>
    </div>
  );
};
