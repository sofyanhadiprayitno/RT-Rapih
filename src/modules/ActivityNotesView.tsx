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
import { clampNum, clampStr, formatDateId, todayIso } from '../lib/format';
import { useApp } from '../context/AppContext';
import type { ActivityNote } from '../types';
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

export function ActivityNotesView() {
  const { user, officer, showToast } = useApp();
  const [items, setItems] = useState<ActivityNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<ActivityNote | null>(null);
  const [editing, setEditing] = useState<ActivityNote | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ActivityNote | null>(null);

  const [form, setForm] = useState({
    date: todayIso(),
    activityName: '',
    location: '',
    participantCount: '0',
    decisions: '',
    obstacles: '',
    followUp: '',
    authorName: officer?.name || '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'activityNotes'), orderBy('date', 'desc'), limit(200)));
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityNote, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'activityNotes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((n) => {
      if (!q) return true;
      return (
        n.activityName.toLowerCase().includes(q) ||
        (n.location || '').toLowerCase().includes(q) ||
        (n.decisions || '').toLowerCase().includes(q) ||
        (n.authorName || '').toLowerCase().includes(q)
      );
    });
  }, [items, search]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      date: todayIso(),
      activityName: '',
      location: '',
      participantCount: '0',
      decisions: '',
      obstacles: '',
      followUp: '',
      authorName: officer?.name || '',
    });
    setModalOpen(true);
  };

  const openEdit = (n: ActivityNote) => {
    setEditing(n);
    setForm({
      date: n.date,
      activityName: n.activityName,
      location: n.location || '',
      participantCount: String(n.participantCount || 0),
      decisions: n.decisions || '',
      obstacles: n.obstacles || '',
      followUp: n.followUp || '',
      authorName: n.authorName || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.activityName.trim()) return;
    setSaving(true);
    const payload = {
      date: clampStr(form.date, 20),
      activityName: clampStr(form.activityName, 160),
      location: clampStr(form.location, 160),
      participantCount: clampNum(form.participantCount, 0, 100000),
      decisions: clampStr(form.decisions, 1500),
      obstacles: clampStr(form.obstacles, 800),
      followUp: clampStr(form.followUp, 800),
      authorName: clampStr(form.authorName, 100),
      updatedAt: serverTimestamp(),
    };
    try {
      if (editing) {
        await updateDoc(doc(db, 'activityNotes', editing.id), payload);
        showToast('Catatan kegiatan diperbarui.');
      } else {
        await addDoc(collection(db, 'activityNotes'), {
          ...payload,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
        showToast('Catatan kegiatan berhasil disimpan.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'activityNotes');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'activityNotes', deleteTarget.id));
      showToast('Catatan kegiatan dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `activityNotes/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Catatan Kegiatan"
        subtitle="Dokumentasi notulen, jumlah peserta, keputusan rapat, kendala, dan tindak lanjut."
        primaryAction={{ label: 'Tulis Catatan', onClick: openCreate }}
      />

      <SearchInput value={search} onChange={setSearch} placeholder="Cari nama kegiatan, keputusan, atau pembuat..." />

      {loading ? (
        <TableSkeleton rows={5} cols={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada catatan kegiatan"
          description="Simpan hasil rapat warga, kerja bakti, atau acara lingkungan agar mudah ditinjau kembali."
          actionLabel="Tulis Catatan Pertama"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Nama Kegiatan</th>
                  <th className="px-4 py-3">Lokasi</th>
                  <th className="px-4 py-3 text-right">Peserta</th>
                  <th className="px-4 py-3">Pembuat</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((n) => (
                  <tr key={n.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">{formatDateId(n.date)}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{n.activityName}</p>
                      {n.decisions && <p className="text-xs text-slate-500 truncate max-w-[300px]">{n.decisions}</p>}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{n.location || '-'}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{n.participantCount}</td>
                    <td className="px-4 py-3 text-slate-600">{n.authorName || '-'}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => setDetailItem(n)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer" title="Lihat notulen">
                          <Eye className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => openEdit(n)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer" title="Ubah">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(n)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer" title="Hapus">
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Ubah Catatan Kegiatan' : 'Tulis Catatan Kegiatan'} maxWidth="max-w-2xl">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Kegiatan" required>
              <TextInput required maxLength={160} value={form.activityName} onChange={(e) => setForm({ ...form, activityName: e.target.value })} />
            </FormField>
            <FormField label="Tanggal" required>
              <TextInput type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Lokasi">
              <TextInput maxLength={160} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </FormField>
            <FormField label="Jumlah Peserta" required>
              <TextInput type="number" min={0} required value={form.participantCount} onChange={(e) => setForm({ ...form, participantCount: e.target.value })} />
            </FormField>
            <FormField label="Pengurus Pembuat">
              <TextInput maxLength={100} value={form.authorName} onChange={(e) => setForm({ ...form, authorName: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Hasil / Keputusan Kegiatan">
            <TextareaInput rows={3} maxLength={1500} value={form.decisions} onChange={(e) => setForm({ ...form, decisions: e.target.value })} />
          </FormField>
          <FormField label="Kendala yang Ditemui">
            <TextareaInput rows={2} maxLength={800} value={form.obstacles} onChange={(e) => setForm({ ...form, obstacles: e.target.value })} />
          </FormField>
          <FormField label="Tindak Lanjut">
            <TextareaInput rows={2} maxLength={800} value={form.followUp} onChange={(e) => setForm({ ...form, followUp: e.target.value })} />
          </FormField>
          <FormActions onCancel={() => setModalOpen(false)} loading={saving} />
        </form>
      </Modal>

      <Modal open={Boolean(detailItem)} onClose={() => setDetailItem(null)} title={detailItem?.activityName || 'Detail Kegiatan'} subtitle={detailItem ? `${formatDateId(detailItem.date)} · ${detailItem.location || '-'} · ${detailItem.participantCount} peserta` : ''} maxWidth="max-w-2xl">
        {detailItem && (
          <div className="space-y-4 text-sm">
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">Hasil / Keputusan</p>
              <p className="text-slate-800 whitespace-pre-line leading-relaxed">{detailItem.decisions || '-'}</p>
            </div>
            <div className="pt-3 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-500 mb-1">Kendala</p>
              <p className="text-slate-800 whitespace-pre-line leading-relaxed">{detailItem.obstacles || '-'}</p>
            </div>
            <div className="pt-3 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-500 mb-1">Tindak Lanjut</p>
              <p className="text-slate-800 whitespace-pre-line leading-relaxed">{detailItem.followUp || '-'}</p>
            </div>
            <p className="text-xs text-slate-400 pt-2">Dicatat oleh: {detailItem.authorName || '-'}</p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Catatan"
        description={`Hapus catatan kegiatan "${deleteTarget?.activityName}"?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
