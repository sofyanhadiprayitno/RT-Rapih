import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { Download, Pencil, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampNum, clampStr, exportToCsv, formatDateId, formatRupiah, statusTextColor, todayIso } from '../lib/format';
import { useApp } from '../context/AppContext';
import type { CashTransaction } from '../types';
import {
  ConfirmDialog,
  EmptyState,
  FormActions,
  FormField,
  Modal,
  PageHeader,
  SearchInput,
  SegmentedTabs,
  SelectInput,
  TableSkeleton,
  TextareaInput,
  TextInput,
} from '../components/UI';

export function CashbookView() {
  const { user, officer, isAdmin, showToast } = useApp();
  const [items, setItems] = useState<CashTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'Semua' | CashTransaction['txType']>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CashTransaction | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CashTransaction | null>(null);

  const [form, setForm] = useState({
    date: todayIso(),
    txType: 'Pemasukan' as CashTransaction['txType'],
    category: 'Iuran Warga',
    description: '',
    amount: '',
    receiptNo: '',
    payee: '',
    approvedBy: officer?.name || '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'cashTransactions'), orderBy('date', 'desc'), limit(300)));
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CashTransaction, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'cashTransactions');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totals = useMemo(() => {
    const pemasukan = items.filter((i) => i.txType === 'Pemasukan').reduce((a, b) => a + (b.amount || 0), 0);
    const pengeluaran = items.filter((i) => i.txType === 'Pengeluaran').reduce((a, b) => a + (b.amount || 0), 0);
    return { pemasukan, pengeluaran, saldo: pemasukan - pengeluaran };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((t) => {
      if (typeFilter !== 'Semua' && t.txType !== typeFilter) return false;
      if (!q) return true;
      return (
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.receiptNo || '').toLowerCase().includes(q) ||
        (t.payee || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, typeFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      date: todayIso(),
      txType: 'Pemasukan',
      category: 'Iuran Warga',
      description: '',
      amount: '',
      receiptNo: '',
      payee: '',
      approvedBy: officer?.name || '',
    });
    setModalOpen(true);
  };

  const openEdit = (t: CashTransaction) => {
    setEditing(t);
    setForm({
      date: t.date,
      txType: t.txType,
      category: t.category,
      description: t.description,
      amount: String(t.amount),
      receiptNo: t.receiptNo || '',
      payee: t.payee || '',
      approvedBy: t.approvedBy || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.description.trim()) return;
    setSaving(true);
    const payload = {
      date: clampStr(form.date, 20),
      txType: form.txType,
      category: clampStr(form.category, 80),
      description: clampStr(form.description, 300),
      amount: clampNum(form.amount, 1, 10000000000),
      receiptNo: clampStr(form.receiptNo, 60),
      payee: clampStr(form.payee, 120),
      approvedBy: clampStr(form.approvedBy, 100),
      updatedAt: serverTimestamp(),
    };
    try {
      if (editing) {
        await updateDoc(doc(db, 'cashTransactions', editing.id), payload);
        showToast('Transaksi kas diperbarui.');
      } else {
        await addDoc(collection(db, 'cashTransactions'), {
          ...payload,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
        showToast('Transaksi kas baru berhasil dicatat.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'cashTransactions');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'cashTransactions', deleteTarget.id));
      showToast('Transaksi kas dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `cashTransactions/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    exportToCsv(
      `buku-kas-${todayIso()}.csv`,
      ['Tanggal', 'Jenis', 'Kategori', 'Keterangan', 'Nominal', 'No. Bukti', 'Penerima', 'Disetujui Oleh'],
      filtered.map((t) => [t.date, t.txType, t.category, t.description, t.amount, t.receiptNo || '', t.payee || '', t.approvedBy || ''])
    );
    showToast('Buku kas berhasil diunduh ke CSV.');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Buku Kas & Pengeluaran"
        subtitle="Pencatatan arus pemasukan dan pengeluaran keuangan lingkungan RT/RW."
        primaryAction={{ label: 'Catat Transaksi', onClick: openCreate }}
        secondaryActions={
          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Unduh CSV
          </button>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Total Pemasukan</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-emerald-700">{formatRupiah(totals.pemasukan)}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Total Pengeluaran</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-rose-700">{formatRupiah(totals.pengeluaran)}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Saldo Kas Bersih</p>
          <p className={`text-xl font-semibold font-mono tabular-nums ${totals.saldo < 0 ? 'text-rose-700' : 'text-slate-900'}`}>
            {formatRupiah(totals.saldo)}
          </p>
        </div>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Cari keterangan, kategori, atau bukti..." />
        <SegmentedTabs
          value={typeFilter}
          onChange={setTypeFilter}
          options={[
            { value: 'Semua', label: 'Semua', count: items.length },
            { value: 'Pemasukan', label: 'Pemasukan', count: items.filter((i) => i.txType === 'Pemasukan').length },
            { value: 'Pengeluaran', label: 'Pengeluaran', count: items.filter((i) => i.txType === 'Pengeluaran').length },
          ]}
        />
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada transaksi kas"
          description="Catat setiap pemasukan dan pengeluaran lengkap dengan kategori, nomor bukti, penerima, dan persetujuan pengurus."
          actionLabel="Catat Transaksi Pertama"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Jenis</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3">Keterangan &amp; Bukti</th>
                  <th className="px-4 py-3">Penerima / Persetujuan</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateId(t.date)}
                    </td>
                    <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${statusTextColor(t.txType)}`}>
                      {t.txType}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{t.category}</td>
                    <td className="px-4 py-3">
                      <p className="text-slate-900">{t.description}</p>
                      {t.receiptNo && <p className="text-xs font-mono text-slate-400">{t.receiptNo}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p>{t.payee || '-'}</p>
                      {t.approvedBy && <p className="text-slate-400">Disetujui: {t.approvedBy}</p>}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                        t.txType === 'Pemasukan' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {t.txType === 'Pemasukan' ? '+' : '-'}
                      {formatRupiah(t.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => openEdit(t)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer" title="Ubah">
                          <Pencil className="w-4 h-4" />
                        </button>
                        {isAdmin && (
                          <button type="button" onClick={() => setDeleteTarget(t)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer" title="Hapus">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Ubah Transaksi Kas' : 'Catat Transaksi Kas'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Tanggal" required>
              <TextInput type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </FormField>
            <FormField label="Jenis Transaksi" required>
              <SelectInput value={form.txType} onChange={(e) => setForm({ ...form, txType: e.target.value as CashTransaction['txType'] })}>
                <option value="Pemasukan">Pemasukan</option>
                <option value="Pengeluaran">Pengeluaran</option>
              </SelectInput>
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Kategori" required>
              <TextInput required maxLength={80} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Kebersihan, Keamanan, Kegiatan..." />
            </FormField>
            <FormField label="Nominal (Rp)" required>
              <TextInput type="number" min={1} required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Keterangan Transaksi" required>
            <TextareaInput rows={2} required maxLength={300} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Nomor Bukti">
              <TextInput maxLength={60} value={form.receiptNo} onChange={(e) => setForm({ ...form, receiptNo: e.target.value })} />
            </FormField>
            <FormField label="Pihak Penerima">
              <TextInput maxLength={120} value={form.payee} onChange={(e) => setForm({ ...form, payee: e.target.value })} />
            </FormField>
            <FormField label="Pengurus Penyetuju">
              <TextInput maxLength={100} value={form.approvedBy} onChange={(e) => setForm({ ...form, approvedBy: e.target.value })} />
            </FormField>
          </div>
          <FormActions onCancel={() => setModalOpen(false)} loading={saving} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Transaksi Kas"
        description={`Hapus transaksi "${deleteTarget?.description}" sebesar ${formatRupiah(deleteTarget?.amount || 0)}?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
