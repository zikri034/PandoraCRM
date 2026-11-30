import { describe, expect, it } from 'vitest';
import {
  autoPicForCategory,
  calculateBilling,
  computeKpiMetrics,
  DEFAULT_SETTINGS,
  findSlotConflict,
  getMemberPlayHours30d,
  getPassiveMembers,
  getTicketSlaStatus,
  nextSequentialCode,
  nextVoucherCode,
} from '../crmLogic';
import {
  buildWaNote,
  buildWaUrl,
  getLocalDateOffset,
  isValidWa,
  maskWa,
  normalizeWa,
} from '../formatters';
import {
  DEFAULT_PHONE_PEPPER,
  formatHashPreview,
  hashWa,
  hashWaSync,
  sha256Hex,
  sha256HexSync,
} from '../crypto';
import { createDemoDataset } from '../seedDemo';

describe('Formatters & UU PDP Compliance', () => {
  it('masks WhatsApp numbers preserving prefix and last 4 digits', () => {
    expect(maskWa('6281220000101')).toBe('62812****0101');
    expect(maskWa('628123456')).toBe('628123456');
  });

  it('validates Indonesian WhatsApp format starting with 62 (10-14 digits)', () => {
    expect(isValidWa(normalizeWa('62812-3456-7890'))).toBe(true);
    expect(isValidWa('081234567890')).toBe(false);
    expect(isValidWa('62812')).toBe(false);
  });

  it('builds WhatsApp receipt note with and without VIP voucher discount', () => {
    const demo = createDemoDataset(new Date('2026-11-30T10:00:00Z'));
    const res = {
      ...demo.reservasi[0],
      voucher_dipakai: true,
      diskon_rp: 8000,
      total_rp: 8000,
    };
    const note = buildWaNote({
      reservasi: res,
      memberNama: 'Nadia',
      kodeVoucher: 'VCR-PDR004-01',
    });
    expect(note).toContain('RSV-001');
    expect(note).toContain('Diskon VIP');
    expect(note).toContain('VCR-PDR004-01');
    expect(note).toContain('Rp8.000');
  });

  it('matches NIST SHA-256 vectors and Web Crypto digest for phone hashing', async () => {
    expect(sha256HexSync('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
    expect(sha256HexSync('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(await sha256Hex('abc')).toBe(sha256HexSync('abc'));

    const syncHash = hashWaSync('62812-2000-0101', DEFAULT_PHONE_PEPPER);
    const asyncHash = await hashWa('6281220000101', DEFAULT_PHONE_PEPPER);
    expect(syncHash).toMatch(/^[a-f0-9]{64}$/);
    expect(asyncHash).toBe(syncHash);
    expect(formatHashPreview(syncHash)).toMatch(/^sha256:[a-f0-9]{6}…[a-f0-9]{4}$/);

    // Demo seed stores zero plaintext phone number and matches hash lookup
    const demo = createDemoDataset(new Date('2026-11-30T10:00:00Z'));
    const raka = demo.pelanggan.find((p) => p.id_member === 'PDR-001')!;
    expect('no_wa' in raka).toBe(false);
    expect(raka.no_wa_masked).toBe('62812****0101');
    expect(raka.no_wa_hash).toBe(asyncHash);

    // Privacy-preserving WhatsApp share URL omits recipient number when none supplied
    expect(buildWaUrl('Halo Raka')).toBe('https://wa.me/?text=Halo%20Raka');
  });
});

describe('Sequential Code & Anti-Bentrok Slot Logic', () => {
  it('computes next sequential code from max suffix even with gaps', () => {
    expect(nextSequentialCode(['PDR-001', 'PDR-005', 'PDR-020'], 'PDR')).toBe('PDR-021');
    expect(nextSequentialCode([], 'RSV')).toBe('RSV-001');
    expect(nextVoucherCode('PDR-009', ['VCR-PDR004-01'])).toBe('VCR-PDR009-01');
    expect(nextVoucherCode('PDR-009', ['VCR-PDR009-01'])).toBe('VCR-PDR009-02');
  });

  it('detects overlapping slots, ignores adjacent and canceled slots', () => {
    const baseDate = new Date('2026-11-30T10:00:00Z');
    const demo = createDemoDataset(baseDate);
    const today = getLocalDateOffset(0, baseDate);

    // RSV-003 is Unit 1, today, 15:00, 2 jam (15:00-17:00)
    const conflict = findSlotConflict(demo.reservasi, {
      unit: 1,
      tanggal: today,
      jam_mulai: '16:00:00',
      durasi_jam: 2,
    });
    expect(conflict?.id_reservasi).toBe('RSV-003');

    // Adjacent 17:00-19:00 must NOT conflict
    const adjacent = findSlotConflict(demo.reservasi, {
      unit: 1,
      tanggal: today,
      jam_mulai: '17:00',
      durasi_jam: 2,
    });
    expect(adjacent).toBeUndefined();

    // Canceled RSV-021 (Unit 2, yesterday 11:00, 2h) must NOT conflict
    const yesterday = getLocalDateOffset(-1, baseDate);
    const canceledSlot = findSlotConflict(demo.reservasi, {
      unit: 2,
      tanggal: yesterday,
      jam_mulai: '11:00',
      durasi_jam: 2,
    });
    expect(canceledSlot).toBeUndefined();
  });

  it('calculates billing and clamps E-Voucher 1-hour discount at 0', () => {
    expect(calculateBilling(3, 8000, false)).toEqual({
      subtotal: 24000,
      diskon_rp: 0,
      total_rp: 24000,
    });
    expect(calculateBilling(3, 8000, true)).toEqual({
      subtotal: 24000,
      diskon_rp: 8000,
      total_rp: 16000,
    });
    expect(calculateBilling(1, 8000, true)).toEqual({
      subtotal: 8000,
      diskon_rp: 8000,
      total_rp: 0,
    });
  });
});

describe('SLA, Win-Back, VIP & 7 KPI Metrics on Demo Seed', () => {
  const fixedNow = new Date('2026-11-30T10:00:00.000Z');

  it('maps auto-PIC and identifies SLA breaches correctly', () => {
    expect(autoPicForCategory('Billing')).toBe('Kasir');
    expect(autoPicForCategory('Perangkat')).toBe('Teknisi');
    expect(autoPicForCategory('Antrean')).toBe('Admin');
    expect(autoPicForCategory('Lainnya')).toBe('Admin');

    const demo = createDemoDataset(fixedNow);
    const tkt1 = getTicketSlaStatus(demo.tiket_keluhan[0], DEFAULT_SETTINGS, fixedNow);
    const tkt2 = getTicketSlaStatus(demo.tiket_keluhan[1], DEFAULT_SETTINGS, fixedNow);
    const tkt3 = getTicketSlaStatus(demo.tiket_keluhan[2], DEFAULT_SETTINGS, fixedNow);

    expect(tkt1.isOverdue).toBe(false);
    expect(tkt1.responseMinutes).toBe(8);
    expect(tkt2.isOverdueResolve).toBe(true);
    expect(tkt2.label).toBe('Lewat SLA 24 jam');
    expect(tkt3.isOverdueResponse).toBe(true);
    expect(tkt3.label).toBe('Lewat SLA balasan');
  });

  it('identifies opt-in passive members and excludes opt-out members (UU PDP)', () => {
    const demo = createDemoDataset(fixedNow);
    const today = getLocalDateOffset(0, fixedNow);
    const passive = getPassiveMembers(
      demo.pelanggan,
      demo.reservasi,
      demo.winback_logs,
      DEFAULT_SETTINGS,
      today
    );

    const names = passive.map((p) => p.member.nama);
    expect(names).toEqual(['Dimas', 'Citra', 'Fajar', 'Indra', 'Kirana', 'Naufal', 'Okta']);
    expect(names).not.toContain('Bayu');
    expect(names).not.toContain('Maya');
  });

  it('identifies Nadia (21h) and Hana (23h) as VIP (>20h in 30d)', () => {
    const demo = createDemoDataset(fixedNow);
    const today = getLocalDateOffset(0, fixedNow);
    const start30 = getLocalDateOffset(-30, fixedNow);

    const nadia = demo.pelanggan.find((p) => p.id_member === 'PDR-004')!;
    const hana = demo.pelanggan.find((p) => p.id_member === 'PDR-009')!;
    expect(getMemberPlayHours30d(nadia.id, demo.reservasi, today, start30)).toBe(21);
    expect(getMemberPlayHours30d(hana.id, demo.reservasi, today, start30)).toBe(23);
  });

  it('computes all 7 KPIs accurately from seed and updates on FCR / Win-Back conversion', () => {
    const demo = createDemoDataset(fixedNow);
    const result = computeKpiMetrics(demo, DEFAULT_SETTINGS, fixedNow);
    const byId = new Map(result.kpis.map((k) => [k.id, k]));

    expect(result.totals.totalMembers).toBe(20);
    expect(result.totals.vipMembers).toBe(2);
    expect(result.totals.totalReservasi).toBe(21);
    expect(result.totals.overdueTickets).toBe(2);

    expect(byId.get('active_members')?.displayValue).toBe('40%');
    expect(byId.get('response_time')?.displayValue).toBe('13 mnt');
    expect(byId.get('abandon_rate')?.displayValue).toBe('4,8%');
    expect(byId.get('abandon_rate')?.achieved).toBe(true);
    expect(byId.get('sla_resolve')?.displayValue).toBe('50%');
    expect(byId.get('fcr')?.displayValue).toBe('0%');
    expect(byId.get('winback')?.displayValue).toBe('-');
    expect(byId.get('csat')?.displayValue).toBe('4,67 / 5');
    expect(byId.get('csat')?.achieved).toBe(true);

    // Simulate sending Win-Back to Dimas and Dimas booking afterwards
    const dimas = demo.pelanggan.find((p) => p.id_member === 'PDR-002')!;
    const sentAt = new Date(fixedNow.getTime() - 10_000).toISOString();
    demo.winback_logs.push({
      id: 'log-1',
      pelanggan_id: dimas.id,
      template_id: demo.winback_templates[0].id,
      sent_at: sentAt,
    });
    demo.reservasi.push({
      id: 'res-new',
      id_reservasi: 'RSV-022',
      pelanggan_id: dimas.id,
      unit: 5,
      tanggal: getLocalDateOffset(0, fixedNow),
      jam_mulai: '18:00',
      durasi_jam: 2,
      voucher_dipakai: false,
      diskon_rp: 0,
      total_rp: 16000,
      status: 'Dipesan',
      created_at: fixedNow.toISOString(),
    });

    const updated = computeKpiMetrics(demo, DEFAULT_SETTINGS, fixedNow);
    const updatedWinback = updated.kpis.find((k) => k.id === 'winback');
    expect(updatedWinback?.displayValue).toBe('100%');
    expect(updatedWinback?.achieved).toBe(true);
  });
});
