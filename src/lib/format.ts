export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatDateId(dateStr?: string): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function currentPeriod(): string {
  return new Date().toISOString().slice(0, 7);
}

export function clampStr(val: string | undefined | null, maxLen: number): string {
  if (!val) return '';
  return val.trim().slice(0, maxLen);
}

export function clampNum(val: number | string | undefined | null, min: number, max: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function slugifyId(text: string): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || `menu-${Date.now().toString(36)}`;
}

export function statusTextColor(status: string): string {
  switch (status) {
    case 'Aktif':
    case 'Lunas':
    case 'Selesai':
    case 'Diterbitkan':
    case 'Hadir':
    case 'Baik':
    case 'Disetujui':
    case 'Disalurkan':
    case 'Diterima':
    case 'Dibeli':
    case 'Pemasukan':
    case 'Masuk':
    case 'Dikembalikan':
      return 'text-emerald-700';
    case 'Sebagian':
    case 'Sebagian Hadir':
    case 'Diproses':
    case 'Berjalan':
    case 'Kontrak':
    case 'Sementara':
    case 'Diverifikasi':
    case 'Perlu Perbaikan':
    case 'Menunggu':
    case 'Diajukan':
    case 'Diusulkan':
    case 'Terjadwal':
    case 'Dipinjam':
    case 'Baru':
      return 'text-amber-700';
    case 'Belum Dibayar':
    case 'Pindah':
    case 'Ditolak':
    case 'Tidak Hadir':
    case 'Rusak':
    case 'Dihapuskan':
    case 'Pengeluaran':
      return 'text-rose-700';
    default:
      return 'text-slate-600';
  }
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (cell: string | number): string => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function safeExternalUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
