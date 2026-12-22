import type { Timestamp } from 'firebase/firestore';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'sofyanhadiprayitno@gmail.com';

export type ThemeColor = 'teal' | 'blue' | 'indigo' | 'amber' | 'rose' | 'slate';

export const THEME_OPTIONS: { id: ThemeColor; label: string; swatch: string }[] = [
  { id: 'teal', label: 'Hijau Toska', swatch: '#0f766e' },
  { id: 'blue', label: 'Biru Pemerintahan', swatch: '#1d4ed8' },
  { id: 'indigo', label: 'Nila Modern', swatch: '#4338ca' },
  { id: 'amber', label: 'Kuning Hangat', swatch: '#b45309' },
  { id: 'rose', label: 'Merah Marun', swatch: '#be123c' },
  { id: 'slate', label: 'Abu Elegan', swatch: '#334155' },
];

export type CoreMenuId =
  | 'dashboard'
  | 'residents'
  | 'mutations'
  | 'dues-bills'
  | 'dues-payments'
  | 'cashbook'
  | 'complaints'
  | 'letters'
  | 'patrol'
  | 'agendas'
  | 'activity-notes'
  | 'assets'
  | 'procurements'
  | 'social-aid'
  | 'contacts'
  | 'archives'
  | 'officers'
  | 'settings';

export type MenuId = CoreMenuId | `custom:${string}`;

export interface MenuDefinition {
  id: CoreMenuId;
  label: string;
  group: 'Utama' | 'Kependudukan' | 'Keuangan' | 'Layanan & Keamanan' | 'Kegiatan & Logistik' | 'Administrasi';
}

export const CORE_MENUS: MenuDefinition[] = [
  { id: 'dashboard', label: 'Dashboard RT/RW', group: 'Utama' },
  { id: 'residents', label: 'Data Warga', group: 'Kependudukan' },
  { id: 'mutations', label: 'Mutasi Warga', group: 'Kependudukan' },
  { id: 'dues-bills', label: 'Tagihan Iuran', group: 'Keuangan' },
  { id: 'dues-payments', label: 'Pembayaran Iuran', group: 'Keuangan' },
  { id: 'cashbook', label: 'Buku Kas & Pengeluaran', group: 'Keuangan' },
  { id: 'complaints', label: 'Pengaduan & Aspirasi', group: 'Layanan & Keamanan' },
  { id: 'letters', label: 'Surat Pengantar', group: 'Layanan & Keamanan' },
  { id: 'patrol', label: 'Jadwal Ronda', group: 'Layanan & Keamanan' },
  { id: 'agendas', label: 'Agenda & Program', group: 'Kegiatan & Logistik' },
  { id: 'activity-notes', label: 'Catatan Kegiatan', group: 'Kegiatan & Logistik' },
  { id: 'assets', label: 'Aset & Inventaris', group: 'Kegiatan & Logistik' },
  { id: 'procurements', label: 'Belanja & Penerimaan', group: 'Kegiatan & Logistik' },
  { id: 'social-aid', label: 'Bantuan Sosial', group: 'Kegiatan & Logistik' },
  { id: 'contacts', label: 'Kontak Penting', group: 'Administrasi' },
  { id: 'archives', label: 'Dokumen & Arsip', group: 'Administrasi' },
  { id: 'officers', label: 'Pengurus & Akun', group: 'Administrasi' },
  { id: 'settings', label: 'Pengaturan Aplikasi', group: 'Administrasi' },
];

export const ALL_CORE_PERMISSION_IDS: string[] = CORE_MENUS.map((m) => m.id);

export interface CustomMenuConfig {
  id: string;
  label: string;
  description: string;
}

export interface AppSettings {
  orgName: string;
  rtNumber?: string;
  rwNumber?: string;
  kelurahan?: string;
  kecamatan?: string;
  city?: string;
  address?: string;
  contactPhone?: string;
  contactEmail?: string;
  chairmanName?: string;
  themeColor: ThemeColor;
  customMenus: CustomMenuConfig[];
  customResidentFields: string[];
  updatedAt?: Timestamp;
  updatedBy?: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  orgName: 'RT 04 / RW 07 Harmoni',
  rtNumber: '04',
  rwNumber: '07',
  kelurahan: 'Suka Maju',
  kecamatan: 'Cidadap',
  city: 'Bandung',
  address: 'Jl. Melati Raya No. 12, Balai Warga Harmoni',
  contactPhone: '0812-3456-7890',
  contactEmail: 'pengurus@wargarapi.id',
  chairmanName: 'Ketua RT 04',
  themeColor: 'teal',
  customMenus: [],
  customResidentFields: ['Status Rumah', 'Nomor Kendaraan'],
};

export interface Officer {
  id: string;
  uid?: string;
  name: string;
  email: string;
  phone?: string;
  position: string;
  area?: string;
  status: 'Aktif' | 'Nonaktif';
  isAdmin: boolean;
  permissions: string[];
  authNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdBy?: string;
}

export interface OfficerInvite {
  id: string;
  email: string;
  name: string;
  phone?: string;
  position: string;
  area?: string;
  status: 'Aktif' | 'Nonaktif';
  isAdmin: boolean;
  permissions: string[];
  createdAt?: Timestamp;
  createdBy?: string;
}

export interface Resident {
  id: string;
  headName: string;
  address?: string;
  blockHouse?: string;
  phone?: string;
  familyCount: number;
  moveInDate?: string;
  domicileStatus: 'Aktif' | 'Kontrak' | 'Pindah' | 'Sementara';
  notes?: string;
  customFields?: Record<string, string>;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdBy?: string;
}

export interface MutationRecord {
  id: string;
  residentName: string;
  mutationType: 'Masuk' | 'Pindah' | 'Ubah Alamat' | 'Ubah Kontak' | 'Ubah Keluarga';
  previousInfo?: string;
  newInfo?: string;
  effectiveDate: string;
  notes?: string;
  status: 'Menunggu' | 'Diproses' | 'Selesai';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdBy?: string;
}

export interface DuesBill {
  id: string;
  period: string;
  duesType: string;
  residentName: string;
  address?: string;
  amount: number;
  paidAmount: number;
  dueDate?: string;
  status: 'Belum Dibayar' | 'Sebagian' | 'Lunas' | 'Dibebaskan';
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdBy?: string;
}

export interface DuesPayment {
  id: string;
  billId?: string;
  paymentDate: string;
  amount: number;
  residentName: string;
  duesType: string;
  period: string;
  method: 'Tunai' | 'Transfer Bank' | 'QRIS' | 'Lainnya';
  receiptNo?: string;
  receiverName?: string;
  notes?: string;
  createdAt?: Timestamp;
  createdBy?: string;
}

export interface CashTransaction {
  id: string;
  date: string;
  txType: 'Pemasukan' | 'Pengeluaran';
  category: string;
  description: string;
  amount: number;
  receiptNo?: string;
  payee?: string;
  approvedBy?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdBy?: string;
}

export interface Complaint {
  id: string;
  reporterName: string;
  contact?: string;
  category?: string;
  location?: string;
  description: string;
  handlerName?: string;
  status: 'Baru' | 'Diproses' | 'Selesai' | 'Ditutup';
  followUpNotes?: string;
  reportDate: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdBy?: string;
}

export interface LetterRecord {
  id: string;
  applicantName: string;
  address?: string;
  purpose: string;
  letterType: string;
  letterNumber?: string;
  requestDate: string;
  issueDate?: string;
  signerName?: string;
  status: 'Diajukan' | 'Diverifikasi' | 'Diterbitkan' | 'Ditolak';
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdBy?: string;
}

export interface PatrolSchedule {
  id: string;
  date: string;
  shiftGroup: string;
  officerNames: string;
  startTime?: string;
  endTime?: string;
  patrolArea?: string;
  attendanceStatus: 'Terjadwal' | 'Hadir' | 'Sebagian Hadir' | 'Tidak Hadir';
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdBy?: string;
}

export interface AgendaItem {
  id: string;
  itemKind: 'Agenda' | 'Program';
  title: string;
  category?: string;
  dateOrTarget?: string;
  time?: string;
  location?: string;
  coordinator?: string;
  field?: string;
  budget?: number;
  status: 'Terjadwal' | 'Berjalan' | 'Selesai' | 'Ditunda';
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdBy?: string;
}

export interface ActivityNote {
  id: string;
  date: string;
  activityName: string;
  location?: string;
  participantCount: number;
  decisions?: string;
  obstacles?: string;
  followUp?: string;
  authorName?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdBy?: string;
}

export interface AssetItem {
  id: string;
  itemKind: 'Fasilitas' | 'Barang';
  name: string;
  category?: string;
  location?: string;
  quantity: number;
  availableQty: number;
  condition: 'Baik' | 'Perlu Perbaikan' | 'Rusak' | 'Dihapuskan';
  custodian?: string;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdBy?: string;
}

export interface AssetTransaction {
  id: string;
  assetId: string;
  assetName: string;
  txType: 'Masuk' | 'Dipinjam' | 'Dikembalikan' | 'Dihapuskan';
  quantity: number;
  borrowerName?: string;
  dueDate?: string;
  txDate: string;
  notes?: string;
  createdAt?: Timestamp;
  createdBy?: string;
}

export interface ImportantContact {
  id: string;
  serviceName: string;
  category: 'Keamanan' | 'Kebersihan' | 'Kesehatan' | 'Kedaruratan' | 'Layanan Lain';
  phone: string;
  address?: string;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdBy?: string;
}

export interface ProcurementRecord {
  id: string;
  recordType: 'Usulan Belanja' | 'Penerimaan Barang';
  itemName: string;
  quantity: number;
  unit?: string;
  estimatedCost?: number;
  vendorOrSource?: string;
  personName?: string;
  condition?: string;
  status: 'Diusulkan' | 'Disetujui' | 'Ditolak' | 'Dibeli' | 'Diterima';
  date: string;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdBy?: string;
}

export interface SocialAidRecord {
  id: string;
  programName: string;
  recipientName: string;
  address?: string;
  aidType?: string;
  valueOrItem?: string;
  approverName?: string;
  status: 'Diusulkan' | 'Disetujui' | 'Disalurkan' | 'Ditolak';
  date: string;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdBy?: string;
}

export interface ArchiveDoc {
  id: string;
  title: string;
  category: 'Surat' | 'Notulen' | 'Keuangan' | 'Kegiatan' | 'Aset' | 'Data Warga' | 'Lainnya';
  docNumber?: string;
  period?: string;
  uploaderName?: string;
  description?: string;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  externalUrl?: string;
  hasBlob: boolean;
  createdAt?: Timestamp;
  createdBy?: string;
}

export interface CustomEntry {
  id: string;
  menuId: string;
  title: string;
  date: string;
  category?: string;
  status?: string;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdBy?: string;
}
