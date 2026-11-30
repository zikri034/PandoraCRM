export type SegmenMember = 'Reguler' | 'VIP' | 'Ketua Komunitas';
export type StatusReservasi = 'Dipesan' | 'Selesai' | 'Batal';
export type KategoriTiket = 'Billing' | 'Antrean' | 'Perangkat' | 'Lainnya';
export type KanalTiket = 'WA' | 'Lisan' | 'Instagram';
export type PicTiket = 'Kasir' | 'Admin' | 'Teknisi';
export type StatusTiket = 'Baru' | 'Diproses' | 'Selesai';
export type StatusVoucher = 'Aktif' | 'Terpakai';

export interface Settings {
  id: number;
  tarif_per_jam: number;
  jumlah_unit: number;
  batas_pasif_hari: number;
  batas_vip_jam: number;
  sla_respon_menit: number;
  sla_selesai_jam: number;
  updated_at: string;
}

export interface Pelanggan {
  id: string;
  id_member: string;
  nama: string;
  no_wa_hash: string;
  no_wa_masked: string;
  segmen: SegmenMember;
  setuju_promo: boolean;
  tgl_daftar: string;
  created_at: string;
}

export interface Reservasi {
  id: string;
  id_reservasi: string;
  pelanggan_id: string;
  unit: number;
  tanggal: string;
  jam_mulai: string;
  durasi_jam: number;
  voucher_dipakai: boolean;
  diskon_rp: number;
  total_rp: number;
  status: StatusReservasi;
  created_at: string;
}

export interface TiketKeluhan {
  id: string;
  no_tiket: string;
  pelanggan_id: string | null;
  kategori: KategoriTiket;
  kanal: KanalTiket;
  isi: string;
  pic: PicTiket;
  status: StatusTiket;
  waktu_masuk: string;
  waktu_balas: string | null;
  waktu_selesai: string | null;
  is_fcr: boolean;
  pic_notified: boolean;
}

export interface WinbackTemplate {
  id: string;
  nama_template: string;
  isi_pesan: string;
  is_default: boolean;
  created_at: string;
}

export interface WinbackLog {
  id: string;
  pelanggan_id: string;
  template_id: string | null;
  sent_at: string;
}

export interface VipVoucher {
  id: string;
  pelanggan_id: string;
  kode_voucher: string;
  status: StatusVoucher;
  tgl_terbit: string;
  used_reservasi_id: string | null;
}

export interface SurveiKepuasan {
  id: string;
  reservasi_id: string;
  pelanggan_id: string;
  skor_csat: number;
  komentar: string | null;
  created_at: string;
}

export interface CrmDataset {
  settings: Settings;
  pelanggan: Pelanggan[];
  reservasi: Reservasi[];
  tiket_keluhan: TiketKeluhan[];
  winback_templates: WinbackTemplate[];
  winback_logs: WinbackLog[];
  vip_vouchers: VipVoucher[];
  survei_kepuasan: SurveiKepuasan[];
}

export type ActiveTab =
  | 'pelanggan'
  | 'reservasi'
  | 'keluhan'
  | 'winback'
  | 'poin'
  | 'csat'
  | 'dashboard'
  | 'settings';
