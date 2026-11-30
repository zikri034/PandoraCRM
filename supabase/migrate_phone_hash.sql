-- ============================================================================
-- Migrasi Database Lama -> Zero Plaintext Hashing (SHA-256 + Masking)
-- Jalankan script ini di Supabase SQL Editor JIKA Anda sudah menjalankan
-- schema.sql versi sebelumnya yang masih memiliki kolom plaintext `no_wa`.
-- ============================================================================

DO $$
BEGIN
  -- 1. Tambahkan kolom no_wa_hash & no_wa_masked jika belum ada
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

  -- 2. Konversi data lama no_wa -> SHA-256 hash + masking, lalu hapus kolom no_wa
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
END $$;

-- 3. Terapkan constraint NOT NULL, format SHA-256 hex, dan UNIQUE
ALTER TABLE public.pelanggan
  ALTER COLUMN no_wa_hash SET NOT NULL,
  ALTER COLUMN no_wa_masked SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'pelanggan_no_wa_hash_key'
  ) THEN
    ALTER TABLE public.pelanggan ADD CONSTRAINT pelanggan_no_wa_hash_key UNIQUE (no_wa_hash);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'pelanggan_no_wa_hash_hex_check'
  ) THEN
    ALTER TABLE public.pelanggan ADD CONSTRAINT pelanggan_no_wa_hash_hex_check CHECK (no_wa_hash ~ '^[a-f0-9]{64}$');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_pelanggan_no_wa_hash ON public.pelanggan(no_wa_hash);

-- Paksa PostgREST API menyegarkan schema cache segera setelah migrasi
NOTIFY pgrst, 'reload schema';
