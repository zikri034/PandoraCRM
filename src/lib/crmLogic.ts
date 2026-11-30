import type {
  CrmDataset,
  KategoriTiket,
  Pelanggan,
  PicTiket,
  Reservasi,
  Settings,
  TiketKeluhan,
  WinbackLog,
} from '../types/database';
import {
  calcMinutes,
  formatDecimalId,
  getLocalDateOffset,
} from './formatters';

export const DEFAULT_SETTINGS: Settings = {
  id: 1,
  tarif_per_jam: 8000,
  jumlah_unit: 6,
  batas_pasif_hari: 14,
  batas_vip_jam: 20,
  sla_respon_menit: 10,
  sla_selesai_jam: 24,
  updated_at: new Date().toISOString(),
};

export function nextSequentialCode(existingCodes: string[], prefix: string, pad = 3): string {
  const pattern = new RegExp(`^${prefix}-(\\d+)$`);
  let maxNum = 0;
  for (const code of existingCodes) {
    const match = code.match(pattern);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(pad, '0')}`;
}

export function nextVoucherCode(idMember: string, existingCodes: string[]): string {
  const cleanMember = idMember.replace(/-/g, '');
  const prefix = `VCR-${cleanMember}`;
  const pattern = new RegExp(`^${prefix}-(\\d+)$`);
  let maxSeq = 0;
  for (const code of existingCodes) {
    const match = code.match(pattern);
    if (match) {
      const n = Number(match[1]);
      if (n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}-${String(maxSeq + 1).padStart(2, '0')}`;
}

export function autoPicForCategory(kategori: KategoriTiket): PicTiket {
  if (kategori === 'Billing') return 'Kasir';
  if (kategori === 'Perangkat') return 'Teknisi';
  return 'Admin';
}

export function findSlotConflict(
  reservasiList: Reservasi[],
  candidate: {
    unit: number;
    tanggal: string;
    jam_mulai: string;
    durasi_jam: number;
  },
  excludeId?: string
): Reservasi | undefined {
  const startNew = calcMinutes(candidate.jam_mulai);
  const endNew = startNew + candidate.durasi_jam * 60;

  return reservasiList.find((r) => {
    if (excludeId && r.id === excludeId) return false;
    if (r.status === 'Batal') return false;
    if (r.unit !== candidate.unit || r.tanggal !== candidate.tanggal) return false;
    const startOld = calcMinutes(r.jam_mulai);
    const endOld = startOld + r.durasi_jam * 60;
    return startNew < endOld && startOld < endNew;
  });
}

export function calculateBilling(
  durasiJam: number,
  tarifPerJam: number,
  useVoucher: boolean
): { subtotal: number; diskon_rp: number; total_rp: number } {
  const safeDurasi = Math.max(0, durasiJam);
  const subtotal = safeDurasi * tarifPerJam;
  const diskon_rp = useVoucher ? Math.min(subtotal, tarifPerJam) : 0;
  const total_rp = Math.max(0, subtotal - diskon_rp);
  return { subtotal, diskon_rp, total_rp };
}

export interface TicketSlaStatus {
  isOverdueResponse: boolean;
  isOverdueResolve: boolean;
  isOverdue: boolean;
  label: string | null;
  responseMinutes: number | null;
  resolutionHours: number | null;
}

export function getTicketSlaStatus(
  tiket: TiketKeluhan,
  settings: Settings,
  now = new Date()
): TicketSlaStatus {
  const masukMs = new Date(tiket.waktu_masuk).getTime();
  const balasMs = tiket.waktu_balas ? new Date(tiket.waktu_balas).getTime() : null;
  const selesaiMs = tiket.waktu_selesai ? new Date(tiket.waktu_selesai).getTime() : null;

  const responseMinutes =
    balasMs !== null ? Math.max(0, Math.round((balasMs - masukMs) / 60_000)) : null;

  const resolutionHours =
    selesaiMs !== null ? Math.max(0, (selesaiMs - masukMs) / 3_600_000) : null;

  const elapsedMs = now.getTime() - masukMs;
  const isOverdueResponse =
    tiket.status === 'Baru' && elapsedMs > settings.sla_respon_menit * 60_000;
  const isOverdueResolve =
    tiket.status === 'Diproses' && elapsedMs > settings.sla_selesai_jam * 3_600_000;

  let label: string | null = null;
  if (isOverdueResponse) {
    label = 'Lewat SLA balasan';
  } else if (isOverdueResolve) {
    label =
      settings.sla_selesai_jam === 24
        ? 'Lewat SLA 24 jam'
        : `Lewat SLA ${settings.sla_selesai_jam} jam`;
  }

  return {
    isOverdueResponse,
    isOverdueResolve,
    isOverdue: isOverdueResponse || isOverdueResolve,
    label,
    responseMinutes,
    resolutionHours,
  };
}

export function daysBetweenDates(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.split('-').map(Number);
  const [ty, tm, td] = toYmd.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function getMemberLastActivityDate(
  member: Pelanggan,
  reservasiList: Reservasi[],
  todayStr: string
): string {
  const dates = [
    member.tgl_daftar,
    ...reservasiList
      .filter((r) => r.pelanggan_id === member.id && r.status !== 'Batal' && r.tanggal <= todayStr)
      .map((r) => r.tanggal),
  ];
  return dates.sort().pop() ?? member.tgl_daftar;
}

export interface PassiveMemberRow {
  member: Pelanggan;
  lastActivity: string;
  passiveDays: number;
  lastLog: WinbackLog | null;
  sentCount: number;
  hasReturned: boolean;
}

export function getPassiveMembers(
  pelangganList: Pelanggan[],
  reservasiList: Reservasi[],
  winbackLogs: WinbackLog[],
  settings: Settings,
  todayStr: string
): PassiveMemberRow[] {
  return pelangganList
    .filter((m) => m.setuju_promo)
    .map((member) => {
      const lastActivity = getMemberLastActivityDate(member, reservasiList, todayStr);
      const passiveDays = daysBetweenDates(lastActivity, todayStr);
      const memberLogs = winbackLogs
        .filter((l) => l.pelanggan_id === member.id)
        .sort((a, b) => new Date(b.sent_at).getTime() - new Date(a.sent_at).getTime());
      const lastLog = memberLogs[0] ?? null;
      const hasReturned = lastLog
        ? reservasiList.some(
            (r) =>
              r.pelanggan_id === member.id &&
              r.status !== 'Batal' &&
              new Date(r.created_at).getTime() > new Date(lastLog.sent_at).getTime()
          )
        : false;

      return {
        member,
        lastActivity,
        passiveDays,
        lastLog,
        sentCount: memberLogs.length,
        hasReturned,
      };
    })
    .filter((row) => row.passiveDays > settings.batas_pasif_hari)
    .sort((a, b) => b.passiveDays - a.passiveDays);
}

export function getWinbackConversionStats(
  pelangganList: Pelanggan[],
  reservasiList: Reservasi[],
  winbackLogs: WinbackLog[]
): { sentMemberCount: number; returnedCount: number; conversionPct: number | null } {
  const latestLogByMember = new Map<string, WinbackLog>();
  for (const log of winbackLogs) {
    const existing = latestLogByMember.get(log.pelanggan_id);
    if (!existing || new Date(log.sent_at).getTime() > new Date(existing.sent_at).getTime()) {
      latestLogByMember.set(log.pelanggan_id, log);
    }
  }

  const validIds = new Set(pelangganList.map((p) => p.id));
  const sentEntries = Array.from(latestLogByMember.entries()).filter(([pid]) => validIds.has(pid));
  const sentMemberCount = sentEntries.length;

  let returnedCount = 0;
  for (const [pid, lastLog] of sentEntries) {
    const sentMs = new Date(lastLog.sent_at).getTime();
    const returned = reservasiList.some(
      (r) => r.pelanggan_id === pid && r.status !== 'Batal' && new Date(r.created_at).getTime() > sentMs
    );
    if (returned) returnedCount += 1;
  }

  const conversionPct =
    sentMemberCount > 0 ? Math.round((returnedCount / sentMemberCount) * 100) : null;

  return { sentMemberCount, returnedCount, conversionPct };
}

export function getMemberPlayHours30d(
  memberId: string,
  reservasiList: Reservasi[],
  todayStr: string,
  start30Str: string
): number {
  return reservasiList
    .filter(
      (r) =>
        r.pelanggan_id === memberId &&
        r.status === 'Selesai' &&
        r.tanggal >= start30Str &&
        r.tanggal <= todayStr
    )
    .reduce((sum, r) => sum + r.durasi_jam, 0);
}

export interface KpiCardMetric {
  id: string;
  name: string;
  keteranganAwam: string;
  formulaText: string;
  displayValue: string;
  targetText: string;
  achieved: boolean;
  hasData: boolean;
}

export interface DailyReservationPoint {
  date: string;
  label: string;
  count: number;
  revenue: number;
}

export interface KpiDashboardResult {
  kpis: KpiCardMetric[];
  totals: {
    totalMembers: number;
    vipMembers: number;
    totalReservasi: number;
    totalRevenue: number;
    totalTickets: number;
    overdueTickets: number;
    totalSurveys: number;
  };
  chart7Days: DailyReservationPoint[];
}

export function computeKpiMetrics(
  data: CrmDataset,
  settings: Settings,
  now = new Date()
): KpiDashboardResult {
  const todayStr = getLocalDateOffset(0, now);
  const start30Str = getLocalDateOffset(-30, now);

  const totalMembers = data.pelanggan.length;
  const vipMembers = data.pelanggan.filter(
    (m) => getMemberPlayHours30d(m.id, data.reservasi, todayStr, start30Str) > settings.batas_vip_jam
  ).length;

  // KPI 1: Member Aktif (30 hari) >= 50%
  const activeMemberIds = new Set(
    data.reservasi
      .filter((r) => r.status !== 'Batal' && r.tanggal >= start30Str && r.tanggal <= todayStr)
      .map((r) => r.pelanggan_id)
  );
  const activeRate = totalMembers > 0 ? Math.round((activeMemberIds.size / totalMembers) * 100) : 0;

  // KPI 2: Response Time Rata-rata <= 10 mnt
  const responseTimes = data.tiket_keluhan
    .map((t) => getTicketSlaStatus(t, settings, now).responseMinutes)
    .filter((v): v is number => v !== null);
  const avgResponse =
    responseTimes.length > 0
      ? Math.round((responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length) * 10) / 10
      : null;

  // KPI 3: Abandon Rate < 5%
  const totalReservasi = data.reservasi.length;
  const canceledCount = data.reservasi.filter((r) => r.status === 'Batal').length;
  const abandonRate =
    totalReservasi > 0 ? Math.round((canceledCount / totalReservasi) * 1000) / 10 : 0;

  // KPI 4: Keluhan Selesai <= 24 Jam >= 90%
  const resolvedTickets = data.tiket_keluhan.filter((t) => t.status === 'Selesai' && t.waktu_selesai);
  const resolvedWithinSla = resolvedTickets.filter((t) => {
    const durationMs = new Date(t.waktu_selesai!).getTime() - new Date(t.waktu_masuk).getTime();
    return durationMs <= settings.sla_selesai_jam * 3_600_000;
  }).length;
  const resolvedSlaPct =
    resolvedTickets.length > 0 ? Math.round((resolvedWithinSla / resolvedTickets.length) * 100) : null;

  // KPI 5: FCR (Kontak Pertama) > 80%
  const totalTickets = data.tiket_keluhan.length;
  const fcrCount = data.tiket_keluhan.filter((t) => t.is_fcr).length;
  const fcrPct = totalTickets > 0 ? Math.round((fcrCount / totalTickets) * 100) : null;

  // KPI 6: Pasif Kembali (Win-Back) >= 25%
  const winbackStats = getWinbackConversionStats(data.pelanggan, data.reservasi, data.winback_logs);

  // KPI 7: Skor Kepuasan (CSAT) >= 4.2 / 5
  const totalSurveys = data.survei_kepuasan.length;
  const avgCsat =
    totalSurveys > 0
      ? data.survei_kepuasan.reduce((sum, s) => sum + s.skor_csat, 0) / totalSurveys
      : null;

  const overdueTickets = data.tiket_keluhan.filter(
    (t) => getTicketSlaStatus(t, settings, now).isOverdue
  ).length;

  const totalRevenue = data.reservasi
    .filter((r) => r.status !== 'Batal')
    .reduce((sum, r) => sum + r.total_rp, 0);

  const chart7Days: DailyReservationPoint[] = Array.from({ length: 7 }, (_, idx) => {
    const date = getLocalDateOffset(idx - 6, now);
    const matching = data.reservasi.filter((r) => r.tanggal === date && r.status !== 'Batal');
    return {
      date,
      label: date.slice(5).split('-').reverse().join('/'),
      count: matching.length,
      revenue: matching.reduce((s, r) => s + r.total_rp, 0),
    };
  });

  const kpis: KpiCardMetric[] = [
    {
      id: 'active_members',
      name: 'Member Aktif (30 hari)',
      keteranganAwam: 'Persentase member yang bermain dalam 30 hari terakhir',
      formulaText: 'member_unik_reservasi_30h / total_member × 100%',
      displayValue: `${activeRate}%`,
      targetText: '≥ 50%',
      achieved: totalMembers > 0 && activeRate >= 50,
      hasData: totalMembers > 0,
    },
    {
      id: 'response_time',
      name: 'Response Time Rata-rata',
      keteranganAwam: 'Rata-rata waktu balas pertama tiket keluhan',
      formulaText: 'AVG(waktu_balas - waktu_masuk) (menit)',
      displayValue: avgResponse !== null ? `${formatDecimalId(avgResponse, avgResponse % 1 === 0 ? 0 : 1)} mnt` : '-',
      targetText: `≤ ${settings.sla_respon_menit} mnt`,
      achieved: avgResponse !== null && avgResponse <= settings.sla_respon_menit,
      hasData: avgResponse !== null,
    },
    {
      id: 'abandon_rate',
      name: 'Abandon Rate',
      keteranganAwam: 'Persentase reservasi yang dibatalkan pelanggan',
      formulaText: "count(status='Batal') / total_reservasi × 100%",
      displayValue: `${formatDecimalId(abandonRate, 1)}%`,
      targetText: '< 5%',
      achieved: totalReservasi > 0 && abandonRate < 5,
      hasData: totalReservasi > 0,
    },
    {
      id: 'sla_resolve',
      name: `Keluhan Selesai ≤ ${settings.sla_selesai_jam} Jam`,
      keteranganAwam: 'Persentase keluhan tuntas dalam 1 hari',
      formulaText: `count(selesai & durasi ≤ ${settings.sla_selesai_jam}j) / count(selesai) × 100%`,
      displayValue: resolvedSlaPct !== null ? `${resolvedSlaPct}%` : '-',
      targetText: '≥ 90%',
      achieved: resolvedSlaPct !== null && resolvedSlaPct >= 90,
      hasData: resolvedSlaPct !== null,
    },
    {
      id: 'fcr',
      name: 'FCR (Kontak Pertama)',
      keteranganAwam: 'Persentase keluhan tuntas langsung tanpa eskalasi',
      formulaText: 'count(is_fcr = true) / total_tiket × 100%',
      displayValue: fcrPct !== null ? `${fcrPct}%` : '-',
      targetText: '> 80%',
      achieved: fcrPct !== null && fcrPct > 80,
      hasData: fcrPct !== null,
    },
    {
      id: 'winback',
      name: 'Pasif Kembali (Win-Back)',
      keteranganAwam: 'Persentase member pasif yang reservasi lagi usai promo',
      formulaText: 'count(member_kembali) / count(member_dikirimi_promo) × 100%',
      displayValue:
        winbackStats.conversionPct !== null ? `${winbackStats.conversionPct}%` : '-',
      targetText: '≥ 25%',
      achieved: winbackStats.conversionPct !== null && winbackStats.conversionPct >= 25,
      hasData: winbackStats.conversionPct !== null,
    },
    {
      id: 'csat',
      name: 'Skor Kepuasan (CSAT)',
      keteranganAwam: 'Rata-rata penilaian pelanggan pasca-main (skala 1–5)',
      formulaText: 'AVG(survei_kepuasan.skor_csat)',
      displayValue: avgCsat !== null ? `${formatDecimalId(avgCsat, 2)} / 5` : '-',
      targetText: '≥ 4,2 / 5',
      achieved: avgCsat !== null && avgCsat >= 4.2,
      hasData: avgCsat !== null,
    },
  ];

  return {
    kpis,
    totals: {
      totalMembers,
      vipMembers,
      totalReservasi,
      totalRevenue,
      totalTickets,
      overdueTickets,
      totalSurveys,
    },
    chart7Days,
  };
}
