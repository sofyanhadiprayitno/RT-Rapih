import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Pencil, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampStr, formatDateId, todayIso } from '../lib/format';
import { useApp } from '../context/AppContext';
import type { CustomEntry, CustomMenuConfig } from '../types';
import {
  ConfirmDialog,
  EmptyState,
  FormActions,
  FormField,
  Modal,
  PageHeader,
  SearchInput,
  TableSkeleton,
  TextareaInput,
  TextInput,
} from '../components/UI';

export function CustomMenuView({ menu }: { menu: CustomMenuConfig }) {
  const { user, showToast } = useApp();
  const [items, setItems] = useState<CustomEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomEntry | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CustomEntry | null>(null);

  const [form, setForm] = useState({
    title: '',
    date: todayIso(),
    category: '',
    status: 'Aktif',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'customEntries'), where('menuId', '==', menu.id), limit(200))
      );
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomEntry, 'id'>) }));
      list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      setItems(list);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'customEntries');
    } finally {
      setLoading(false);
    }
  }, [menu.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(
      (i) =>
        !q ||
        i.title.toLowerCase().includes(q) ||
        (i.category || '').toLowerCase().includes(q) ||
        (i.notes || '').toLowerCase().includes(q)
    );
  }, [items, search]);

  const openCreate = () => {
    setEditing(null);
    setForm({ title: '', date: todayIso(), category: '', status: 'Aktif', notes: '' });
    setModalOpen(true);
  };

  const openEdit = (entry: CustomEntry) => {
    setEditing(entry);
    setForm({
      title: entry.title,
      date: entry.date,
      category: entry.category || '',
      status: entry.status || '',
      notes: entry.notes || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.title.trim()) return;
    setSaving(true);
    const payload = {
      menuId: menu.id,
      title: clampStr(form.title, 160),
      date: clampStr(form.date, 20),
      category: clampStr(form.category, 80),
      status: clampStr(form.status, 40),
      notes: clampStr(form.notes, 1000),
      updatedAt: serverTimestamp(),
    };
    try {
      if (editing) {
        await updateDoc(doc(db, 'customEntries', editing.id), payload);
        showToast('Catatan diperbarui.');
      } else {
        await addDoc(collection(db, 'customEntries'), {
          ...payload,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
        showToast('Catatan baru ditambahkan.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'customEntries');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'customEntries', deleteTarget.id));
      showToast('Catatan dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `customEntries/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={menu.label}
        subtitle={menu.description || 'Menu tambahan kustom sesuai kebutuhan RT/RW.'}
        primaryAction={{ label: 'Tambah Catatan', onClick: openCreate }}
      />

      <SearchInput value={search} onChange={setSearch} placeholder={`Cari di ${menu.label}...`} />

      {loading ? (
        <TableSkeleton rows={4} cols={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={`Belum ada data di ${menu.label}`}
          description="Mulai mencatat informasi khusus pada menu tambahan ini."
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
                  <th className="px-4 py-3">Judul</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Catatan</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateId(item.date)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{item.title}</td>
                    <td className="px-4 py-3 text-slate-600">{item.category || '-'}</td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">{item.status || '-'}</td>
                    <td className="px-4 py-3 text-xs text-slate-500 max-w-[260px] truncate">{item.notes || '-'}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => openEdit(item)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(item)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer">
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Ubah ${menu.label}` : `Tambah ${menu.label}`}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Judul" required>
              <TextInput required maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </FormField>
            <FormField label="Tanggal" required>
              <TextInput type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Kategori">
              <TextInput maxLength={80} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            </FormField>
            <FormField label="Status">
              <TextInput maxLength={40} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Catatan">
            <TextareaInput rows={3} maxLength={1000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <FormActions onCancel={() => setModalOpen(false)} loading={saving} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Catatan"
        description={`Hapus "${deleteTarget?.title}"?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
