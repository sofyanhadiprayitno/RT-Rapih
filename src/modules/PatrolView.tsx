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
import type { PatrolSchedule } from '../types';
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

const STATUSES: PatrolSchedule['attendanceStatus'][] = ['Terjadwal', 'Hadir', 'Sebagian Hadir', 'Tidak Hadir'];

export function PatrolView() {
  const { user, showToast } = useApp();
  const [items, setItems] = useState<PatrolSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | PatrolSchedule['attendanceStatus']>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PatrolSchedule | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PatrolSchedule | null>(null);

  const [form, setForm] = useState({
    date: todayIso(),
    shiftGroup: 'Regu A',
    officerNames: '',
    startTime: '22:00',
    endTime: '04:00',
    patrolArea: '',
    attendanceStatus: 'Terjadwal' as PatrolSchedule['attendanceStatus'],
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'patrolSchedules'), orderBy('date', 'desc'), limit(200)));
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PatrolSchedule, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'patrolSchedules');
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
      if (statusFilter !== 'Semua' && p.attendanceStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        p.shiftGroup.toLowerCase().includes(q) ||
        p.officerNames.toLowerCase().includes(q) ||
        (p.patrolArea || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      date: todayIso(),
      shiftGroup: 'Regu A',
      officerNames: '',
      startTime: '22:00',
      endTime: '04:00',
      patrolArea: '',
      attendanceStatus: 'Terjadwal',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (p: PatrolSchedule) => {
    setEditing(p);
    setForm({
      date: p.date,
      shiftGroup: p.shiftGroup,
      officerNames: p.officerNames,
      startTime: p.startTime || '',
      endTime: p.endTime || '',
      patrolArea: p.patrolArea || '',
      attendanceStatus: p.attendanceStatus,
      notes: p.notes || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.shiftGroup.trim() || !form.officerNames.trim()) return;
    setSaving(true);
    const payload = {
      date: clampStr(form.date, 20),
      shiftGroup: clampStr(form.shiftGroup, 60),
      officerNames: clampStr(form.officerNames, 300),
      startTime: clampStr(form.startTime, 10),
      endTime: clampStr(form.endTime, 10),
      patrolArea: clampStr(form.patrolArea, 200),
      attendanceStatus: form.attendanceStatus,
      notes: clampStr(form.notes, 500),
      updatedAt: serverTimestamp(),
    };
    try {
      if (editing) {
        await updateDoc(doc(db, 'patrolSchedules', editing.id), payload);
        showToast('Jadwal ronda diperbarui.');
      } else {
        await addDoc(collection(db, 'patrolSchedules'), {
          ...payload,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
        showToast('Jadwal ronda berhasil ditambahkan.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'patrolSchedules');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'patrolSchedules', deleteTarget.id));
      showToast('Jadwal ronda dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `patrolSchedules/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Jadwal Ronda"
        subtitle="Pengaturan tanggal, regu keamanan, area patroli, jam tugas, dan status kehadiran petugas."
        primaryAction={{ label: 'Tambah Jadwal', onClick: openCreate }}
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Cari regu, nama petugas, atau area..." />
        <SegmentedTabs
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'Semua', label: 'Semua', count: items.length },
            ...STATUSES.map((s) => ({ value: s, label: s, count: items.filter((i) => i.attendanceStatus === s).length })),
          ]}
        />
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada jadwal ronda"
          description="Atur jadwal giliran siskamling/ronda malam lengkap dengan daftar petugas dan catatan pelaksanaannya."
          actionLabel="Tambah Jadwal Pertama"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Regu</th>
                  <th className="px-4 py-3">Jam Tugas</th>
                  <th className="px-4 py-3">Petugas</th>
                  <th className="px-4 py-3">Area Patroli</th>
                  <th className="px-4 py-3">Kehadiran</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">{formatDateId(p.date)}</td>
                    <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">{p.shiftGroup}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {p.startTime || '-'} – {p.endTime || '-'}
                    </td>
                    <td className="px-4 py-3 text-slate-700 max-w-[240px]">{p.officerNames}</td>
                    <td className="px-4 py-3 text-slate-600">{p.patrolArea || '-'}</td>
                    <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${statusTextColor(p.attendanceStatus)}`}>
                      {p.attendanceStatus}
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Ubah Jadwal Ronda' : 'Tambah Jadwal Ronda'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Tanggal Ronda" required>
              <TextInput type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </FormField>
            <FormField label="Regu / Jadwal" required>
              <TextInput required maxLength={60} value={form.shiftGroup} onChange={(e) => setForm({ ...form, shiftGroup: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Jam Mulai">
              <TextInput type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
            </FormField>
            <FormField label="Jam Selesai">
              <TextInput type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Nama Petugas (pisahkan dengan koma)" required>
            <TextareaInput rows={2} required maxLength={300} value={form.officerNames} onChange={(e) => setForm({ ...form, officerNames: e.target.value })} />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Area Patroli">
              <TextInput maxLength={200} value={form.patrolArea} onChange={(e) => setForm({ ...form, patrolArea: e.target.value })} placeholder="Blok A - C, Pos Utama" />
            </FormField>
            <FormField label="Status Kehadiran" required>
              <SelectInput value={form.attendanceStatus} onChange={(e) => setForm({ ...form, attendanceStatus: e.target.value as PatrolSchedule['attendanceStatus'] })}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </SelectInput>
            </FormField>
          </div>
          <FormField label="Catatan Pelaksanaan">
            <TextareaInput rows={2} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <FormActions onCancel={() => setModalOpen(false)} loading={saving} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Jadwal Ronda"
        description={`Hapus jadwal ${deleteTarget?.shiftGroup} tanggal ${formatDateId(deleteTarget?.date)}?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
