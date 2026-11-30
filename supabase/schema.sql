-- ============================================================================
-- Pandora CRM Final (Supabase Edition) — Database Schema & RLS Policies
-- Kelompok 67 — Rental PS Pandora
-- Privasi Pelanggan: Nomor WhatsApp disimpan sebagai hash SHA-256 (satu arah)
-- + versi tersamarkan (masking), tanpa menyimpan nomor asli (zero plaintext).
-- Jalankan script ini di Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- ============================================================================

-- 1. Tabel Pengaturan Sistem (single-row config)
CREATE TABLE IF NOT EXISTS public.settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  tarif_per_jam INT NOT NULL DEFAULT 8000 CHECK (tarif_per_jam > 0),
  jumlah_unit INT NOT NULL DEFAULT 6 CHECK (jumlah_unit >= 1),
  batas_pasif_hari INT NOT NULL DEFAULT 14 CHECK (batas_pasif_hari >= 1),
  batas_vip_jam INT NOT NULL DEFAULT 20 CHECK (batas_vip_jam >= 1),
  sla_respon_menit INT NOT NULL DEFAULT 10 CHECK (sla_respon_menit >= 1),
  sla_selesai_jam INT NOT NULL DEFAULT 24 CHECK (sla_selesai_jam >= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 2. Tabel Pelanggan (WO1 — Zero Plaintext WA: hanya hash SHA-256 & masking)
CREATE TABLE IF NOT EXISTS public.pelanggan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_member TEXT UNIQUE NOT NULL,
  nama TEXT NOT NULL,
  no_wa_hash TEXT UNIQUE NOT NULL CHECK (no_wa_hash ~ '^[a-f0-9]{64}$'),
  no_wa_masked TEXT NOT NULL,
  segmen TEXT NOT NULL CHECK (segmen IN ('Reguler', 'VIP', 'Ketua Komunitas')),
  setuju_promo BOOLEAN NOT NULL DEFAULT TRUE,
  tgl_daftar DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Pastikan tabel pelanggan lama (yang masih memiliki kolom no_wa) ikut termigrasi otomatis
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pelanggan' AND column_name = 'no_wa_hash'
  ) THEN
    ALTER TABLE public.pelanggan ADD COLUMN no_wa_hash TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pelanggan' AND column_name = 'no_wa_masked'
  ) THEN
    ALTER TABLE public.pelanggan ADD COLUMN no_wa_masked TEXT;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pelanggan' AND column_name = 'no_wa'
  ) THEN
    UPDATE public.pelanggan
    SET
      no_wa_hash = encode(sha256(convert_to('pandora-crm-pdp-pepper-v1:' || no_wa, 'UTF8')), 'hex'),
      no_wa_masked = CASE
        WHEN length(no_wa) > 9 THEN left(no_wa, 5) || '****' || right(no_wa, 4)
        ELSE no_wa
      END
    WHERE no_wa_hash IS NULL OR no_wa_masked IS NULL;

    ALTER TABLE public.pelanggan DROP COLUMN no_wa;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.pelanggan WHERE no_wa_hash IS NULL OR no_wa_masked IS NULL) THEN
    ALTER TABLE public.pelanggan
      ALTER COLUMN no_wa_hash SET NOT NULL,
      ALTER COLUMN no_wa_masked SET NOT NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pelanggan_no_wa_hash_key') THEN
    ALTER TABLE public.pelanggan ADD CONSTRAINT pelanggan_no_wa_hash_key UNIQUE (no_wa_hash);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pelanggan_no_wa_hash_hex_check') THEN
    ALTER TABLE public.pelanggan ADD CONSTRAINT pelanggan_no_wa_hash_hex_check CHECK (no_wa_hash ~ '^[a-f0-9]{64}$');
  END IF;
END $$;

-- 3. Tabel Reservasi & Billing (WO2)
CREATE TABLE IF NOT EXISTS public.reservasi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_reservasi TEXT UNIQUE NOT NULL,
  pelanggan_id UUID NOT NULL REFERENCES public.pelanggan(id) ON DELETE CASCADE,
  unit INT NOT NULL CHECK (unit >= 1),
  tanggal DATE NOT NULL,
  jam_mulai TIME NOT NULL,
  durasi_jam INT NOT NULL CHECK (durasi_jam BETWEEN 1 AND 12),
  voucher_dipakai BOOLEAN NOT NULL DEFAULT FALSE,
  diskon_rp INT NOT NULL DEFAULT 0,
  total_rp INT NOT NULL CHECK (total_rp >= 0),
  status TEXT NOT NULL DEFAULT 'Dipesan' CHECK (status IN ('Dipesan', 'Selesai', 'Batal')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Tabel Keluhan & Tiket (WT1)
CREATE TABLE IF NOT EXISTS public.tiket_keluhan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  no_tiket TEXT UNIQUE NOT NULL,
  pelanggan_id UUID REFERENCES public.pelanggan(id) ON DELETE SET NULL,
  kategori TEXT NOT NULL CHECK (kategori IN ('Billing', 'Antrean', 'Perangkat', 'Lainnya')),
  kanal TEXT NOT NULL CHECK (kanal IN ('WA', 'Lisan', 'Instagram')),
  isi TEXT NOT NULL,
  pic TEXT NOT NULL CHECK (pic IN ('Kasir', 'Admin', 'Teknisi')),
  status TEXT NOT NULL DEFAULT 'Baru' CHECK (status IN ('Baru', 'Diproses', 'Selesai')),
  waktu_masuk TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  waktu_balas TIMESTAMPTZ,
  waktu_selesai TIMESTAMPTZ,
  is_fcr BOOLEAN NOT NULL DEFAULT FALSE,
  pic_notified BOOLEAN NOT NULL DEFAULT FALSE
);

-- 5. Tabel Multi-Template Win-Back (ST2 - Masukan UAT Kasir)
CREATE TABLE IF NOT EXISTS public.winback_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama_template TEXT NOT NULL,
  isi_pesan TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Tabel Log Pengiriman Win-Back (ST2)
CREATE TABLE IF NOT EXISTS public.winback_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pelanggan_id UUID NOT NULL REFERENCES public.pelanggan(id) ON DELETE CASCADE,
  template_id UUID REFERENCES public.winback_templates(id) ON DELETE SET NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Tabel E-Voucher VIP (ST1)
CREATE TABLE IF NOT EXISTS public.vip_vouchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pelanggan_id UUID NOT NULL REFERENCES public.pelanggan(id) ON DELETE CASCADE,
  kode_voucher TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'Aktif' CHECK (status IN ('Aktif', 'Terpakai')),
  tgl_terbit DATE NOT NULL DEFAULT CURRENT_DATE,
  used_reservasi_id UUID REFERENCES public.reservasi(id) ON DELETE SET NULL
);

-- 8. Tabel Survei Kepuasan Pasca-Main (WT2 - Tindak Lanjut 13.3 #2)
CREATE TABLE IF NOT EXISTS public.survei_kepuasan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservasi_id UUID UNIQUE REFERENCES public.reservasi(id) ON DELETE CASCADE,
  pelanggan_id UUID NOT NULL REFERENCES public.pelanggan(id) ON DELETE CASCADE,
  skor_csat INT NOT NULL CHECK (skor_csat BETWEEN 1 AND 5),
  komentar TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indeks performa query relasional & blind-index lookup
CREATE INDEX IF NOT EXISTS idx_pelanggan_no_wa_hash ON public.pelanggan(no_wa_hash);
CREATE INDEX IF NOT EXISTS idx_reservasi_pelanggan ON public.reservasi(pelanggan_id);
CREATE INDEX IF NOT EXISTS idx_reservasi_tanggal_unit ON public.reservasi(tanggal, unit);
CREATE INDEX IF NOT EXISTS idx_tiket_status ON public.tiket_keluhan(status);
CREATE INDEX IF NOT EXISTS idx_winback_logs_pelanggan ON public.winback_logs(pelanggan_id);
CREATE INDEX IF NOT EXISTS idx_vip_vouchers_pelanggan ON public.vip_vouchers(pelanggan_id);

-- Aktifkan Realtime pada tabel tiket_keluhan & reservasi secara idempoten
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'tiket_keluhan'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tiket_keluhan;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'reservasi'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.reservasi;
  END IF;
END $$;

-- Aktifkan Row Level Security (RLS) untuk seluruh tabel
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pelanggan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservasi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tiket_keluhan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winback_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.winback_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vip_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.survei_kepuasan ENABLE ROW LEVEL SECURITY;

-- Kebijakan RLS: Hanya pengguna terautentikasi (Admin/Kasir Demo) yang dapat CRUD
DROP POLICY IF EXISTS "auth_all_settings" ON public.settings;
CREATE POLICY "auth_all_settings" ON public.settings FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "auth_all_pelanggan" ON public.pelanggan;
CREATE POLICY "auth_all_pelanggan" ON public.pelanggan FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "auth_all_reservasi" ON public.reservasi;
CREATE POLICY "auth_all_reservasi" ON public.reservasi FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "auth_all_tiket" ON public.tiket_keluhan;
CREATE POLICY "auth_all_tiket" ON public.tiket_keluhan FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "auth_all_templates" ON public.winback_templates;
CREATE POLICY "auth_all_templates" ON public.winback_templates FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "auth_all_winback_logs" ON public.winback_logs;
CREATE POLICY "auth_all_winback_logs" ON public.winback_logs FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "auth_all_vouchers" ON public.vip_vouchers;
CREATE POLICY "auth_all_vouchers" ON public.vip_vouchers FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "auth_all_survei" ON public.survei_kepuasan;
CREATE POLICY "auth_all_survei" ON public.survei_kepuasan FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Segarkan schema cache PostgREST agar kolom baru langsung dikenali API
NOTIFY pgrst, 'reload schema';
