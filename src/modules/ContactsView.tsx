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
import { Pencil, Phone, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampStr } from '../lib/format';
import { useApp } from '../context/AppContext';
import type { ImportantContact } from '../types';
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

const CATEGORIES: ImportantContact['category'][] = [
  'Keamanan',
  'Kebersihan',
  'Kesehatan',
  'Kedaruratan',
  'Layanan Lain',
];

export function ContactsView() {
  const { user, showToast } = useApp();
  const [items, setItems] = useState<ImportantContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'Semua' | ImportantContact['category']>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ImportantContact | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ImportantContact | null>(null);

  const [form, setForm] = useState({
    serviceName: '',
    category: 'Keamanan' as ImportantContact['category'],
    phone: '',
    address: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'contacts'), orderBy('serviceName', 'asc'), limit(150)));
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ImportantContact, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'contacts');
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
      if (catFilter !== 'Semua' && c.category !== catFilter) return false;
      if (!q) return true;
      return (
        c.serviceName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.address || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, catFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({ serviceName: '', category: 'Keamanan', phone: '', address: '', notes: '' });
    setModalOpen(true);
  };

  const openEdit = (c: ImportantContact) => {
    setEditing(c);
    setForm({
      serviceName: c.serviceName,
      category: c.category,
      phone: c.phone,
      address: c.address || '',
      notes: c.notes || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.serviceName.trim() || !form.phone.trim()) return;
    setSaving(true);
    const payload = {
      serviceName: clampStr(form.serviceName, 120),
      category: form.category,
      phone: clampStr(form.phone, 40),
      address: clampStr(form.address, 200),
      notes: clampStr(form.notes, 400),
      updatedAt: serverTimestamp(),
    };
    try {
      if (editing) {
        await updateDoc(doc(db, 'contacts', editing.id), payload);
        showToast('Kontak penting diperbarui.');
      } else {
        await addDoc(collection(db, 'contacts'), {
          ...payload,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
        showToast('Kontak penting ditambahkan.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'contacts');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'contacts', deleteTarget.id));
      showToast('Kontak dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `contacts/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kontak Penting"
        subtitle="Daftar nomor layanan keamanan, kebersihan, kesehatan, kedaruratan, dan layanan lingkungan."
        primaryAction={{ label: 'Tambah Kontak', onClick: openCreate }}
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Cari nama layanan atau nomor telepon..." />
        <SegmentedTabs
          value={catFilter}
          onChange={setCatFilter}
          options={[
            { value: 'Semua', label: 'Semua', count: items.length },
            ...CATEGORIES.map((c) => ({ value: c, label: c, count: items.filter((i) => i.category === c).length })),
          ]}
        />
      </div>

      {loading ? (
        <TableSkeleton rows={4} cols={3} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada kontak penting"
          description="Simpan nomor Polsek, Puskesmas, Damkar, petugas sampah, PLN, atau pos satpam lingkungan."
          actionLabel="Tambah Kontak Pertama"
          onAction={openCreate}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((c) => (
            <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-500">{c.category}</p>
                <h3 className="text-base font-semibold text-slate-900">{c.serviceName}</h3>
                <a
                  href={`tel:${c.phone.replace(/[^+\d]/g, '')}`}
                  className="inline-flex items-center gap-1.5 text-sm font-mono font-medium text-accent hover:underline"
                >
                  <Phone className="w-3.5 h-3.5" />
                  {c.phone}
                </a>
                {c.address && <p className="text-xs text-slate-500 pt-1">{c.address}</p>}
                {c.notes && <p className="text-xs text-slate-600 leading-relaxed">{c.notes}</p>}
              </div>
              <div className="flex items-center justify-end gap-1 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => openEdit(c)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer" title="Ubah">
                  <Pencil className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => setDeleteTarget(c)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer" title="Hapus">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Ubah Kontak Penting' : 'Tambah Kontak Penting'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Layanan" required>
              <TextInput required maxLength={120} value={form.serviceName} onChange={(e) => setForm({ ...form, serviceName: e.target.value })} placeholder="Contoh: Pos Satpam Utama" />
            </FormField>
            <FormField label="Kategori" required>
              <SelectInput value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ImportantContact['category'] })}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </SelectInput>
            </FormField>
          </div>
          <FormField label="Nomor Telepon" required>
            <TextInput required maxLength={40} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="0812... / 110" />
          </FormField>
          <FormField label="Alamat">
            <TextInput maxLength={200} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </FormField>
          <FormField label="Keterangan">
            <TextareaInput rows={2} maxLength={400} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Jam operasional atau catatan khusus" />
          </FormField>
          <FormActions onCancel={() => setModalOpen(false)} loading={saving} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Kontak"
        description={`Hapus kontak "${deleteTarget?.serviceName}"?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
