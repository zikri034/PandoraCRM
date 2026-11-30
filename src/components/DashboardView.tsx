import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, HelpCircle, TrendingDown, TrendingUp } from 'lucide-react';
import type { CrmDataset } from '../types/database';
import { useKpiMetrics } from '../hooks/useKpiMetrics';
import { formatRupiah } from '../lib/formatters';

interface DashboardViewProps {
  dataset: CrmDataset;
  now: Date;
  isDark: boolean;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ dataset, now, isDark }) => {
  const { kpis, totals, chart7Days } = useKpiMetrics(dataset, now);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold tracking-tight">Dashboard 7 KPI &amp; Interpretasi</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Modul WT2 — Dihitung otomatis secara real-time dari data member, reservasi, keluhan,
          promo Win-Back, dan survei kepuasan CSAT.
        </p>
      </div>

      {/* Ringkasan Total Operasional */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Total Member</span>
          <p className="text-2xl font-bold mt-0.5">{totals.totalMembers}</p>
          <span className="text-xs text-teal-700 dark:text-teal-400 font-medium">
            {totals.vipMembers} Member VIP (&gt; {dataset.settings.batas_vip_jam}j)
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Total Reservasi</span>
          <p className="text-2xl font-bold mt-0.5">{totals.totalReservasi}</p>
          <span className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
            Omzet aktif: {formatRupiah(totals.totalRevenue)}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Total Tiket Keluhan</span>
          <p className="text-2xl font-bold mt-0.5">{totals.totalTickets}</p>
          <span
            className={`text-xs font-medium ${
              totals.overdueTickets > 0
                ? 'text-red-700 dark:text-red-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {totals.overdueTickets > 0
              ? `${totals.overdueTickets} melewati SLA`
              : 'Semua sesuai SLA'}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Respons Survei CSAT</span>
          <p className="text-2xl font-bold mt-0.5">{totals.totalSurveys}</p>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Penilaian pasca-main pelanggan
          </span>
        </div>
      </div>

      {/* 7 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpis.map((kpi, idx) => (
          <div
            key={kpi.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {idx + 1}. {kpi.name}
                </span>
                <span
                  title={`Rumus: ${kpi.formulaText}`}
                  className="text-slate-400 hover:text-indigo-600 cursor-help shrink-0"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                {kpi.keteranganAwam}
              </p>
            </div>

            <div>
              <p
                className={`text-2xl font-extrabold tracking-tight ${
                  kpi.achieved
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {kpi.displayValue}
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">
                  Target: <b>{kpi.targetText}</b>
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${
                    kpi.achieved
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                  }`}
                >
                  {kpi.achieved ? (
                    <>
                      <TrendingUp className="w-3 h-3" />
                      Tercapai
                    </>
                  ) : (
                    <>
                      <TrendingDown className="w-3 h-3" />
                      Di bawah target
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Grafik Batang 7 Hari Terakhir */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold">Reservasi 7 Hari Terakhir (Non-Batal)</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Jumlah transaksi reservasi aktif &amp; selesai per hari.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Live Analytics
          </span>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart7Days} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={isDark ? '#334155' : '#e2e8f0'}
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: isDark ? 'rgba(99,102,241,0.12)' : 'rgba(79,70,229,0.08)' }}
                contentStyle={{
                  backgroundColor: isDark ? '#0f172a' : '#ffffff',
                  borderColor: isDark ? '#334155' : '#e2e8f0',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
                formatter={(value: number) => [`${value} reservasi`, 'Jumlah']}
                labelFormatter={(label) => `Tanggal ${label}`}
              />
              <Bar dataKey="count" fill="#4F46E5" radius={[6, 6, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
