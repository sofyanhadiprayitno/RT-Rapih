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
import type { SocialAidRecord } from '../types';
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

const STATUSES: SocialAidRecord['status'][] = ['Diusulkan', 'Disetujui', 'Disalurkan', 'Ditolak'];

export function SocialAidView() {
  const { user, settings, showToast } = useApp();
  const [items, setItems] = useState<SocialAidRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | SocialAidRecord['status']>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SocialAidRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SocialAidRecord | null>(null);

  const [form, setForm] = useState({
    programName: '',
    recipientName: '',
    address: '',
    aidType: 'Sembako',
    valueOrItem: '',
    approverName: settings.chairmanName || '',
    status: 'Diusulkan' as SocialAidRecord['status'],
    date: todayIso(),
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'socialAid'), orderBy('date', 'desc'), limit(200)));
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SocialAidRecord, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'socialAid');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((s) => {
      if (statusFilter !== 'Semua' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.programName.toLowerCase().includes(q) ||
        s.recipientName.toLowerCase().includes(q) ||
        (s.aidType || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      programName: '',
      recipientName: '',
      address: '',
      aidType: 'Sembako',
      valueOrItem: '',
      approverName: settings.chairmanName || '',
      status: 'Diusulkan',
      date: todayIso(),
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (s: SocialAidRecord) => {
    setEditing(s);
    setForm({
      programName: s.programName,
      recipientName: s.recipientName,
      address: s.address || '',
      aidType: s.aidType || '',
      valueOrItem: s.valueOrItem || '',
      approverName: s.approverName || '',
      status: s.status,
      date: s.date,
      notes: s.notes || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.programName.trim() || !form.recipientName.trim()) return;
    setSaving(true);
    const payload = {
      programName: clampStr(form.programName, 120),
      recipientName: clampStr(form.recipientName, 120),
      address: clampStr(form.address, 200),
      aidType: clampStr(form.aidType, 80),
      valueOrItem: clampStr(form.valueOrItem, 120),
      approverName: clampStr(form.approverName, 100),
      status: form.status,
      date: clampStr(form.date, 20),
      notes: clampStr(form.notes, 500),
      updatedAt: serverTimestamp(),
    };
    try {
      if (editing) {
        await updateDoc(doc(db, 'socialAid', editing.id), payload);
        showToast('Data bantuan sosial diperbarui.');
      } else {
        await addDoc(collection(db, 'socialAid'), {
          ...payload,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
        showToast('Data bantuan sosial ditambahkan.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'socialAid');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'socialAid', deleteTarget.id));
      showToast('Data bantuan sosial dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `socialAid/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bantuan Sosial"
        subtitle="Pencatatan program bantuan, calon penerima, persetujuan, dan pemantauan penyaluran."
        primaryAction={{ label: 'Tambah Penerima', onClick: openCreate }}
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Cari program, penerima, atau jenis bantuan..." />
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
          title="Belum ada catatan bantuan sosial"
          description="Catat program bantuan lingkungan, penerima manfaat, jenis/nilai bantuan, dan status penyalurannya."
          actionLabel="Tambah Data Pertama"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Program Bantuan</th>
                  <th className="px-4 py-3">Penerima &amp; Alamat</th>
                  <th className="px-4 py-3">Jenis &amp; Nilai / Barang</th>
                  <th className="px-4 py-3">Penyetuju</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">{formatDateId(s.date)}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{s.programName}</td>
                    <td className="px-4 py-3">
                      <p className="text-slate-900">{s.recipientName}</p>
                      <p className="text-xs text-slate-500 truncate max-w-[200px]">{s.address || '-'}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <p>{s.aidType || '-'}</p>
                      <p className="text-xs text-slate-500">{s.valueOrItem || '-'}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{s.approverName || '-'}</td>
                    <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${statusTextColor(s.status)}`}>
                      {s.status}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => openEdit(s)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer" title="Ubah">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(s)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer" title="Hapus">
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Ubah Data Bantuan Sosial' : 'Tambah Penerima Bantuan'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Program Bantuan" required>
              <TextInput required maxLength={120} value={form.programName} onChange={(e) => setForm({ ...form, programName: e.target.value })} placeholder="Bansos Lebaran, Santunan Lansia..." />
            </FormField>
            <FormField label="Tanggal" required>
              <TextInput type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Penerima" required>
              <TextInput required maxLength={120} value={form.recipientName} onChange={(e) => setForm({ ...form, recipientName: e.target.value })} />
            </FormField>
            <FormField label="Alamat">
              <TextInput maxLength={200} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Jenis Bantuan">
              <TextInput maxLength={80} value={form.aidType} onChange={(e) => setForm({ ...form, aidType: e.target.value })} placeholder="Sembako, Tunai, Kesehatan..." />
            </FormField>
            <FormField label="Nilai atau Barang">
              <TextInput maxLength={120} value={form.valueOrItem} onChange={(e) => setForm({ ...form, valueOrItem: e.target.value })} placeholder="1 paket beras 5kg / Rp300.000" />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Pemberi Persetujuan">
              <TextInput maxLength={100} value={form.approverName} onChange={(e) => setForm({ ...form, approverName: e.target.value })} />
            </FormField>
            <FormField label="Status" required>
              <SelectInput value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as SocialAidRecord['status'] })}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </SelectInput>
            </FormField>
          </div>
          <FormField label="Catatan Pendukung">
            <TextareaInput rows={2} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <FormActions onCancel={() => setModalOpen(false)} loading={saving} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Data Bantuan"
        description={`Hapus data penerima ${deleteTarget?.recipientName} pada program ${deleteTarget?.programName}?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
