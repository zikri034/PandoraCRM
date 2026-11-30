import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  CrmDataset,
  Pelanggan,
  Reservasi,
  SegmenMember,
  Settings,
  SurveiKepuasan,
  TiketKeluhan,
  VipVoucher,
  WinbackTemplate,
} from '../types/database';
import { DEFAULT_SETTINGS } from './crmLogic';
import { hashWaSync } from './crypto';
import { getLocalDateOffset, maskWa } from './formatters';

const DEMO_NAMES = [
  'Raka',
  'Dimas',
  'Salsa',
  'Nadia',
  'Bayu',
  'Citra',
  'Fajar',
  'Gita',
  'Hana',
  'Indra',
  'Joko',
  'Kirana',
  'Lutfi',
  'Maya',
  'Naufal',
  'Okta',
  'Putra',
  'Rani',
  'Satria',
  'Tika',
];

function deterministicUuid(prefixHex: string, index: number): string {
  const tail = String(index).padStart(12, '0');
  return `${prefixHex}-0000-4000-8000-${tail}`;
}

function getDemoSegment(index: number): SegmenMember {
  if (index % 7 === 3) return 'VIP';
  if (index % 7 === 5) return 'Ketua Komunitas';
  return 'Reguler';
}

export function createDemoDataset(now = new Date()): CrmDataset {
  const tarif = DEFAULT_SETTINGS.tarif_per_jam;
  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    updated_at: now.toISOString(),
  };

  const pelanggan: Pelanggan[] = DEMO_NAMES.map((nama, i) => {
    const waPart1 = String(2000 + i * 173).slice(-4);
    const waPart2 = String(101 * i + 101).padStart(4, '0').slice(-4);
    const rawWa = `62812${waPart1}${waPart2}`;
    return {
      id: deterministicUuid('10000000', i + 1),
      id_member: `PDR-${String(i + 1).padStart(3, '0')}`,
      nama,
      no_wa_hash: hashWaSync(rawWa),
      no_wa_masked: maskWa(rawWa),
      segmen: getDemoSegment(i),
      setuju_promo: i % 9 !== 4, // Bayu (4) & Maya (13) -> false
      tgl_daftar: getLocalDateOffset(-60 + i * 3, now),
      created_at: new Date(now.getTime() - (60 - i * 3) * 86_400_000).toISOString(),
    };
  });

  const makeRes = (
    idx: number,
    memberIdx: number,
    unit: number,
    jam_mulai: string,
    durasi_jam: number,
    offsetDays: number,
    status: Reservasi['status']
  ): Reservasi => ({
    id: deterministicUuid('20000000', idx),
    id_reservasi: `RSV-${String(idx).padStart(3, '0')}`,
    pelanggan_id: pelanggan[memberIdx].id,
    unit,
    tanggal: getLocalDateOffset(offsetDays, now),
    jam_mulai,
    durasi_jam,
    voucher_dipakai: false,
    diskon_rp: 0,
    total_rp: durasi_jam * tarif,
    status,
    created_at: new Date(now.getTime() + offsetDays * 86_400_000).toISOString(),
  });

  const reservasi: Reservasi[] = [
    makeRes(1, 0, 1, '10:00', 2, -1, 'Selesai'),
    makeRes(2, 4, 2, '13:00', 3, -1, 'Selesai'),
    makeRes(3, 7, 1, '15:00', 2, 0, 'Dipesan'),
    makeRes(4, 2, 3, '16:00', 2, 0, 'Dipesan'),
    makeRes(5, 10, 2, '19:00', 3, 0, 'Dipesan'),
    makeRes(6, 13, 4, '14:00', 2, 1, 'Dipesan'),
  ];

  let nextIdx = 7;
  const vipBatches: Array<[number, number[]]> = [
    [3, [6, 6, 5, 4]], // Nadia: 21 jam
    [8, [5, 5, 5, 5, 3]], // Hana: 23 jam
    [10, [3, 3, 2]], // Joko: 8 jam
    [12, [4, 4]], // Lutfi: 8 jam
  ];
  for (const [mIdx, durations] of vipBatches) {
    durations.forEach((durasi, k) => {
      reservasi.push(makeRes(nextIdx++, mIdx, 1 + (mIdx % 6), '12:00', durasi, -(2 + k), 'Selesai'));
    });
  }

  // RSV-021: Fajar Batal (~4.8% Abandon Rate)
  reservasi.push(makeRes(nextIdx, 6, 2, '11:00', 2, -1, 'Batal'));

  // 1 Active E-Voucher for Nadia (PDR-004)
  const vip_vouchers: VipVoucher[] = [
    {
      id: deterministicUuid('60000000', 1),
      pelanggan_id: pelanggan[3].id,
      kode_voucher: 'VCR-PDR004-01',
      status: 'Aktif',
      tgl_terbit: getLocalDateOffset(0, now),
      used_reservasi_id: null,
    },
  ];

  const makeTicket = (
    idx: number,
    no_tiket: string,
    kategori: TiketKeluhan['kategori'],
    memberIdx: number,
    isi: string,
    pic: TiketKeluhan['pic'],
    status: TiketKeluhan['status'],
    agoMin: number,
    replyMin: number | null,
    resolveMin: number | null,
    picNotified: boolean
  ): TiketKeluhan => {
    const masukMs = now.getTime() - agoMin * 60_000;
    return {
      id: deterministicUuid('30000000', idx),
      no_tiket,
      pelanggan_id: pelanggan[memberIdx].id,
      kategori,
      kanal: 'WA',
      isi,
      pic,
      status,
      waktu_masuk: new Date(masukMs).toISOString(),
      waktu_balas: replyMin !== null ? new Date(masukMs + replyMin * 60_000).toISOString() : null,
      waktu_selesai:
        resolveMin !== null ? new Date(masukMs + resolveMin * 60_000).toISOString() : null,
      is_fcr: false,
      pic_notified: picNotified,
    };
  };

  const tiket_keluhan: TiketKeluhan[] = [
    makeTicket(
      1,
      'TKT-001',
      'Billing',
      0,
      'Tagihan lebih besar dari durasi main',
      'Kasir',
      'Selesai',
      2880,
      8,
      120,
      true
    ),
    makeTicket(
      2,
      'TKT-002',
      'Antrean',
      5,
      'Antre lama saat akhir pekan',
      'Admin',
      'Diproses',
      1500, // 25 jam -> Lewat SLA 24 jam
      25,
      null,
      true
    ),
    makeTicket(
      3,
      'TKT-003',
      'Perangkat',
      8,
      'Controller unit 3 drift',
      'Teknisi',
      'Baru',
      180, // 3 jam -> Lewat SLA balasan 10 mnt
      null,
      null,
      false
    ),
    makeTicket(
      4,
      'TKT-004',
      'Lainnya',
      11,
      'Slot dipesan lewat WA belum dikonfirmasi',
      'Admin',
      'Selesai',
      4320,
      6,
      1800,
      true
    ),
  ];

  const winback_templates: WinbackTemplate[] = [
    {
      id: deterministicUuid('40000000', 1),
      nama_template: 'Kangen Main 15%',
      isi_pesan:
        'Halo {nama}, kangen main di Rental PS Pandora? Ada diskon 15% khusus buat kamu minggu ini. Yuk booking slot favoritmu lewat WA ini!',
      is_default: true,
      created_at: now.toISOString(),
    },
    {
      id: deterministicUuid('40000000', 2),
      nama_template: 'Mabar Akhir Pekan',
      isi_pesan:
        'Halo {nama}, akhir pekan seru bareng teman di Pandora! Pesan 3 jam langsung dapat prioritas unit PS5. Balas chat ini untuk reservasi ya.',
      is_default: false,
      created_at: now.toISOString(),
    },
    {
      id: deterministicUuid('40000000', 3),
      nama_template: 'Rilis Game Baru',
      isi_pesan:
        'Halo {nama}, koleksi game PS5 terbaru (EA FC & Tekken update) sudah siap dimainkan di Pandora! Yuk cobain sekarang sebelum slot penuh.',
      is_default: false,
      created_at: now.toISOString(),
    },
  ];

  const survei_kepuasan: SurveiKepuasan[] = [
    {
      id: deterministicUuid('70000000', 1),
      reservasi_id: reservasi[0].id,
      pelanggan_id: pelanggan[0].id,
      skor_csat: 5,
      komentar: 'Unit PS5 bersih, stik responsif, dan booking cepat tanpa antre.',
      created_at: now.toISOString(),
    },
    {
      id: deterministicUuid('70000000', 2),
      reservasi_id: reservasi[1].id,
      pelanggan_id: pelanggan[4].id,
      skor_csat: 4,
      komentar: 'Suasana nyaman dan AC dingin, mantap buat mabar.',
      created_at: now.toISOString(),
    },
    {
      id: deterministicUuid('70000000', 3),
      reservasi_id: reservasi[6].id,
      pelanggan_id: pelanggan[3].id,
      skor_csat: 5,
      komentar: 'Pelayanan kasir ramah dan tagihan transparan!',
      created_at: now.toISOString(),
    },
  ];

  return {
    settings,
    pelanggan,
    reservasi,
    tiket_keluhan,
    winback_templates,
    winback_logs: [],
    vip_vouchers,
    survei_kepuasan,
  };
}

export async function resetDemoDataSupabase(client: SupabaseClient): Promise<void> {
  const demo = createDemoDataset(new Date());

  // 1. Bersihkan tabel anak terlebih dahulu agar aman terhadap FK
  const clearTables = [
    'survei_kepuasan',
    'vip_vouchers',
    'winback_logs',
    'winback_templates',
    'tiket_keluhan',
    'reservasi',
    'pelanggan',
  ];

  for (const table of clearTables) {
    const { error } = await client
      .from(table)
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');
    if (error) {
      throw new Error(`Gagal membersihkan tabel ${table}: ${error.message}`);
    }
  }

  // 2. Reset settings ke nilai default
  const { error: settingsError } = await client.from('settings').upsert(
    {
      id: 1,
      tarif_per_jam: DEFAULT_SETTINGS.tarif_per_jam,
      jumlah_unit: DEFAULT_SETTINGS.jumlah_unit,
      batas_pasif_hari: DEFAULT_SETTINGS.batas_pasif_hari,
      batas_vip_jam: DEFAULT_SETTINGS.batas_vip_jam,
      sla_respon_menit: DEFAULT_SETTINGS.sla_respon_menit,
      sla_selesai_jam: DEFAULT_SETTINGS.sla_selesai_jam,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (settingsError) {
    throw new Error(`Gagal reset settings: ${settingsError.message}`);
  }

  // 3. Tanam ulang 20 member (tanpa UUID hardcode agar Postgres generate atau gunakan map id_member)
  const pelangganPayload = demo.pelanggan.map(({ id: _id, created_at: _c, ...rest }) => rest);
  const { data: insertedMembers, error: memberError } = await client
    .from('pelanggan')
    .insert(pelangganPayload)
    .select('*');
  if (memberError || !insertedMembers) {
    throw new Error(`Gagal menanam data pelanggan: ${memberError?.message ?? 'Unknown'}`);
  }

  const oldToNewMemberId = new Map<string, string>();
  const idMemberToNewId = new Map<string, string>();
  for (const m of insertedMembers as Pelanggan[]) {
    idMemberToNewId.set(m.id_member, m.id);
  }
  for (const oldM of demo.pelanggan) {
    const newId = idMemberToNewId.get(oldM.id_member);
    if (newId) oldToNewMemberId.set(oldM.id, newId);
  }

  // 4. Tanam ulang 21 reservasi
  const reservasiPayload = demo.reservasi.map(({ id: _id, created_at: _c, ...rest }) => ({
    ...rest,
    pelanggan_id: oldToNewMemberId.get(rest.pelanggan_id)!,
  }));
  const { data: insertedRes, error: resError } = await client
    .from('reservasi')
    .insert(reservasiPayload)
    .select('*');
  if (resError || !insertedRes) {
    throw new Error(`Gagal menanam data reservasi: ${resError?.message ?? 'Unknown'}`);
  }

  const oldToNewResId = new Map<string, string>();
  const codeToNewResId = new Map<string, string>();
  for (const r of insertedRes as Reservasi[]) {
    codeToNewResId.set(r.id_reservasi, r.id);
  }
  for (const oldR of demo.reservasi) {
    const newId = codeToNewResId.get(oldR.id_reservasi);
    if (newId) oldToNewResId.set(oldR.id, newId);
  }

  // 5. Tanam ulang E-Voucher VIP contoh
  const voucherPayload = demo.vip_vouchers.map(({ id: _id, ...rest }) => ({
    ...rest,
    pelanggan_id: oldToNewMemberId.get(rest.pelanggan_id)!,
    used_reservasi_id: rest.used_reservasi_id
      ? oldToNewResId.get(rest.used_reservasi_id) ?? null
      : null,
  }));
  const { error: voucherError } = await client.from('vip_vouchers').insert(voucherPayload);
  if (voucherError) {
    throw new Error(`Gagal menanam voucher VIP: ${voucherError.message}`);
  }

  // 6. Tanam ulang 4 tiket keluhan
  const tiketPayload = demo.tiket_keluhan.map(({ id: _id, ...rest }) => ({
    ...rest,
    pelanggan_id: rest.pelanggan_id ? oldToNewMemberId.get(rest.pelanggan_id) ?? null : null,
  }));
  const { error: tiketError } = await client.from('tiket_keluhan').insert(tiketPayload);
  if (tiketError) {
    throw new Error(`Gagal menanam tiket keluhan: ${tiketError.message}`);
  }

  // 7. Tanam ulang 3 template winback
  const tplPayload = demo.winback_templates.map(({ id: _id, created_at: _c, ...rest }) => rest);
  const { error: tplError } = await client.from('winback_templates').insert(tplPayload);
  if (tplError) {
    throw new Error(`Gagal menanam template Win-Back: ${tplError.message}`);
  }

  // 8. Tanam ulang 3 survei CSAT
  const csatPayload = demo.survei_kepuasan.map(({ id: _id, created_at: _c, ...rest }) => ({
    ...rest,
    reservasi_id: oldToNewResId.get(rest.reservasi_id)!,
    pelanggan_id: oldToNewMemberId.get(rest.pelanggan_id)!,
  }));
  const { error: csatError } = await client.from('survei_kepuasan').insert(csatPayload);
  if (csatError) {
    throw new Error(`Gagal menanam survei CSAT: ${csatError.message}`);
  }
}
