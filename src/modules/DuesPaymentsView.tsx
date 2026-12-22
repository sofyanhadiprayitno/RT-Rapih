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
import { Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampNum, clampStr, currentPeriod, formatDateId, formatRupiah, todayIso } from '../lib/format';
import { useApp } from '../context/AppContext';
import type { DuesBill, DuesPayment } from '../types';
import {
  ConfirmDialog,
  EmptyState,
  FormActions,
  FormField,
  Modal,
  PageHeader,
  SearchInput,
  SelectInput,
  TableSkeleton,
  TextareaInput,
  TextInput,
} from '../components/UI';

const METHODS: DuesPayment['method'][] = ['Tunai', 'Transfer Bank', 'QRIS', 'Lainnya'];

export function DuesPaymentsView() {
  const { user, officer, isAdmin, showToast } = useApp();
  const [items, setItems] = useState<DuesPayment[]>([]);
  const [bills, setBills] = useState<DuesBill[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DuesPayment | null>(null);

  const [form, setForm] = useState({
    billId: '',
    paymentDate: todayIso(),
    residentName: '',
    duesType: 'Iuran Keamanan & Kebersihan',
    period: currentPeriod(),
    amount: '100000',
    method: 'Tunai' as DuesPayment['method'],
    receiptNo: '',
    receiverName: officer?.name || '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [paySnap, billSnap] = await Promise.all([
        getDocs(query(collection(db, 'duesPayments'), orderBy('paymentDate', 'desc'), limit(300))),
        getDocs(query(collection(db, 'duesBills'), limit(300))),
      ]);
      setItems(paySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DuesPayment, 'id'>) })));
      setBills(billSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DuesBill, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'duesPayments');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((p) => {
      if (!q) return true;
      return (
        p.residentName.toLowerCase().includes(q) ||
        p.duesType.toLowerCase().includes(q) ||
        p.period.toLowerCase().includes(q) ||
        (p.receiptNo || '').toLowerCase().includes(q) ||
        (p.receiverName || '').toLowerCase().includes(q)
      );
    });
  }, [items, search]);

  const totalReceived = useMemo(() => filtered.reduce((a, b) => a + (b.amount || 0), 0), [filtered]);

  const unpaidBills = useMemo(
    () => bills.filter((b) => b.status === 'Belum Dibayar' || b.status === 'Sebagian'),
    [bills]
  );

  const openCreate = () => {
    setForm({
      billId: '',
      paymentDate: todayIso(),
      residentName: '',
      duesType: 'Iuran Keamanan & Kebersihan',
      period: currentPeriod(),
      amount: '100000',
      method: 'Tunai',
      receiptNo: `KW-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(Math.random() * 900 + 100)}`,
      receiverName: officer?.name || '',
      notes: '',
    });
    setModalOpen(true);
  };

  const handleBillSelect = (billId: string) => {
    const found = unpaidBills.find((b) => b.id === billId);
    if (!found) {
      setForm({ ...form, billId: '' });
      return;
    }
    const remaining = Math.max(0, (found.amount || 0) - (found.paidAmount || 0));
    setForm({
      ...form,
      billId,
      residentName: found.residentName,
      duesType: found.duesType,
      period: found.period,
      amount: String(remaining || found.amount),
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.residentName.trim()) return;
    const payAmount = clampNum(form.amount, 1, 1000000000);
    setSaving(true);
    try {
      await addDoc(collection(db, 'duesPayments'), {
        billId: clampStr(form.billId, 128),
        paymentDate: clampStr(form.paymentDate, 20),
        amount: payAmount,
        residentName: clampStr(form.residentName, 120),
        duesType: clampStr(form.duesType, 80),
        period: clampStr(form.period, 40),
        method: form.method,
        receiptNo: clampStr(form.receiptNo, 60),
        receiverName: clampStr(form.receiverName, 100),
        notes: clampStr(form.notes, 500),
        createdAt: serverTimestamp(),
        createdBy: user.uid,
      });

      // Automatically update linked bill status and paid amount
      if (form.billId) {
        const bill = bills.find((b) => b.id === form.billId);
        if (bill) {
          const newPaid = (bill.paidAmount || 0) + payAmount;
          const nextStatus: DuesBill['status'] = newPaid >= bill.amount ? 'Lunas' : 'Sebagian';
          await updateDoc(doc(db, 'duesBills', bill.id), {
            paidAmount: newPaid,
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
        }
      }

      showToast('Pembayaran iuran berhasil dicatat.');
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'duesPayments');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'duesPayments', deleteTarget.id));
      showToast('Riwayat pembayaran dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `duesPayments/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pembayaran Iuran"
        subtitle={`Total pembayaran ditampilkan: ${formatRupiah(totalReceived)} (${filtered.length} transaksi)`}
        primaryAction={{ label: 'Catat Pembayaran', onClick: openCreate }}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Cari warga, bukti, periode, atau penerima..." />
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada riwayat pembayaran"
          description="Catat setiap pembayaran iuran warga lengkap dengan metode, nomor bukti, dan nama pengurus penerima."
          actionLabel="Catat Pembayaran Pertama"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">No. Bukti</th>
                  <th className="px-4 py-3">Warga</th>
                  <th className="px-4 py-3">Jenis &amp; Periode</th>
                  <th className="px-4 py-3">Metode</th>
                  <th className="px-4 py-3">Penerima</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateId(p.paymentDate)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {p.receiptNo || '-'}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{p.residentName}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {p.duesType} <span className="text-slate-400">·</span>{' '}
                      <span className="font-mono">{p.period}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{p.method}</td>
                    <td className="px-4 py-3 text-slate-600">{p.receiverName || '-'}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-emerald-700 whitespace-nowrap">
                      {formatRupiah(p.amount)}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer"
                          title="Hapus"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Catat Pembayaran Iuran">
        <form onSubmit={handleSubmit} className="space-y-4">
          {unpaidBills.length > 0 && (
            <FormField label="Tautkan ke Tagihan Belum Lunas (Opsional)" hint="Memilih tagihan akan otomatis memperbarui status tagihan.">
              <SelectInput value={form.billId} onChange={(e) => handleBillSelect(e.target.value)}>
                <option value="">— Tanpa tautan tagihan —</option>
                {unpaidBills.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.residentName} · {b.duesType} ({b.period}) — Sisa {formatRupiah(Math.max(0, b.amount - b.paidAmount))}
                  </option>
                ))}
              </SelectInput>
            </FormField>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Tanggal Pembayaran" required>
              <TextInput type="date" required value={form.paymentDate} onChange={(e) => setForm({ ...form, paymentDate: e.target.value })} />
            </FormField>
            <FormField label="Nominal Pembayaran (Rp)" required>
              <TextInput type="number" min={1} required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Warga" required>
              <TextInput required maxLength={120} value={form.residentName} onChange={(e) => setForm({ ...form, residentName: e.target.value })} />
            </FormField>
            <FormField label="Periode Pembayaran" required>
              <TextInput required maxLength={40} value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Jenis Iuran" required>
              <TextInput required maxLength={80} value={form.duesType} onChange={(e) => setForm({ ...form, duesType: e.target.value })} />
            </FormField>
            <FormField label="Metode Pembayaran" required>
              <SelectInput value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value as DuesPayment['method'] })}>
                {METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </SelectInput>
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nomor Bukti / Referensi">
              <TextInput maxLength={60} value={form.receiptNo} onChange={(e) => setForm({ ...form, receiptNo: e.target.value })} />
            </FormField>
            <FormField label="Pengurus Penerima">
              <TextInput maxLength={100} value={form.receiverName} onChange={(e) => setForm({ ...form, receiverName: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Catatan">
            <TextareaInput rows={2} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <FormActions onCancel={() => setModalOpen(false)} submitLabel="Simpan Pembayaran" loading={saving} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Pembayaran"
        description={`Hapus bukti pembayaran ${deleteTarget?.receiptNo || ''} sebesar ${formatRupiah(deleteTarget?.amount || 0)}?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
