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
import { Eye, Pencil, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampStr, formatDateId, statusTextColor, todayIso } from '../lib/format';
import { useApp } from '../context/AppContext';
import type { Complaint } from '../types';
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

const STATUSES: Complaint['status'][] = ['Baru', 'Diproses', 'Selesai', 'Ditutup'];

export function ComplaintsView() {
  const { user, officer, showToast } = useApp();
  const [items, setItems] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | Complaint['status']>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<Complaint | null>(null);
  const [editing, setEditing] = useState<Complaint | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Complaint | null>(null);

  const [form, setForm] = useState({
    reportDate: todayIso(),
    reporterName: '',
    contact: '',
    category: 'Kebersihan',
    location: '',
    description: '',
    handlerName: officer?.name || '',
    status: 'Baru' as Complaint['status'],
    followUpNotes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'complaints'), orderBy('reportDate', 'desc'), limit(200)));
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Complaint, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'complaints');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((c) => {
      if (statusFilter !== 'Semua' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.reporterName.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (c.location || '').toLowerCase().includes(q) ||
        (c.category || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      reportDate: todayIso(),
      reporterName: '',
      contact: '',
      category: 'Kebersihan',
      location: '',
      description: '',
      handlerName: officer?.name || '',
      status: 'Baru',
      followUpNotes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (c: Complaint) => {
    setEditing(c);
    setForm({
      reportDate: c.reportDate,
      reporterName: c.reporterName,
      contact: c.contact || '',
      category: c.category || 'Umum',
      location: c.location || '',
      description: c.description,
      handlerName: c.handlerName || '',
      status: c.status,
      followUpNotes: c.followUpNotes || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.reporterName.trim() || !form.description.trim()) return;
    setSaving(true);
    const payload = {
      reportDate: clampStr(form.reportDate, 20),
      reporterName: clampStr(form.reporterName, 120),
      contact: clampStr(form.contact, 40),
      category: clampStr(form.category, 80),
      location: clampStr(form.location, 160),
      description: clampStr(form.description, 1000),
      handlerName: clampStr(form.handlerName, 100),
      status: form.status,
      followUpNotes: clampStr(form.followUpNotes, 600),
      updatedAt: serverTimestamp(),
    };
    try {
      if (editing) {
        await updateDoc(doc(db, 'complaints', editing.id), payload);
        showToast('Pengaduan warga diperbarui.');
      } else {
        await addDoc(collection(db, 'complaints'), {
          ...payload,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
        showToast('Pengaduan warga berhasil dicatat.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'complaints');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'complaints', deleteTarget.id));
      showToast('Pengaduan dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `complaints/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pengaduan & Aspirasi Warga"
        subtitle="Pencatatan laporan, petugas penangan, dan pemantauan tindak lanjut warga."
        primaryAction={{ label: 'Catat Pengaduan', onClick: openCreate }}
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Cari pelapor, uraian, atau lokasi..." />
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
          title="Belum ada pengaduan atau aspirasi"
          description="Catat setiap laporan warga mengenai keamanan, kebersihan, fasilitas, atau usulan perbaikan lingkungan."
          actionLabel="Catat Pengaduan Pertama"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Pelapor</th>
                  <th className="px-4 py-3">Kategori &amp; Lokasi</th>
                  <th className="px-4 py-3">Uraian</th>
                  <th className="px-4 py-3">Penangan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateId(c.reportDate)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{c.reporterName}</p>
                      <p className="text-xs font-mono text-slate-500">{c.contact || '-'}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p className="font-medium text-slate-700">{c.category || 'Umum'}</p>
                      <p>{c.location || '-'}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-[260px] truncate">{c.description}</td>
                    <td className="px-4 py-3 text-slate-600">{c.handlerName || '-'}</td>
                    <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${statusTextColor(c.status)}`}>
                      {c.status}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => setDetailItem(c)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer" title="Lihat detail">
                          <Eye className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => openEdit(c)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer" title="Ubah / Tindak lanjut">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(c)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer" title="Hapus">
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Perbarui Pengaduan' : 'Catat Pengaduan Warga'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Pelapor" required>
              <TextInput required maxLength={120} value={form.reporterName} onChange={(e) => setForm({ ...form, reporterName: e.target.value })} />
            </FormField>
            <FormField label="Kontak Pelapor">
              <TextInput maxLength={40} value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Tanggal Laporan" required>
              <TextInput type="date" required value={form.reportDate} onChange={(e) => setForm({ ...form, reportDate: e.target.value })} />
            </FormField>
            <FormField label="Kategori">
              <TextInput maxLength={80} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Kebersihan, Lampu Jalan..." />
            </FormField>
            <FormField label="Lokasi Laporan">
              <TextInput maxLength={160} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Uraian Pengaduan / Aspirasi" required>
            <TextareaInput rows={3} required maxLength={1000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Pengurus yang Menangani">
              <TextInput maxLength={100} value={form.handlerName} onChange={(e) => setForm({ ...form, handlerName: e.target.value })} />
            </FormField>
            <FormField label="Status" required>
              <SelectInput value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Complaint['status'] })}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </SelectInput>
            </FormField>
          </div>
          <FormField label="Catatan Tindak Lanjut">
            <TextareaInput rows={2} maxLength={600} value={form.followUpNotes} onChange={(e) => setForm({ ...form, followUpNotes: e.target.value })} />
          </FormField>
          <FormActions onCancel={() => setModalOpen(false)} loading={saving} />
        </form>
      </Modal>

      <Modal
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={`Laporan: ${detailItem?.reporterName || ''}`}
        subtitle={detailItem ? `${formatDateId(detailItem.reportDate)} · ${detailItem.category || 'Umum'} · ${detailItem.status}` : ''}
      >
        {detailItem && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-500">Kontak</p>
                <p className="font-mono text-slate-900">{detailItem.contact || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Lokasi</p>
                <p className="text-slate-900">{detailItem.location || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Penangan</p>
                <p className="text-slate-900">{detailItem.handlerName || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <p className={`font-medium ${statusTextColor(detailItem.status)}`}>{detailItem.status}</p>
              </div>
            </div>
            <div className="pt-3 border-t border-slate-100">
              <p className="text-xs text-slate-500 mb-1">Uraian Pengaduan</p>
              <p className="text-slate-800 leading-relaxed whitespace-pre-line">{detailItem.description}</p>
            </div>
            {detailItem.followUpNotes && (
              <div className="pt-3 border-t border-slate-100">
                <p className="text-xs text-slate-500 mb-1">Tindak Lanjut</p>
                <p className="text-slate-800 leading-relaxed whitespace-pre-line">{detailItem.followUpNotes}</p>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Pengaduan"
        description={`Hapus laporan dari ${deleteTarget?.reporterName}?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
