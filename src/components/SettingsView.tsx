import React, { useEffect, useState } from 'react';
import { RotateCcw, Save, Settings as SettingsIcon } from 'lucide-react';
import type { Settings } from '../types/database';
import { DEFAULT_SETTINGS } from '../lib/crmLogic';
import { formatDateTimeId } from '../lib/formatters';

interface SettingsViewProps {
  settings: Settings;
  onSaveSettings: (input: Omit<Settings, 'id' | 'updated_at'>) => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onSaveSettings,
  onToast,
}) => {
  const [tarifPerJam, setTarifPerJam] = useState(settings.tarif_per_jam);
  const [jumlahUnit, setJumlahUnit] = useState(settings.jumlah_unit);
  const [batasPasifHari, setBatasPasifHari] = useState(settings.batas_pasif_hari);
  const [batasVipJam, setBatasVipJam] = useState(settings.batas_vip_jam);
  const [slaResponMenit, setSlaResponMenit] = useState(settings.sla_respon_menit);
  const [slaSelesaiJam, setSlaSelesaiJam] = useState(settings.sla_selesai_jam);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTarifPerJam(settings.tarif_per_jam);
    setJumlahUnit(settings.jumlah_unit);
    setBatasPasifHari(settings.batas_pasif_hari);
    setBatasVipJam(settings.batas_vip_jam);
    setSlaResponMenit(settings.sla_respon_menit);
    setSlaSelesaiJam(settings.sla_selesai_jam);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      tarifPerJam <= 0 ||
      jumlahUnit < 1 ||
      batasPasifHari < 1 ||
      batasVipJam < 1 ||
      slaResponMenit < 1 ||
      slaSelesaiJam < 1
    ) {
      onToast('Seluruh parameter pengaturan harus bernilai positif.', 'error');
      return;
    }
    setSaving(true);
    try {
      await onSaveSettings({
        tarif_per_jam: tarifPerJam,
        jumlah_unit: jumlahUnit,
        batas_pasif_hari: batasPasifHari,
        batas_vip_jam: batasVipJam,
        sla_respon_menit: slaResponMenit,
        sla_selesai_jam: slaSelesaiJam,
      });
      onToast('Pengaturan sistem berhasil disimpan dan diterapkan ke seluruh modul.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreDefaults = () => {
    setTarifPerJam(DEFAULT_SETTINGS.tarif_per_jam);
    setJumlahUnit(DEFAULT_SETTINGS.jumlah_unit);
    setBatasPasifHari(DEFAULT_SETTINGS.batas_pasif_hari);
    setBatasVipJam(DEFAULT_SETTINGS.batas_vip_jam);
    setSlaResponMenit(DEFAULT_SETTINGS.sla_respon_menit);
    setSlaSelesaiJam(DEFAULT_SETTINGS.sla_selesai_jam);
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h2 className="text-lg font-bold tracking-tight">Pengaturan Sistem Operasional</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Modul 8 — Atur tarif sewa, jumlah unit konsol, ambang batas pasif Win-Back, syarat VIP,
          dan SLA keluhan langsung dari tabel <code className="font-mono">settings</code> Supabase.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-5"
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <SettingsIcon className="w-4 h-4 text-indigo-600" />
            Parameter Bisnis Rental PS Pandora
          </div>
          <span className="text-[11px] text-slate-400">
            Terakhir diubah: {formatDateTimeId(settings.updated_at)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Tarif per Jam (Rp)
            </label>
            <input
              type="number"
              min={1000}
              step={500}
              value={tarifPerJam}
              onChange={(e) => setTarifPerJam(Number(e.target.value) || 0)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <span className="text-[11px] text-slate-400">
              Berlaku pada kalkulasi billing &amp; nilai potongan E-Voucher 1 Jam.
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Jumlah Unit PS Tersedia
            </label>
            <input
              type="number"
              min={1}
              max={50}
              value={jumlahUnit}
              onChange={(e) => setJumlahUnit(Number(e.target.value) || 1)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <span className="text-[11px] text-slate-400">
              Menentukan daftar pilihan unit pada form Reservasi.
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Batas Member Pasif (Hari)
            </label>
            <input
              type="number"
              min={1}
              max={365}
              value={batasPasifHari}
              onChange={(e) => setBatasPasifHari(Number(e.target.value) || 1)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <span className="text-[11px] text-slate-400">
              Ambang hari tidak aktif untuk filter kampanye Win-Back.
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Batas Jam VIP (30 Hari Terakhir)
            </label>
            <input
              type="number"
              min={1}
              max={200}
              value={batasVipJam}
              onChange={(e) => setBatasVipJam(Number(e.target.value) || 1)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <span className="text-[11px] text-slate-400">
              Syarat minimal jam main (&gt; N jam) untuk status VIP &amp; E-Voucher.
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              SLA Respon Pertama Keluhan (Menit)
            </label>
            <input
              type="number"
              min={1}
              max={1440}
              value={slaResponMenit}
              onChange={(e) => setSlaResponMenit(Number(e.target.value) || 1)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <span className="text-[11px] text-slate-400">
              Tiket berstatus Baru melebihi batas ini ditandai Lewat SLA balasan.
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              SLA Penyelesaian Keluhan (Jam)
            </label>
            <input
              type="number"
              min={1}
              max={168}
              value={slaSelesaiJam}
              onChange={(e) => setSlaSelesaiJam(Number(e.target.value) || 1)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <span className="text-[11px] text-slate-400">
              Tiket Diproses melebihi batas ini ditandai Lewat SLA &amp; dihitung di KPI.
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Isi Nilai Default
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold px-4 py-2 text-sm transition"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>
    </div>
  );
};
