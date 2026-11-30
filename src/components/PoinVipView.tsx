import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Ticket } from 'lucide-react';
import type { Pelanggan, Reservasi, Settings, VipVoucher } from '../types/database';
import { getMemberPlayHours30d } from '../lib/crmLogic';
import { getLocalDateOffset } from '../lib/formatters';

interface PoinVipViewProps {
  pelanggan: Pelanggan[];
  reservasi: Reservasi[];
  vipVouchers: VipVoucher[];
  settings: Settings;
  now: Date;
  onIssueVoucher: (member: Pelanggan) => Promise<VipVoucher>;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const PoinVipView: React.FC<PoinVipViewProps> = ({
  pelanggan,
  reservasi,
  vipVouchers,
  settings,
  now,
  onIssueVoucher,
  onToast,
}) => {
  const [showAllMembers, setShowAllMembers] = useState(false);
  const [issuingId, setIssuingId] = useState<string | null>(null);

  const todayStr = getLocalDateOffset(0, now);
  const start30Str = getLocalDateOffset(-30, now);

  const rows = useMemo(() => {
    return pelanggan
      .map((member) => {
        const hours = getMemberPlayHours30d(member.id, reservasi, todayStr, start30Str);
        const isVip = hours > settings.batas_vip_jam;
        const vouchers = vipVouchers.filter((v) => v.pelanggan_id === member.id);
        const activeVoucher = vouchers.find((v) => v.status === 'Aktif') ?? null;
        return {
          member,
          hours,
          isVip,
          vouchers,
          activeVoucher,
        };
      })
      .filter((r) => showAllMembers || r.hours > 0 || r.vouchers.length > 0)
      .sort((a, b) => b.hours - a.hours);
  }, [pelanggan, reservasi, vipVouchers, settings.batas_vip_jam, todayStr, start30Str, showAllMembers]);

  const vipCount = useMemo(
    () =>
      pelanggan.filter(
        (m) =>
          getMemberPlayHours30d(m.id, reservasi, todayStr, start30Str) > settings.batas_vip_jam
      ).length,
    [pelanggan, reservasi, todayStr, start30Str, settings.batas_vip_jam]
  );

  const activePlayerCount = useMemo(
    () =>
      pelanggan.filter(
        (m) => getMemberPlayHours30d(m.id, reservasi, todayStr, start30Str) > 0
      ).length,
    [pelanggan, reservasi, todayStr, start30Str]
  );

  const activeVoucherCount = vipVouchers.filter((v) => v.status === 'Aktif').length;

  const handleIssue = async (member: Pelanggan) => {
    setIssuingId(member.id);
    try {
      const created = await onIssueVoucher(member);
      onToast(
        `E-Voucher ${created.kode_voucher} diterbitkan untuk ${member.nama} dan siap ditukar di menu Reservasi.`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menerbitkan E-Voucher.', 'error');
    } finally {
      setIssuingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold tracking-tight">Poin Jam Main &amp; Status VIP</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Modul ST1 — Total durasi reservasi berstatus <span className="font-semibold">Selesai</span>{' '}
          dalam 30 hari terakhir. Member dengan total &gt; {settings.batas_vip_jam} jam otomatis
          berstatus VIP dan berhak atas E-Voucher 1 jam main.
        </p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Member VIP Aktif</span>
          <p className="text-2xl font-bold mt-0.5 text-teal-700 dark:text-teal-400">{vipCount}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Bermain 30 Hari Terakhir
          </span>
          <p className="text-2xl font-bold mt-0.5 text-indigo-600 dark:text-indigo-400">
            {activePlayerCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">E-Voucher Terbit</span>
          <p className="text-2xl font-bold mt-0.5 text-slate-800 dark:text-slate-100">
            {vipVouchers.length}
            <span className="ml-2 text-xs font-medium text-teal-600 dark:text-teal-400">
              ({activeVoucherCount} Aktif)
            </span>
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Akumulasi Jam Main Member (30 Hari)</h3>
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showAllMembers}
              onChange={(e) => setShowAllMembers(e.target.checked)}
              className="rounded text-indigo-600"
            />
            Tampilkan member 0 jam
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60">
                <th className="py-2.5 px-3 font-semibold">ID Member</th>
                <th className="py-2.5 px-3 font-semibold">Nama</th>
                <th className="py-2.5 px-3 font-semibold">Jam Main (30h)</th>
                <th className="py-2.5 px-3 font-semibold">Progress Menuju {settings.batas_vip_jam}j</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 font-semibold">E-Voucher 1 Jam</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map(({ member, hours, isVip, vouchers, activeVoucher }) => {
                const pct = Math.min(100, Math.round((hours / Math.max(1, settings.batas_vip_jam)) * 100));
                return (
                  <tr key={member.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-3 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {member.id_member}
                    </td>
                    <td className="py-2.5 px-3 font-medium">{member.nama}</td>
                    <td className="py-2.5 px-3 font-semibold text-xs">{hours} jam</td>
                    <td className="py-2.5 px-3 min-w-[140px]">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isVip ? 'bg-teal-600' : 'bg-indigo-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-mono text-slate-500 w-9 text-right">
                          {pct}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          isVip
                            ? 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {isVip && <Award className="w-3 h-3" />}
                        {isVip ? 'VIP' : 'Reguler'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-xs space-y-1.5">
                      {vouchers.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {vouchers.map((v) => (
                            <span
                              key={v.id}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[11px] border ${
                                v.status === 'Aktif'
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300'
                                  : 'bg-slate-100 border-slate-200 text-slate-500 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 line-through'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              {v.kode_voucher} ({v.status})
                            </span>
                          ))}
                        </div>
                      )}

                      {isVip && !activeVoucher && (
                        <button
                          type="button"
                          disabled={issuingId === member.id}
                          onClick={() => handleIssue(member)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white px-2.5 py-1 text-xs font-semibold transition"
                        >
                          <Ticket className="w-3.5 h-3.5" />
                          Terbitkan E-Voucher 1 Jam
                        </button>
                      )}

                      {!isVip && vouchers.length === 0 && (
                        <span className="text-slate-400">
                          Kurang {Math.max(1, settings.batas_vip_jam + 1 - hours)} jam lagi
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                    Belum ada jam main selesai dalam 30 hari terakhir.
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
