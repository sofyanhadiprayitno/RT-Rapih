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
import { Pencil, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampNum, clampStr, currentPeriod, formatDateId, formatRupiah, statusTextColor, todayIso } from '../lib/format';
import { useApp } from '../context/AppContext';
import type { DuesBill } from '../types';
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

const STATUSES: DuesBill['status'][] = ['Belum Dibayar', 'Sebagian', 'Lunas', 'Dibebaskan'];

export function DuesBillsView() {
  const { user, showToast } = useApp();
  const [items, setItems] = useState<DuesBill[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | DuesBill['status']>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DuesBill | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DuesBill | null>(null);

  const [form, setForm] = useState({
    period: currentPeriod(),
    duesType: 'Iuran Keamanan & Kebersihan',
    residentName: '',
    address: '',
    amount: '100000',
    paidAmount: '0',
    dueDate: todayIso(),
    status: 'Belum Dibayar' as DuesBill['status'],
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'duesBills'), orderBy('period', 'desc'), limit(300)));
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DuesBill, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'duesBills');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((b) => {
      if (statusFilter !== 'Semua' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.residentName.toLowerCase().includes(q) ||
        b.duesType.toLowerCase().includes(q) ||
        b.period.toLowerCase().includes(q) ||
        (b.address || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const summary = useMemo(() => {
    const totalBilled = filtered.reduce((a, b) => a + (b.amount || 0), 0);
    const totalPaid = filtered.reduce((a, b) => a + (b.paidAmount || 0), 0);
    const remaining = filtered
      .filter((b) => b.status === 'Belum Dibayar' || b.status === 'Sebagian')
      .reduce((a, b) => a + Math.max(0, (b.amount || 0) - (b.paidAmount || 0)), 0);
    return { totalBilled, totalPaid, remaining };
  }, [filtered]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      period: currentPeriod(),
      duesType: 'Iuran Keamanan & Kebersihan',
      residentName: '',
      address: '',
      amount: '100000',
      paidAmount: '0',
      dueDate: todayIso(),
      status: 'Belum Dibayar',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (b: DuesBill) => {
    setEditing(b);
    setForm({
      period: b.period,
      duesType: b.duesType,
      residentName: b.residentName,
      address: b.address || '',
      amount: String(b.amount || 0),
      paidAmount: String(b.paidAmount || 0),
      dueDate: b.dueDate || '',
      status: b.status,
      notes: b.notes || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.residentName.trim()) return;
    setSaving(true);
    const payload = {
      period: clampStr(form.period, 40),
      duesType: clampStr(form.duesType, 80),
      residentName: clampStr(form.residentName, 120),
      address: clampStr(form.address, 200),
      amount: clampNum(form.amount, 0, 1000000000),
      paidAmount: clampNum(form.paidAmount, 0, 1000000000),
      dueDate: clampStr(form.dueDate, 20),
      status: form.status,
      notes: clampStr(form.notes, 500),
      updatedAt: serverTimestamp(),
    };
    try {
      if (editing) {
        await updateDoc(doc(db, 'duesBills', editing.id), payload);
        showToast('Tagihan iuran diperbarui.');
      } else {
        await addDoc(collection(db, 'duesBills'), {
          ...payload,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
        showToast('Tagihan iuran baru dibuat.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'duesBills');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'duesBills', deleteTarget.id));
      showToast('Tagihan iuran dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `duesBills/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tagihan Iuran"
        subtitle={`Total tagihan ${formatRupiah(summary.totalBilled)} · Terbayar ${formatRupiah(summary.totalPaid)} · Sisa belum lunas ${formatRupiah(summary.remaining)}`}
        primaryAction={{ label: 'Buat Tagihan', onClick: openCreate }}
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Cari warga, jenis iuran, atau periode..." />
        <SegmentedTabs
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'Semua', label: 'Semua', count: items.length },
            ...STATUSES.map((s) => ({ value: s, label: s, count: items.filter((i) => i.status === s).length })),
          ]}
        />
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada tagihan iuran"
          description="Tambahkan tagihan bulanan atau insidental untuk setiap warga beserta jatuh tempo dan statusnya."
          actionLabel="Buat Tagihan Pertama"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="px-4 py-3">Periode</th>
                  <th className="px-4 py-3">Warga</th>
                  <th className="px-4 py-3">Jenis Iuran</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                  <th className="px-4 py-3 text-right">Terbayar</th>
                  <th className="px-4 py-3">Jatuh Tempo</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">{b.period}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{b.residentName}</p>
                      <p className="text-xs text-slate-500 truncate max-w-[200px]">{b.address || '-'}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{b.duesType}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatRupiah(b.amount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatRupiah(b.paidAmount)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateId(b.dueDate)}
                    </td>
                    <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${statusTextColor(b.status)}`}>
                      {b.status}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => openEdit(b)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer" title="Ubah">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(b)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer" title="Hapus">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Ubah Tagihan Iuran' : 'Buat Tagihan Iuran'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Periode (YYYY-MM / label)" required>
              <TextInput required maxLength={40} value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} placeholder="2026-12" />
            </FormField>
            <FormField label="Jenis Iuran" required>
              <TextInput required maxLength={80} value={form.duesType} onChange={(e) => setForm({ ...form, duesType: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Warga" required>
              <TextInput required maxLength={120} value={form.residentName} onChange={(e) => setForm({ ...form, residentName: e.target.value })} />
            </FormField>
            <FormField label="Alamat / Blok">
              <TextInput maxLength={200} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Nominal Tagihan (Rp)" required>
              <TextInput type="number" min={0} required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </FormField>
            <FormField label="Sudah Dibayar (Rp)" required>
              <TextInput type="number" min={0} required value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: e.target.value })} />
            </FormField>
            <FormField label="Jatuh Tempo">
              <TextInput type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Status Tagihan" required>
            <SelectInput value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as DuesBill['status'] })}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </SelectInput>
          </FormField>
          <FormField label="Catatan">
            <TextareaInput rows={2} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <FormActions onCancel={() => setModalOpen(false)} loading={saving} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Tagihan Iuran"
        description={`Hapus tagihan ${deleteTarget?.duesType} periode ${deleteTarget?.period} untuk ${deleteTarget?.residentName}?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
