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
import { clampStr, formatDateId, statusTextColor, todayIso } from '../lib/format';
import { useApp } from '../context/AppContext';
import type { MutationRecord } from '../types';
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

const TYPES: MutationRecord['mutationType'][] = ['Masuk', 'Pindah', 'Ubah Alamat', 'Ubah Kontak', 'Ubah Keluarga'];
const STATUSES: MutationRecord['status'][] = ['Menunggu', 'Diproses', 'Selesai'];

export function MutationsView() {
  const { user, showToast } = useApp();
  const [items, setItems] = useState<MutationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | MutationRecord['status']>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MutationRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MutationRecord | null>(null);

  const [form, setForm] = useState({
    residentName: '',
    mutationType: 'Masuk' as MutationRecord['mutationType'],
    previousInfo: '',
    newInfo: '',
    effectiveDate: todayIso(),
    status: 'Menunggu' as MutationRecord['status'],
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'mutations'), orderBy('effectiveDate', 'desc'), limit(200)));
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MutationRecord, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'mutations');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((m) => {
      if (statusFilter !== 'Semua' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.residentName.toLowerCase().includes(q) ||
        m.mutationType.toLowerCase().includes(q) ||
        (m.notes || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      residentName: '',
      mutationType: 'Masuk',
      previousInfo: '',
      newInfo: '',
      effectiveDate: todayIso(),
      status: 'Menunggu',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (m: MutationRecord) => {
    setEditing(m);
    setForm({
      residentName: m.residentName,
      mutationType: m.mutationType,
      previousInfo: m.previousInfo || '',
      newInfo: m.newInfo || '',
      effectiveDate: m.effectiveDate,
      status: m.status,
      notes: m.notes || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.residentName.trim()) return;
    setSaving(true);
    const payload = {
      residentName: clampStr(form.residentName, 120),
      mutationType: form.mutationType,
      previousInfo: clampStr(form.previousInfo, 240),
      newInfo: clampStr(form.newInfo, 240),
      effectiveDate: clampStr(form.effectiveDate, 20),
      status: form.status,
      notes: clampStr(form.notes, 500),
      updatedAt: serverTimestamp(),
    };
    try {
      if (editing) {
        await updateDoc(doc(db, 'mutations', editing.id), payload);
        showToast('Catatan mutasi diperbarui.');
      } else {
        await addDoc(collection(db, 'mutations'), {
          ...payload,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
        showToast('Catatan mutasi warga ditambahkan.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'mutations');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'mutations', deleteTarget.id));
      showToast('Catatan mutasi dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `mutations/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mutasi Warga"
        subtitle="Pencatatan warga masuk, pindah, serta perubahan alamat, kontak, dan anggota keluarga."
        primaryAction={{ label: 'Catat Mutasi', onClick: openCreate }}
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Cari nama warga atau jenis mutasi..." />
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
        <TableSkeleton rows={5} cols={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada catatan mutasi"
          description="Catat setiap perpindahan warga masuk, pindah keluar, atau perubahan data keluarga untuk riwayat yang akurat."
          actionLabel="Catat Mutasi Pertama"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="px-4 py-3">Tanggal Berlaku</th>
                  <th className="px-4 py-3">Nama Warga</th>
                  <th className="px-4 py-3">Jenis Mutasi</th>
                  <th className="px-4 py-3">Perubahan Data</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateId(m.effectiveDate)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{m.residentName}</td>
                    <td className="px-4 py-3 text-slate-700">{m.mutationType}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-[300px]">
                      {m.previousInfo || m.newInfo ? (
                        <span>
                          {m.previousInfo || '-'} → <span className="text-slate-900">{m.newInfo || '-'}</span>
                        </span>
                      ) : (
                        m.notes || '-'
                      )}
                    </td>
                    <td className={`px-4 py-3 text-xs font-medium ${statusTextColor(m.status)}`}>{m.status}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => openEdit(m)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer" title="Ubah">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(m)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer" title="Hapus">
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Ubah Catatan Mutasi' : 'Catat Mutasi Warga'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Warga / Kepala Keluarga" required>
              <TextInput
                required
                maxLength={120}
                value={form.residentName}
                onChange={(e) => setForm({ ...form, residentName: e.target.value })}
              />
            </FormField>
            <FormField label="Jenis Mutasi" required>
              <SelectInput
                value={form.mutationType}
                onChange={(e) => setForm({ ...form, mutationType: e.target.value as MutationRecord['mutationType'] })}
              >
                {TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </SelectInput>
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Data Sebelumnya">
              <TextInput
                maxLength={240}
                value={form.previousInfo}
                onChange={(e) => setForm({ ...form, previousInfo: e.target.value })}
                placeholder="Alamat / kontak / jumlah sebelumnya"
              />
            </FormField>
            <FormField label="Data Baru">
              <TextInput
                maxLength={240}
                value={form.newInfo}
                onChange={(e) => setForm({ ...form, newInfo: e.target.value })}
                placeholder="Alamat / kontak / jumlah terbaru"
              />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Tanggal Berlaku" required>
              <TextInput
                type="date"
                required
                value={form.effectiveDate}
                onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })}
              />
            </FormField>
            <FormField label="Status Proses" required>
              <SelectInput
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as MutationRecord['status'] })}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </SelectInput>
            </FormField>
          </div>
          <FormField label="Keterangan">
            <TextareaInput rows={3} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <FormActions onCancel={() => setModalOpen(false)} loading={saving} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Catatan Mutasi"
        description={`Hapus riwayat mutasi untuk ${deleteTarget?.residentName}?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
