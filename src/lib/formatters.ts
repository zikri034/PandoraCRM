import type { Reservasi, TiketKeluhan } from '../types/database';

export function maskWa(wa: string): string {
  const clean = wa.trim();
  if (clean.length <= 9) return clean;
  return `${clean.slice(0, 5)}****${clean.slice(-4)}`;
}

export function normalizeWa(input: string): string {
  return input.replace(/\D/g, '');
}

export function isValidWa(wa: string): boolean {
  return /^62\d{8,12}$/.test(wa);
}

export function formatRupiah(amount: number): string {
  return `Rp${Math.round(amount).toLocaleString('id-ID')}`;
}

export function calcMinutes(timeStr: string): number {
  const parts = timeStr.split(':');
  const h = Number(parts[0] ?? 0);
  const m = Number(parts[1] ?? 0);
  return h * 60 + m;
}

export function formatTimeShort(timeStr: string): string {
  const parts = timeStr.split(':');
  if (parts.length < 2) return timeStr;
  return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
}

export function formatDateTimeId(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function getLocalDateOffset(offsetDays = 0, baseDate = new Date()): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDecimalId(value: number, decimals = 1): string {
  return value.toFixed(decimals).replace('.', ',');
}

export function buildWaNote(params: {
  reservasi: Reservasi;
  memberNama: string;
  kodeVoucher?: string | null;
}): string {
  const { reservasi, memberNama, kodeVoucher } = params;
  const subtotal = reservasi.total_rp + reservasi.diskon_rp;
  const lines = [
    '*NOTA RESERVASI — RENTAL PS PANDORA*',
    `ID Reservasi : ${reservasi.id_reservasi}`,
    `Member       : ${memberNama}`,
    `Unit         : PS Unit ${reservasi.unit}`,
    `Tanggal      : ${reservasi.tanggal}`,
    `Jam Mulai    : ${formatTimeShort(reservasi.jam_mulai)} (${reservasi.durasi_jam} jam)`,
    `Subtotal     : ${formatRupiah(subtotal)}`,
  ];

  if (reservasi.voucher_dipakai && reservasi.diskon_rp > 0) {
    lines.push(
      `Diskon VIP   : -${formatRupiah(reservasi.diskon_rp)}${kodeVoucher ? ` (${kodeVoucher})` : ' (E-Voucher 1 Jam)'}`
    );
  }

  lines.push(`Total Tagihan: ${formatRupiah(reservasi.total_rp)}`);
  lines.push(`Status       : ${reservasi.status}`);
  lines.push('Terima kasih telah bermain di Rental PS Pandora!');
  return lines.join('\n');
}

export function buildWaUrl(message: string, optionalWa?: string | null): string {
  const clean = optionalWa ? normalizeWa(optionalWa) : '';
  if (clean && isValidWa(clean)) {
    return `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
  }
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildPicNotifMessage(tiket: TiketKeluhan, memberNama?: string): string {
  return [
    `[NOTIFIKASI SLA PIC — ${tiket.pic.toUpperCase()}]`,
    `No Tiket  : ${tiket.no_tiket}`,
    `Pelanggan : ${memberNama || 'Anonim'}`,
    `Kategori  : ${tiket.kategori} (${tiket.kanal})`,
    `Status    : ${tiket.status}`,
    `Keluhan   : ${tiket.isi}`,
    `Masuk     : ${formatDateTimeId(tiket.waktu_masuk)}`,
    'Mohon segera ditindaklanjuti sesuai SLA Pandora CRM.',
  ].join('\n');
}
