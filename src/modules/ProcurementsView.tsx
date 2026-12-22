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
import { clampNum, clampStr, formatDateId, formatRupiah, statusTextColor, todayIso } from '../lib/format';
import { useApp } from '../context/AppContext';
import type { ProcurementRecord } from '../types';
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

const STATUSES: ProcurementRecord['status'][] = ['Diusulkan', 'Disetujui', 'Ditolak', 'Dibeli', 'Diterima'];

export function ProcurementsView() {
  const { user, officer, showToast } = useApp();
  const [items, setItems] = useState<ProcurementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'Semua' | ProcurementRecord['recordType']>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProcurementRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProcurementRecord | null>(null);

  const [form, setForm] = useState({
    recordType: 'Usulan Belanja' as ProcurementRecord['recordType'],
    itemName: '',
    quantity: '1',
    unit: 'unit',
    estimatedCost: '0',
    vendorOrSource: '',
    personName: officer?.name || '',
    condition: 'Baik',
    status: 'Diusulkan' as ProcurementRecord['status'],
    date: todayIso(),
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'procurements'), orderBy('date', 'desc'), limit(200)));
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProcurementRecord, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'procurements');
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
      if (typeFilter !== 'Semua' && p.recordType !== typeFilter) return false;
      if (!q) return true;
      return (
        p.itemName.toLowerCase().includes(q) ||
        (p.vendorOrSource || '').toLowerCase().includes(q) ||
        (p.personName || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, typeFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      recordType: 'Usulan Belanja',
      itemName: '',
      quantity: '1',
      unit: 'unit',
      estimatedCost: '0',
      vendorOrSource: '',
      personName: officer?.name || '',
      condition: 'Baik',
      status: 'Diusulkan',
      date: todayIso(),
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (p: ProcurementRecord) => {
    setEditing(p);
    setForm({
      recordType: p.recordType,
      itemName: p.itemName,
      quantity: String(p.quantity),
      unit: p.unit || 'unit',
      estimatedCost: String(p.estimatedCost || 0),
      vendorOrSource: p.vendorOrSource || '',
      personName: p.personName || '',
      condition: p.condition || 'Baik',
      status: p.status,
      date: p.date,
      notes: p.notes || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.itemName.trim()) return;
    setSaving(true);
    const payload = {
      recordType: form.recordType,
      itemName: clampStr(form.itemName, 140),
      quantity: clampNum(form.quantity, 1, 100000),
      unit: clampStr(form.unit, 40),
      estimatedCost: clampNum(form.estimatedCost, 0, 10000000000),
      vendorOrSource: clampStr(form.vendorOrSource, 120),
      personName: clampStr(form.personName, 100),
      condition: clampStr(form.condition, 60),
      status: form.status,
      date: clampStr(form.date, 20),
      notes: clampStr(form.notes, 500),
      updatedAt: serverTimestamp(),
    };
    try {
      if (editing) {
        await updateDoc(doc(db, 'procurements', editing.id), payload);
        showToast('Catatan belanja/penerimaan diperbarui.');
      } else {
        await addDoc(collection(db, 'procurements'), {
          ...payload,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
        showToast('Catatan belanja/penerimaan ditambahkan.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'procurements');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'procurements', deleteTarget.id));
      showToast('Data dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `procurements/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Belanja & Penerimaan Barang"
        subtitle="Kelola usulan pembelian barang/jasa serta pencatatan barang atau bantuan yang diterima."
        primaryAction={{ label: 'Tambah Catatan', onClick: openCreate }}
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Cari barang, toko, sumber, atau pengusul..." />
        <SegmentedTabs
          value={typeFilter}
          onChange={setTypeFilter}
          options={[
            { value: 'Semua', label: 'Semua', count: items.length },
            { value: 'Usulan Belanja', label: 'Usulan Belanja', count: items.filter((i) => i.recordType === 'Usulan Belanja').length },
            { value: 'Penerimaan Barang', label: 'Penerimaan Barang', count: items.filter((i) => i.recordType === 'Penerimaan Barang').length },
          ]}
        />
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada catatan belanja atau penerimaan"
          description="Catat usulan pengadaan barang/jasa lingkungan maupun barang/donasi yang diterima pengurus."
          actionLabel="Tambah Catatan Pertama"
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
                  <th className="px-4 py-3">Barang / Jasa</th>
                  <th className="px-4 py-3 text-right">Jumlah</th>
                  <th className="px-4 py-3 text-right">Biaya / Nilai</th>
                  <th className="px-4 py-3">Toko / Sumber</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">{formatDateId(p.date)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{p.recordType}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{p.itemName}</p>
                      <p className="text-xs text-slate-500">
                        {p.recordType === 'Usulan Belanja' ? 'Pengusul' : 'Penerima'}: {p.personName || '-'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {p.quantity} {p.unit || ''}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {p.estimatedCost ? formatRupiah(p.estimatedCost) : '-'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{p.vendorOrSource || '-'}</td>
                    <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${statusTextColor(p.status)}`}>
                      {p.status}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => openEdit(p)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer" title="Ubah">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(p)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer" title="Hapus">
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Ubah Catatan' : 'Tambah Belanja / Penerimaan'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Jenis Catatan" required>
              <SelectInput
                value={form.recordType}
                onChange={(e) => {
                  const nextType = e.target.value as ProcurementRecord['recordType'];
                  setForm({
                    ...form,
                    recordType: nextType,
                    status: nextType === 'Penerimaan Barang' ? 'Diterima' : 'Diusulkan',
                  });
                }}
              >
                <option value="Usulan Belanja">Usulan Belanja</option>
                <option value="Penerimaan Barang">Penerimaan Barang</option>
              </SelectInput>
            </FormField>
            <FormField label="Tanggal" required>
              <TextInput type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Nama Barang / Jasa" required>
            <TextInput required maxLength={140} value={form.itemName} onChange={(e) => setForm({ ...form, itemName: e.target.value })} />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Jumlah" required>
              <TextInput type="number" min={1} required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            </FormField>
            <FormField label="Satuan">
              <TextInput maxLength={40} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="unit, dus, paket" />
            </FormField>
            <FormField label="Perkiraan Biaya / Nilai (Rp)">
              <TextInput type="number" min={0} value={form.estimatedCost} onChange={(e) => setForm({ ...form, estimatedCost: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label={form.recordType === 'Usulan Belanja' ? 'Toko / Penyedia' : 'Sumber Barang / Donatur'}>
              <TextInput maxLength={120} value={form.vendorOrSource} onChange={(e) => setForm({ ...form, vendorOrSource: e.target.value })} />
            </FormField>
            <FormField label={form.recordType === 'Usulan Belanja' ? 'Pengusul' : 'Penerima'}>
              <TextInput maxLength={100} value={form.personName} onChange={(e) => setForm({ ...form, personName: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Status" required>
              <SelectInput value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ProcurementRecord['status'] })}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Kondisi Barang">
              <TextInput maxLength={60} value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })} placeholder="Baik / Baru" />
            </FormField>
          </div>
          <FormField label="Catatan">
            <TextareaInput rows={2} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <FormActions onCancel={() => setModalOpen(false)} loading={saving} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Catatan"
        description={`Hapus catatan "${deleteTarget?.itemName}"?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
