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
import { Download, Eye, Pencil, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampNum, clampStr, exportToCsv, formatDateId, statusTextColor, todayIso } from '../lib/format';
import { useApp } from '../context/AppContext';
import type { Resident } from '../types';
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

const STATUS_OPTIONS: Resident['domicileStatus'][] = ['Aktif', 'Kontrak', 'Sementara', 'Pindah'];

interface ResidentFormState {
  headName: string;
  address: string;
  blockHouse: string;
  phone: string;
  familyCount: string;
  moveInDate: string;
  domicileStatus: Resident['domicileStatus'];
  notes: string;
  customFields: Record<string, string>;
}

const emptyForm = (): ResidentFormState => ({
  headName: '',
  address: '',
  blockHouse: '',
  phone: '',
  familyCount: '1',
  moveInDate: todayIso(),
  domicileStatus: 'Aktif',
  notes: '',
  customFields: {},
});

export function ResidentsView() {
  const { user, settings, showToast } = useApp();
  const [items, setItems] = useState<Resident[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | Resident['domicileStatus']>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<Resident | null>(null);
  const [editing, setEditing] = useState<Resident | null>(null);
  const [form, setForm] = useState<ResidentFormState>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Resident | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'residents'), orderBy('headName', 'asc'), limit(300)));
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Resident, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'residents');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((r) => {
      if (statusFilter !== 'Semua' && r.domicileStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        r.headName.toLowerCase().includes(q) ||
        (r.blockHouse || '').toLowerCase().includes(q) ||
        (r.address || '').toLowerCase().includes(q) ||
        (r.phone || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setModalOpen(true);
  };

  const openEdit = (item: Resident) => {
    setEditing(item);
    setForm({
      headName: item.headName,
      address: item.address || '',
      blockHouse: item.blockHouse || '',
      phone: item.phone || '',
      familyCount: String(item.familyCount || 1),
      moveInDate: item.moveInDate || '',
      domicileStatus: item.domicileStatus,
      notes: item.notes || '',
      customFields: { ...(item.customFields || {}) },
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.headName.trim()) return;
    setSaving(true);
    const cleanedCustom: Record<string, string> = {};
    settings.customResidentFields.slice(0, 10).forEach((field) => {
      const val = form.customFields[field];
      if (val && val.trim()) cleanedCustom[field] = clampStr(val, 160);
    });

    const basePayload = {
      headName: clampStr(form.headName, 120),
      address: clampStr(form.address, 240),
      blockHouse: clampStr(form.blockHouse, 60),
      phone: clampStr(form.phone, 40),
      familyCount: clampNum(form.familyCount, 1, 50),
      moveInDate: clampStr(form.moveInDate, 20),
      domicileStatus: form.domicileStatus,
      notes: clampStr(form.notes, 500),
      customFields: cleanedCustom,
      updatedAt: serverTimestamp(),
    };

    try {
      if (editing) {
        await updateDoc(doc(db, 'residents', editing.id), basePayload);
        showToast('Data warga berhasil diperbarui.');
      } else {
        await addDoc(collection(db, 'residents'), {
          ...basePayload,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
        showToast('Data warga baru berhasil ditambahkan.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'residents');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'residents', deleteTarget.id));
      showToast('Data warga berhasil dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `residents/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const customCols = settings.customResidentFields.slice(0, 10);
    const headers = [
      'Nama Kepala Keluarga',
      'Blok / No. Rumah',
      'Alamat',
      'Kontak',
      'Jumlah Anggota',
      'Tanggal Menetap',
      'Status Domisili',
      'Catatan',
      ...customCols,
    ];
    const rows = filtered.map((r) => [
      r.headName,
      r.blockHouse || '',
      r.address || '',
      r.phone || '',
      r.familyCount,
      r.moveInDate || '',
      r.domicileStatus,
      r.notes || '',
      ...customCols.map((c) => r.customFields?.[c] || ''),
    ]);
    exportToCsv(`data-warga-${todayIso()}.csv`, headers, rows);
    showToast(`${rows.length} data warga diunduh ke CSV.`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Data Warga"
        subtitle={`${items.filter((i) => i.domicileStatus !== 'Pindah').length} keluarga aktif · ${items.filter((i) => i.domicileStatus !== 'Pindah').reduce((a, b) => a + (b.familyCount || 0), 0)} jiwa terdaftar`}
        primaryAction={{ label: 'Tambah Warga', onClick: openCreate }}
        secondaryActions={
          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Unduh CSV
          </button>
        }
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Cari nama, blok, alamat, atau telepon..." />
        <SegmentedTabs
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'Semua', label: 'Semua', count: items.length },
            ...STATUS_OPTIONS.map((s) => ({
              value: s,
              label: s,
              count: items.filter((i) => i.domicileStatus === s).length,
            })),
          ]}
        />
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada data warga"
          description="Catat kepala keluarga, alamat, blok rumah, nomor kontak, jumlah anggota, dan status domisili warga."
          actionLabel="Tambah Warga Pertama"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="px-4 py-3">Kepala Keluarga</th>
                  <th className="px-4 py-3">Blok / Rumah</th>
                  <th className="px-4 py-3">Kontak</th>
                  <th className="px-4 py-3 text-right">Anggota</th>
                  <th className="px-4 py-3">Menetap</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{item.headName}</p>
                      <p className="text-xs text-slate-500 truncate max-w-[260px]">{item.address || '-'}</p>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-700">{item.blockHouse || '-'}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600">{item.phone || '-'}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{item.familyCount}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateId(item.moveInDate)}
                    </td>
                    <td className={`px-4 py-3 text-xs font-medium ${statusTextColor(item.domicileStatus)}`}>
                      {item.domicileStatus}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailItem(item)}
                          className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                          title="Lihat detail"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                          title="Ubah"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer"
                          title="Hapus"
                        >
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

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Ubah Data Warga' : 'Tambah Data Warga'}
        subtitle="Isi informasi kepala keluarga, alamat, dan kolom tambahan sesuai kebutuhan RT/RW."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Kepala Keluarga" required>
              <TextInput
                required
                maxLength={120}
                value={form.headName}
                onChange={(e) => setForm({ ...form, headName: e.target.value })}
                placeholder="Contoh: Budi Santoso"
              />
            </FormField>
            <FormField label="Blok / Nomor Rumah">
              <TextInput
                maxLength={60}
                value={form.blockHouse}
                onChange={(e) => setForm({ ...form, blockHouse: e.target.value })}
                placeholder="Contoh: Blok B / No. 14"
              />
            </FormField>
          </div>

          <FormField label="Alamat Lengkap">
            <TextInput
              maxLength={240}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Nama jalan atau gang"
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Nomor Kontak">
              <TextInput
                maxLength={40}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="0812..."
              />
            </FormField>
            <FormField label="Jumlah Anggota Keluarga" required>
              <TextInput
                type="number"
                min={1}
                max={50}
                required
                value={form.familyCount}
                onChange={(e) => setForm({ ...form, familyCount: e.target.value })}
              />
            </FormField>
            <FormField label="Tanggal Mulai Menetap">
              <TextInput
                type="date"
                value={form.moveInDate}
                onChange={(e) => setForm({ ...form, moveInDate: e.target.value })}
              />
            </FormField>
          </div>

          <FormField label="Status Domisili" required>
            <SelectInput
              value={form.domicileStatus}
              onChange={(e) => setForm({ ...form, domicileStatus: e.target.value as Resident['domicileStatus'] })}
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </SelectInput>
          </FormField>

          {settings.customResidentFields.length > 0 && (
            <div className="pt-2 border-t border-slate-100 space-y-3">
              <p className="text-xs font-medium text-slate-500">Informasi Tambahan (Kolom Kustom)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {settings.customResidentFields.slice(0, 10).map((field) => (
                  <FormField key={field} label={field}>
                    <TextInput
                      maxLength={160}
                      value={form.customFields[field] || ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          customFields: { ...form.customFields, [field]: e.target.value },
                        })
                      }
                    />
                  </FormField>
                ))}
              </div>
            </div>
          )}

          <FormField label="Catatan">
            <TextareaInput
              rows={2}
              maxLength={500}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Catatan tambahan bila diperlukan"
            />
          </FormField>

          <FormActions onCancel={() => setModalOpen(false)} submitLabel={editing ? 'Simpan Perubahan' : 'Simpan Data'} loading={saving} />
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={detailItem?.headName || 'Detail Warga'}
        subtitle={detailItem ? `${detailItem.blockHouse || '-'} · ${detailItem.domicileStatus}` : ''}
      >
        {detailItem && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-500">Nomor Kontak</p>
                <p className="font-mono text-slate-900">{detailItem.phone || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Jumlah Anggota</p>
                <p className="font-mono text-slate-900">{detailItem.familyCount} jiwa</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Tanggal Menetap</p>
                <p className="font-mono text-slate-900">{formatDateId(detailItem.moveInDate)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status Domisili</p>
                <p className={`font-medium ${statusTextColor(detailItem.domicileStatus)}`}>{detailItem.domicileStatus}</p>
              </div>
            </div>
            <div>
              <p className="text-xs text-slate-500">Alamat Lengkap</p>
              <p className="text-slate-900">{detailItem.address || '-'}</p>
            </div>
            {detailItem.customFields && Object.keys(detailItem.customFields).length > 0 && (
              <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-4">
                {Object.entries(detailItem.customFields).map(([k, v]) => (
                  <div key={k}>
                    <p className="text-xs text-slate-500">{k}</p>
                    <p className="text-slate-900">{v || '-'}</p>
                  </div>
                ))}
              </div>
            )}
            {detailItem.notes && (
              <div className="pt-3 border-t border-slate-100">
                <p className="text-xs text-slate-500">Catatan</p>
                <p className="text-slate-700 leading-relaxed">{detailItem.notes}</p>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Data Warga"
        description={`Yakin ingin menghapus data keluarga ${deleteTarget?.headName}? Tindakan ini tidak dapat dibatalkan.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
