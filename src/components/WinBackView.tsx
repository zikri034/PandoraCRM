import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Pelanggan,
  Reservasi,
  Settings,
  WinbackLog,
  WinbackTemplate,
} from '../types/database';
import { getPassiveMembers, getWinbackConversionStats } from '../lib/crmLogic';
import { formatHashPreview } from '../lib/crypto';
import {
  buildWaUrl,
  formatDateTimeId,
  getLocalDateOffset,
} from '../lib/formatters';

interface WinBackViewProps {
  pelanggan: Pelanggan[];
  reservasi: Reservasi[];
  templates: WinbackTemplate[];
  logs: WinbackLog[];
  settings: Settings;
  now: Date;
  onSaveTemplate: (
    input: { nama_template: string; isi_pesan: string; is_default?: boolean },
    editingId?: string | null
  ) => Promise<void>;
  onDeleteTemplate: (id: string) => Promise<void>;
  onLogWinbackSent: (pelangganId: string, templateId: string | null) => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const WinBackView: React.FC<WinBackViewProps> = ({
  pelanggan,
  reservasi,
  templates,
  logs,
  settings,
  now,
  onSaveTemplate,
  onDeleteTemplate,
  onLogWinbackSent,
  onToast,
}) => {
  const defaultTemplate = useMemo(
    () => templates.find((t) => t.is_default) ?? templates[0] ?? null,
    [templates]
  );

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    defaultTemplate?.id ?? ''
  );
  const [showTplEditor, setShowTplEditor] = useState(false);
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [tplDefault, setTplDefault] = useState(false);
  const [confirmDeleteTplId, setConfirmDeleteTplId] = useState<string | null>(null);
  const [savingTpl, setSavingTpl] = useState(false);

  useEffect(() => {
    if (!templates.some((t) => t.id === selectedTemplateId)) {
      setSelectedTemplateId(defaultTemplate?.id ?? '');
    }
  }, [templates, selectedTemplateId, defaultTemplate]);

  useEffect(() => {
    if (!confirmDeleteTplId) return;
    const t = window.setTimeout(() => setConfirmDeleteTplId(null), 3000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteTplId]);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) ?? defaultTemplate,
    [templates, selectedTemplateId, defaultTemplate]
  );

  const todayStr = getLocalDateOffset(0, now);
  const passiveRows = useMemo(
    () => getPassiveMembers(pelanggan, reservasi, logs, settings, todayStr),
    [pelanggan, reservasi, logs, settings, todayStr]
  );

  const convStats = useMemo(
    () => getWinbackConversionStats(pelanggan, reservasi, logs),
    [pelanggan, reservasi, logs]
  );

  const openNewTemplateForm = () => {
    setEditingTplId(null);
    setTplName('');
    setTplBody('Halo {nama}, yuk main PS5 lagi di Pandora! Ada promo spesial minggu ini.');
    setTplDefault(false);
    setShowTplEditor(true);
  };

  const openEditTemplateForm = (tpl: WinbackTemplate) => {
    setEditingTplId(tpl.id);
    setTplName(tpl.nama_template);
    setTplBody(tpl.isi_pesan);
    setTplDefault(tpl.is_default);
    setShowTplEditor(true);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTpl(true);
    try {
      await onSaveTemplate(
        { nama_template: tplName, isi_pesan: tplBody, is_default: tplDefault },
        editingTplId
      );
      setShowTplEditor(false);
      setEditingTplId(null);
      onToast(
        editingTplId ? 'Template Win-Back diperbarui.' : 'Template Win-Back baru ditambahkan.',
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan template.', 'error');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleDeleteTemplate = async (tpl: WinbackTemplate) => {
    if (confirmDeleteTplId !== tpl.id) {
      setConfirmDeleteTplId(tpl.id);
      return;
    }
    setConfirmDeleteTplId(null);
    try {
      await onDeleteTemplate(tpl.id);
      onToast(`Template "${tpl.nama_template}" dihapus.`, 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus template.', 'error');
    }
  };

  const handleSendWa = async (member: Pelanggan) => {
    if (!activeTemplate) {
      onToast('Buat atau pilih template pesan terlebih dahulu.', 'error');
      return;
    }
    const personalized = activeTemplate.isi_pesan.replace(/\{nama\}/gi, member.nama);
    try {
      await onLogWinbackSent(member.id, activeTemplate.id);
      try {
        await navigator.clipboard.writeText(personalized);
      } catch {
        // Clipboard opsional; pesan tetap dikirim lewat parameter ?text=
      }
      window.open(buildWaUrl(personalized), '_blank', 'noopener,noreferrer');
      onToast(
        `Log promo dicatat untuk ${member.nama}. Pilih kontak di WhatsApp untuk mengirim pesan.`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mencatat pengiriman WA.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold tracking-tight">Win-Back Member Pasif (Multi-Template)</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Modul ST2 — Member yang setuju promo dan tidak bermain lebih dari{' '}
          <span className="font-semibold text-indigo-600 dark:text-indigo-400">
            {settings.batas_pasif_hari} hari
          </span>{' '}
          (diatur di menu Pengaturan). Gunakan placeholder <code className="font-mono">{'{nama}'}</code>.
        </p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Member Pasif (Setuju Promo)
          </span>
          <p className="text-2xl font-bold mt-0.5 text-indigo-600 dark:text-indigo-400">
            {passiveRows.length}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Promo Dikirim</span>
          <p className="text-2xl font-bold mt-0.5 text-amber-700 dark:text-amber-400">
            {convStats.sentMemberCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Kembali Reservasi</span>
          <p className="text-2xl font-bold mt-0.5 text-emerald-700 dark:text-emerald-400">
            {convStats.returnedCount}
            {convStats.conversionPct !== null && (
              <span className="ml-2 text-sm font-semibold">({convStats.conversionPct}%)</span>
            )}
          </p>
        </div>
      </div>

      {/* Manajemen Multi-Template */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">Pilih &amp; Kelola Template Pesan</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {templates.length} template tersimpan di Supabase.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewTemplateForm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-3 py-1.5 text-xs transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Template
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {templates.map((tpl) => {
            const selected = tpl.id === activeTemplate?.id;
            return (
              <div
                key={tpl.id}
                onClick={() => setSelectedTemplateId(tpl.id)}
                className={`cursor-pointer rounded-xl border p-3 transition space-y-2 ${
                  selected
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30 dark:border-indigo-500'
                    : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold">{tpl.nama_template}</span>
                    {tpl.is_default && (
                      <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300 text-[10px] font-semibold">
                        Default
                      </span>
                    )}
                  </div>
                  <div
                    className="flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => openEditTemplateForm(tpl)}
                      className="p-1 text-slate-500 hover:text-indigo-600"
                      title="Ubah template"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {templates.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(tpl)}
                        className={`p-1 rounded text-xs ${
                          confirmDeleteTplId === tpl.id
                            ? 'bg-red-600 text-white px-1.5 font-semibold'
                            : 'text-slate-500 hover:text-red-600'
                        }`}
                        title="Hapus template"
                      >
                        {confirmDeleteTplId === tpl.id ? 'Hapus?' : <Trash2 className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3">
                  {tpl.isi_pesan}
                </p>
              </div>
            );
          })}
        </div>

        {activeTemplate && (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Preview Pesan ({activeTemplate.nama_template}):
            </span>{' '}
            <span className="text-slate-600 dark:text-slate-300">
              {activeTemplate.isi_pesan.replace(/\{nama\}/gi, 'Dimas')}
            </span>
          </div>
        )}

        {showTplEditor && (
          <form
            onSubmit={handleSaveTemplate}
            className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                {editingTplId ? 'Ubah Template Win-Back' : 'Template Win-Back Baru'}
              </h4>
              <button
                type="button"
                onClick={() => setShowTplEditor(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Nama Template</label>
                <input
                  type="text"
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="Misal: Promo Malam Minggu"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tplDefault}
                    onChange={(e) => setTplDefault(e.target.checked)}
                    className="rounded text-indigo-600"
                  />
                  Jadikan template default
                </label>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                Isi Pesan (gunakan <code className="font-mono">{'{nama}'}</code>)
              </label>
              <textarea
                rows={3}
                value={tplBody}
                onChange={(e) => setTplBody(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowTplEditor(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingTpl}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
              >
                <Send className="w-3.5 h-3.5" />
                Simpan Template
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Tabel Member Pasif */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60">
                <th className="py-2.5 px-3 font-semibold">ID Member</th>
                <th className="py-2.5 px-3 font-semibold">Nama</th>
                <th className="py-2.5 px-3 font-semibold">No WA</th>
                <th className="py-2.5 px-3 font-semibold">Terakhir Aktif</th>
                <th className="py-2.5 px-3 font-semibold">Lama Pasif</th>
                <th className="py-2.5 px-3 font-semibold">Status &amp; Konversi</th>
                <th className="py-2.5 px-3 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {passiveRows.map((row) => (
                <tr key={row.member.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-3 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {row.member.id_member}
                  </td>
                  <td className="py-2.5 px-3 font-medium">{row.member.nama}</td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                    <div>{row.member.no_wa_masked}</div>
                    <span
                      title={`SHA-256 Hash: ${row.member.no_wa_hash}`}
                      className="mt-0.5 inline-flex items-center gap-1 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-500 dark:text-slate-400"
                    >
                      <Lock className="w-2.5 h-2.5 text-teal-600 dark:text-teal-400" />
                      {formatHashPreview(row.member.no_wa_hash)}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-xs">{row.lastActivity}</td>
                  <td className="py-2.5 px-3 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    {row.passiveDays} hari
                  </td>
                  <td className="py-2.5 px-3 text-xs space-y-1">
                    {row.lastLog ? (
                      <div>
                        <span className="text-slate-700 dark:text-slate-300">
                          Dikirim {formatDateTimeId(row.lastLog.sent_at)} ({row.sentCount}x)
                        </span>
                        {row.hasReturned && (
                          <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[11px] font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            Kembali reservasi
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400">Belum dikirim promo</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSendWa(row.member)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white px-3 py-1.5 text-xs font-semibold transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Kirim WA
                    </button>
                  </td>
                </tr>
              ))}
              {passiveRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                    Tidak ada member pasif (&gt; {settings.batas_pasif_hari} hari) yang opt-in promo.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
          Hanya member dengan persetujuan promo (opt-in UU PDP) yang muncul. Nomor WA asli di-hash SHA-256 satu arah sehingga tombol Kirim WA membuka WhatsApp dengan teks terisi untuk dipilih kontaknya.
        </p>
      </div>
    </div>
  );
};
