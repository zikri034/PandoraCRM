-- ============================================================================
-- Pandora CRM Final (Supabase Edition) — Demo Seed Data (Zero Plaintext WA)
-- Catatan: Seluruh nomor WA di-hash SHA-256 satu arah + disimpan masking-nya.
-- ============================================================================

-- Bersihkan data lama dan reset settings ke default
TRUNCATE TABLE
  public.survei_kepuasan,
  public.vip_vouchers,
  public.winback_logs,
  public.winback_templates,
  public.tiket_keluhan,
  public.reservasi,
  public.pelanggan
RESTART IDENTITY CASCADE;

INSERT INTO public.settings (
  id, tarif_per_jam, jumlah_unit, batas_pasif_hari, batas_vip_jam, sla_respon_menit, sla_selesai_jam, updated_at
)
VALUES (1, 8000, 6, 14, 20, 10, 24, NOW())
ON CONFLICT (id) DO UPDATE SET
  tarif_per_jam = EXCLUDED.tarif_per_jam,
  jumlah_unit = EXCLUDED.jumlah_unit,
  batas_pasif_hari = EXCLUDED.batas_pasif_hari,
  batas_vip_jam = EXCLUDED.batas_vip_jam,
  sla_respon_menit = EXCLUDED.sla_respon_menit,
  sla_selesai_jam = EXCLUDED.sla_selesai_jam,
  updated_at = NOW();

-- 1. Seed 20 Member Samaran (PDR-001 s.d. PDR-020) dengan SHA-256 Hash + Masking
WITH raw_members(id_member, nama, raw_wa, segmen, setuju_promo, tgl_daftar) AS (
  VALUES
    ('PDR-001', 'Raka',   '6281220000101', 'Reguler',         TRUE,  CURRENT_DATE - 60),
    ('PDR-002', 'Dimas',  '6281221730202', 'Reguler',         TRUE,  CURRENT_DATE - 57),
    ('PDR-003', 'Salsa',  '6281223460303', 'Reguler',         TRUE,  CURRENT_DATE - 54),
    ('PDR-004', 'Nadia',  '6281225190404', 'VIP',             TRUE,  CURRENT_DATE - 51),
    ('PDR-005', 'Bayu',   '6281226920505', 'Reguler',         FALSE, CURRENT_DATE - 48),
    ('PDR-006', 'Citra',  '6281228650606', 'Ketua Komunitas', TRUE,  CURRENT_DATE - 45),
    ('PDR-007', 'Fajar',  '6281230380707', 'Reguler',         TRUE,  CURRENT_DATE - 42),
    ('PDR-008', 'Gita',   '6281232110808', 'Reguler',         TRUE,  CURRENT_DATE - 39),
    ('PDR-009', 'Hana',   '6281233840909', 'Reguler',         TRUE,  CURRENT_DATE - 36),
    ('PDR-010', 'Indra',  '6281235571010', 'Reguler',         TRUE,  CURRENT_DATE - 33),
    ('PDR-011', 'Joko',   '6281237301111', 'VIP',             TRUE,  CURRENT_DATE - 30),
    ('PDR-012', 'Kirana', '6281239031212', 'Reguler',         TRUE,  CURRENT_DATE - 27),
    ('PDR-013', 'Lutfi',  '6281240761313', 'Ketua Komunitas', TRUE,  CURRENT_DATE - 24),
    ('PDR-014', 'Maya',   '6281242491414', 'Reguler',         FALSE, CURRENT_DATE - 21),
    ('PDR-015', 'Naufal', '6281244221515', 'Reguler',         TRUE,  CURRENT_DATE - 18),
    ('PDR-016', 'Okta',   '6281245951616', 'Reguler',         TRUE,  CURRENT_DATE - 15),
    ('PDR-017', 'Putra',  '6281247681717', 'Reguler',         TRUE,  CURRENT_DATE - 12),
    ('PDR-018', 'Rani',   '6281249411818', 'VIP',             TRUE,  CURRENT_DATE - 9),
    ('PDR-019', 'Satria', '6281251141919', 'Reguler',         TRUE,  CURRENT_DATE - 6),
    ('PDR-020', 'Tika',   '6281252872020', 'Reguler',         TRUE,  CURRENT_DATE - 3)
)
INSERT INTO public.pelanggan (id_member, nama, no_wa_hash, no_wa_masked, segmen, setuju_promo, tgl_daftar)
SELECT
  id_member,
  nama,
  encode(sha256(convert_to('pandora-crm-pdp-pepper-v1:' || raw_wa, 'UTF8')), 'hex'),
  left(raw_wa, 5) || '****' || right(raw_wa, 4),
  segmen,
  setuju_promo,
  tgl_daftar
FROM raw_members;

-- 2. Seed 21 Reservasi (2 VIP >20 jam: Hana 23j & Nadia 21j; 1 Batal -> ~4,8% Abandon Rate)
INSERT INTO public.reservasi (id_reservasi, pelanggan_id, unit, tanggal, jam_mulai, durasi_jam, voucher_dipakai, diskon_rp, total_rp, status)
SELECT 'RSV-001', id, 1, CURRENT_DATE - 1, '10:00', 2, FALSE, 0, 16000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-001'
UNION ALL
SELECT 'RSV-002', id, 2, CURRENT_DATE - 1, '13:00', 3, FALSE, 0, 24000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-005'
UNION ALL
SELECT 'RSV-003', id, 1, CURRENT_DATE,     '15:00', 2, FALSE, 0, 16000, 'Dipesan' FROM public.pelanggan WHERE id_member = 'PDR-008'
UNION ALL
SELECT 'RSV-004', id, 3, CURRENT_DATE,     '16:00', 2, FALSE, 0, 16000, 'Dipesan' FROM public.pelanggan WHERE id_member = 'PDR-003'
UNION ALL
SELECT 'RSV-005', id, 2, CURRENT_DATE,     '19:00', 3, FALSE, 0, 24000, 'Dipesan' FROM public.pelanggan WHERE id_member = 'PDR-011'
UNION ALL
SELECT 'RSV-006', id, 4, CURRENT_DATE + 1, '14:00', 2, FALSE, 0, 16000, 'Dipesan' FROM public.pelanggan WHERE id_member = 'PDR-014'
UNION ALL
SELECT 'RSV-007', id, 4, CURRENT_DATE - 2, '12:00', 6, FALSE, 0, 48000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-004'
UNION ALL
SELECT 'RSV-008', id, 4, CURRENT_DATE - 3, '12:00', 6, FALSE, 0, 48000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-004'
UNION ALL
SELECT 'RSV-009', id, 4, CURRENT_DATE - 4, '12:00', 5, FALSE, 0, 40000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-004'
UNION ALL
SELECT 'RSV-010', id, 4, CURRENT_DATE - 5, '12:00', 4, FALSE, 0, 32000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-004'
UNION ALL
SELECT 'RSV-011', id, 3, CURRENT_DATE - 2, '12:00', 5, FALSE, 0, 40000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-009'
UNION ALL
SELECT 'RSV-012', id, 3, CURRENT_DATE - 3, '12:00', 5, FALSE, 0, 40000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-009'
UNION ALL
SELECT 'RSV-013', id, 3, CURRENT_DATE - 4, '12:00', 5, FALSE, 0, 40000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-009'
UNION ALL
SELECT 'RSV-014', id, 3, CURRENT_DATE - 5, '12:00', 5, FALSE, 0, 40000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-009'
UNION ALL
SELECT 'RSV-015', id, 3, CURRENT_DATE - 6, '12:00', 3, FALSE, 0, 24000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-009'
UNION ALL
SELECT 'RSV-016', id, 5, CURRENT_DATE - 2, '12:00', 3, FALSE, 0, 24000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-011'
UNION ALL
SELECT 'RSV-017', id, 5, CURRENT_DATE - 3, '12:00', 3, FALSE, 0, 24000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-011'
UNION ALL
SELECT 'RSV-018', id, 5, CURRENT_DATE - 4, '12:00', 2, FALSE, 0, 16000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-011'
UNION ALL
SELECT 'RSV-019', id, 1, CURRENT_DATE - 2, '12:00', 4, FALSE, 0, 32000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-013'
UNION ALL
SELECT 'RSV-020', id, 1, CURRENT_DATE - 3, '12:00', 4, FALSE, 0, 32000, 'Selesai' FROM public.pelanggan WHERE id_member = 'PDR-013'
UNION ALL
SELECT 'RSV-021', id, 2, CURRENT_DATE - 1, '11:00', 2, FALSE, 0, 16000, 'Batal' FROM public.pelanggan WHERE id_member = 'PDR-007';

-- 3. Seed 1 E-Voucher VIP Aktif untuk Nadia (PDR-004)
INSERT INTO public.vip_vouchers (pelanggan_id, kode_voucher, status, tgl_terbit)
SELECT id, 'VCR-PDR004-01', 'Aktif', CURRENT_DATE FROM public.pelanggan WHERE id_member = 'PDR-004';

-- 4. Seed 4 Tiket Keluhan
INSERT INTO public.tiket_keluhan (no_tiket, pelanggan_id, kategori, kanal, isi, pic, status, waktu_masuk, waktu_balas, waktu_selesai, is_fcr, pic_notified)
SELECT 'TKT-001', id, 'Billing', 'WA', 'Tagihan lebih besar dari durasi main', 'Kasir', 'Selesai',
       NOW() - INTERVAL '48 hours', NOW() - INTERVAL '48 hours' + INTERVAL '8 minutes', NOW() - INTERVAL '48 hours' + INTERVAL '120 minutes', FALSE, TRUE
FROM public.pelanggan WHERE id_member = 'PDR-001'
UNION ALL
SELECT 'TKT-002', id, 'Antrean', 'WA', 'Antre lama saat akhir pekan', 'Admin', 'Diproses',
       NOW() - INTERVAL '25 hours', NOW() - INTERVAL '25 hours' + INTERVAL '25 minutes', NULL, FALSE, TRUE
FROM public.pelanggan WHERE id_member = 'PDR-006'
UNION ALL
SELECT 'TKT-003', id, 'Perangkat', 'WA', 'Controller unit 3 drift', 'Teknisi', 'Baru',
       NOW() - INTERVAL '3 hours', NULL, NULL, FALSE, FALSE
FROM public.pelanggan WHERE id_member = 'PDR-009'
UNION ALL
SELECT 'TKT-004', id, 'Lainnya', 'WA', 'Slot dipesan lewat WA belum dikonfirmasi', 'Admin', 'Selesai',
       NOW() - INTERVAL '72 hours', NOW() - INTERVAL '72 hours' + INTERVAL '6 minutes', NOW() - INTERVAL '72 hours' + INTERVAL '30 hours', FALSE, TRUE
FROM public.pelanggan WHERE id_member = 'PDR-012';

-- 5. Seed 3 Template Win-Back Bawaan
INSERT INTO public.winback_templates (nama_template, isi_pesan, is_default) VALUES
('Kangen Main 15%', 'Halo {nama}, kangen main di Rental PS Pandora? Ada diskon 15% khusus buat kamu minggu ini. Yuk booking slot favoritmu lewat WA ini!', TRUE),
('Mabar Akhir Pekan', 'Halo {nama}, akhir pekan seru bareng teman di Pandora! Pesan 3 jam langsung dapat prioritas unit PS5. Balas chat ini untuk reservasi ya.', FALSE),
('Rilis Game Baru', 'Halo {nama}, koleksi game PS5 terbaru (EA FC & Tekken update) sudah siap dimainkan di Pandora! Yuk cobain sekarang sebelum slot penuh.', FALSE);

-- 6. Seed 3 Respons Survei CSAT Contoh (5, 4, 5 -> rata-rata 4,67/5)
INSERT INTO public.survei_kepuasan (reservasi_id, pelanggan_id, skor_csat, komentar)
SELECT r.id, r.pelanggan_id, 5, 'Unit PS5 bersih, stik responsif, dan booking cepat tanpa antre.'
FROM public.reservasi r WHERE r.id_reservasi = 'RSV-001'
UNION ALL
SELECT r.id, r.pelanggan_id, 4, 'Suasana nyaman dan AC dingin, mantap buat mabar.'
FROM public.reservasi r WHERE r.id_reservasi = 'RSV-002'
UNION ALL
SELECT r.id, r.pelanggan_id, 5, 'Pelayanan kasir ramah dan tagihan transparan!'
FROM public.reservasi r WHERE r.id_reservasi = 'RSV-007';
