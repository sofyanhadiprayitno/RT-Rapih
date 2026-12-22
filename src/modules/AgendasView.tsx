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
} from 'firebase/firestore';
import { Pencil, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampNum, clampStr, formatDateId, formatRupiah, statusTextColor, todayIso } from '../lib/format';
import { useApp } from '../context/AppContext';
import type { AgendaItem } from '../types';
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

const STATUSES: AgendaItem['status'][] = ['Terjadwal', 'Berjalan', 'Selesai', 'Ditunda'];

export function AgendasView() {
  const { user, showToast } = useApp();
  const [items, setItems] = useState<AgendaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'Semua' | AgendaItem['itemKind']>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AgendaItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AgendaItem | null>(null);

  const [form, setForm] = useState({
    itemKind: 'Agenda' as AgendaItem['itemKind'],
    title: '',
    category: 'Rapat Warga',
    dateOrTarget: todayIso(),
    time: '09:00',
    location: '',
    coordinator: '',
    field: '',
    budget: '0',
    status: 'Terjadwal' as AgendaItem['status'],
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'agendas'), limit(200)));
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AgendaItem, 'id'>) }));
      list.sort((a, b) => (b.dateOrTarget || '').localeCompare(a.dateOrTarget || ''));
      setItems(list);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'agendas');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((a) => {
      if (kindFilter !== 'Semua' && a.itemKind !== kindFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        (a.category || '').toLowerCase().includes(q) ||
        (a.coordinator || '').toLowerCase().includes(q) ||
        (a.field || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, kindFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      itemKind: 'Agenda',
      title: '',
      category: 'Rapat Warga',
      dateOrTarget: todayIso(),
      time: '09:00',
      location: '',
      coordinator: '',
      field: '',
      budget: '0',
      status: 'Terjadwal',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (a: AgendaItem) => {
    setEditing(a);
    setForm({
      itemKind: a.itemKind,
      title: a.title,
      category: a.category || '',
      dateOrTarget: a.dateOrTarget || '',
      time: a.time || '',
      location: a.location || '',
      coordinator: a.coordinator || '',
      field: a.field || '',
      budget: String(a.budget || 0),
      status: a.status,
      notes: a.notes || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.title.trim()) return;
    setSaving(true);
    const payload = {
      itemKind: form.itemKind,
      title: clampStr(form.title, 160),
      category: clampStr(form.category, 80),
      dateOrTarget: clampStr(form.dateOrTarget, 40),
      time: clampStr(form.time, 40),
      location: clampStr(form.location, 160),
      coordinator: clampStr(form.coordinator, 100),
      field: clampStr(form.field, 80),
      budget: clampNum(form.budget, 0, 10000000000),
      status: form.status,
      notes: clampStr(form.notes, 600),
      updatedAt: serverTimestamp(),
    };
    try {
      if (editing) {
        await updateDoc(doc(db, 'agendas', editing.id), payload);
        showToast('Agenda/program diperbarui.');
      } else {
        await addDoc(collection(db, 'agendas'), {
          ...payload,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
        showToast('Agenda/program baru ditambahkan.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'agendas');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'agendas', deleteTarget.id));
      showToast('Data dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `agendas/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Agenda & Program Lingkungan"
        subtitle="Kelola rapat warga, kerja bakti, posyandu, serta program kerja dan anggarannya."
        primaryAction={{ label: 'Tambah Agenda / Program', onClick: openCreate }}
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Cari judul, koordinator, atau bidang..." />
        <SegmentedTabs
          value={kindFilter}
          onChange={setKindFilter}
          options={[
            { value: 'Semua', label: 'Semua', count: items.length },
            { value: 'Agenda', label: 'Agenda', count: items.filter((i) => i.itemKind === 'Agenda').length },
            { value: 'Program', label: 'Program Kerja', count: items.filter((i) => i.itemKind === 'Program').length },
          ]}
        />
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada agenda atau program kerja"
          description="Jadwalkan kegiatan warga maupun program kerja tahunan lengkap dengan penanggung jawab dan anggaran."
          actionLabel="Tambah Agenda Pertama"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="px-4 py-3">Jenis</th>
                  <th className="px-4 py-3">Judul &amp; Kategori</th>
                  <th className="px-4 py-3">Tanggal / Target</th>
                  <th className="px-4 py-3">Lokasi / Bidang</th>
                  <th className="px-4 py-3">Koordinator / PJ</th>
                  <th className="px-4 py-3 text-right">Anggaran</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 text-xs font-medium text-slate-600 whitespace-nowrap">{a.itemKind}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{a.title}</p>
                      <p className="text-xs text-slate-500">{a.category || '-'}</p>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {formatDateId(a.dateOrTarget)} {a.time ? `· ${a.time}` : ''}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {a.itemKind === 'Agenda' ? a.location || '-' : a.field || '-'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{a.coordinator || '-'}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {a.budget ? formatRupiah(a.budget) : '-'}
                    </td>
                    <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${statusTextColor(a.status)}`}>
                      {a.status}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => openEdit(a)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer" title="Ubah">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(a)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer" title="Hapus">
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Ubah Agenda / Program' : 'Tambah Agenda / Program'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Jenis" required>
              <SelectInput value={form.itemKind} onChange={(e) => setForm({ ...form, itemKind: e.target.value as AgendaItem['itemKind'] })}>
                <option value="Agenda">Agenda Kegiatan</option>
                <option value="Program">Program Kerja</option>
              </SelectInput>
            </FormField>
            <FormField label="Status" required>
              <SelectInput value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as AgendaItem['status'] })}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </SelectInput>
            </FormField>
          </div>
          <FormField label="Judul Kegiatan / Program" required>
            <TextInput required maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Kategori">
              <TextInput maxLength={80} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Rapat, Kerja Bakti..." />
            </FormField>
            <FormField label="Tanggal / Target">
              <TextInput type="date" value={form.dateOrTarget} onChange={(e) => setForm({ ...form, dateOrTarget: e.target.value })} />
            </FormField>
            <FormField label="Waktu">
              <TextInput maxLength={40} value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} placeholder="09:00 WIB" />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label={form.itemKind === 'Agenda' ? 'Lokasi' : 'Bidang'}>
              <TextInput
                maxLength={160}
                value={form.itemKind === 'Agenda' ? form.location : form.field}
                onChange={(e) =>
                  form.itemKind === 'Agenda'
                    ? setForm({ ...form, location: e.target.value })
                    : setForm({ ...form, field: e.target.value })
                }
              />
            </FormField>
            <FormField label={form.itemKind === 'Agenda' ? 'Koordinator' : 'Penanggung Jawab'}>
              <TextInput maxLength={100} value={form.coordinator} onChange={(e) => setForm({ ...form, coordinator: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Anggaran (Rp)">
            <TextInput type="number" min={0} value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
          </FormField>
          <FormField label="Catatan">
            <TextareaInput rows={2} maxLength={600} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <FormActions onCancel={() => setModalOpen(false)} loading={saving} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Data"
        description={`Hapus "${deleteTarget?.title}"?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
