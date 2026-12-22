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
import { Pencil, Printer, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampStr, formatDateId, statusTextColor, todayIso } from '../lib/format';
import { useApp } from '../context/AppContext';
import type { LetterRecord } from '../types';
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

const STATUSES: LetterRecord['status'][] = ['Diajukan', 'Diverifikasi', 'Diterbitkan', 'Ditolak'];

export function LettersView() {
  const { user, settings, showToast } = useApp();
  const [items, setItems] = useState<LetterRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | LetterRecord['status']>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState<LetterRecord | null>(null);
  const [editing, setEditing] = useState<LetterRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LetterRecord | null>(null);

  const [form, setForm] = useState({
    applicantName: '',
    address: '',
    letterType: 'Surat Pengantar Domisili',
    purpose: '',
    letterNumber: '',
    requestDate: todayIso(),
    issueDate: '',
    signerName: settings.chairmanName || '',
    status: 'Diajukan' as LetterRecord['status'],
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'letters'), orderBy('requestDate', 'desc'), limit(200)));
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LetterRecord, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'letters');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((l) => {
      if (statusFilter !== 'Semua' && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        l.applicantName.toLowerCase().includes(q) ||
        l.letterType.toLowerCase().includes(q) ||
        (l.letterNumber || '').toLowerCase().includes(q) ||
        l.purpose.toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    const numSeq = String(items.length + 1).padStart(3, '0');
    const year = new Date().getFullYear();
    setForm({
      applicantName: '',
      address: '',
      letterType: 'Surat Pengantar Domisili',
      purpose: '',
      letterNumber: `${numSeq}/RT${settings.rtNumber || '04'}-RW${settings.rwNumber || '07'}/${year}`,
      requestDate: todayIso(),
      issueDate: '',
      signerName: settings.chairmanName || '',
      status: 'Diajukan',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (l: LetterRecord) => {
    setEditing(l);
    setForm({
      applicantName: l.applicantName,
      address: l.address || '',
      letterType: l.letterType,
      purpose: l.purpose,
      letterNumber: l.letterNumber || '',
      requestDate: l.requestDate,
      issueDate: l.issueDate || '',
      signerName: l.signerName || '',
      status: l.status,
      notes: l.notes || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.applicantName.trim() || !form.purpose.trim()) return;
    setSaving(true);
    const payload = {
      applicantName: clampStr(form.applicantName, 120),
      address: clampStr(form.address, 200),
      letterType: clampStr(form.letterType, 100),
      purpose: clampStr(form.purpose, 300),
      letterNumber: clampStr(form.letterNumber, 80),
      requestDate: clampStr(form.requestDate, 20),
      issueDate: clampStr(form.issueDate, 20),
      signerName: clampStr(form.signerName, 100),
      status: form.status,
      notes: clampStr(form.notes, 500),
      updatedAt: serverTimestamp(),
    };
    try {
      if (editing) {
        await updateDoc(doc(db, 'letters', editing.id), payload);
        showToast('Data surat pengantar diperbarui.');
      } else {
        await addDoc(collection(db, 'letters'), {
          ...payload,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
        showToast('Permohonan surat pengantar ditambahkan.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'letters');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'letters', deleteTarget.id));
      showToast('Surat pengantar dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `letters/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Surat Pengantar"
        subtitle="Pencatatan permohonan, penomoran, verifikasi, penerbitan, dan pratinjau cetak surat warga."
        primaryAction={{ label: 'Catat Surat Baru', onClick: openCreate }}
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Cari pemohon, nomor surat, atau keperluan..." />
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
          title="Belum ada permohonan surat pengantar"
          description="Kelola surat domisili, pengantar KTP/KK, SKTM, izin usaha, dan surat keterangan lainnya."
          actionLabel="Catat Surat Pertama"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="px-4 py-3">Nomor Surat</th>
                  <th className="px-4 py-3">Pemohon</th>
                  <th className="px-4 py-3">Jenis &amp; Keperluan</th>
                  <th className="px-4 py-3">Tgl Mohon / Terbit</th>
                  <th className="px-4 py-3">Penandatangan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {l.letterNumber || '-'}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{l.applicantName}</p>
                      <p className="text-xs text-slate-500 truncate max-w-[180px]">{l.address || '-'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-800">{l.letterType}</p>
                      <p className="text-xs text-slate-500 truncate max-w-[220px]">{l.purpose}</p>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      <p>{formatDateId(l.requestDate)}</p>
                      {l.issueDate && <p className="text-slate-400">Terbit: {formatDateId(l.issueDate)}</p>}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{l.signerName || '-'}</td>
                    <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${statusTextColor(l.status)}`}>
                      {l.status}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => setPreviewItem(l)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer" title="Pratinjau / Cetak">
                          <Printer className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => openEdit(l)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer" title="Ubah">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(l)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer" title="Hapus">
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Ubah Surat Pengantar' : 'Catat Surat Pengantar'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Pemohon" required>
              <TextInput required maxLength={120} value={form.applicantName} onChange={(e) => setForm({ ...form, applicantName: e.target.value })} />
            </FormField>
            <FormField label="Nomor Surat">
              <TextInput maxLength={80} value={form.letterNumber} onChange={(e) => setForm({ ...form, letterNumber: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Alamat Pemohon">
            <TextInput maxLength={200} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </FormField>
          <FormField label="Jenis Surat" required>
            <TextInput required maxLength={100} value={form.letterType} onChange={(e) => setForm({ ...form, letterType: e.target.value })} placeholder="Domisili, KTP/KK, SKTM, Usaha..." />
          </FormField>
          <FormField label="Keperluan" required>
            <TextareaInput rows={2} required maxLength={300} value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Tanggal Permohonan" required>
              <TextInput type="date" required value={form.requestDate} onChange={(e) => setForm({ ...form, requestDate: e.target.value })} />
            </FormField>
            <FormField label="Tanggal Penerbitan">
              <TextInput type="date" value={form.issueDate} onChange={(e) => setForm({ ...form, issueDate: e.target.value })} />
            </FormField>
            <FormField label="Status" required>
              <SelectInput value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as LetterRecord['status'] })}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </SelectInput>
            </FormField>
          </div>
          <FormField label="Penandatangan">
            <TextInput maxLength={100} value={form.signerName} onChange={(e) => setForm({ ...form, signerName: e.target.value })} />
          </FormField>
          <FormField label="Catatan">
            <TextareaInput rows={2} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <FormActions onCancel={() => setModalOpen(false)} loading={saving} />
        </form>
      </Modal>

      <Modal open={Boolean(previewItem)} onClose={() => setPreviewItem(null)} title="Pratinjau Surat Pengantar" maxWidth="max-w-2xl">
        {previewItem && (
          <div className="space-y-6">
            <div className="border border-slate-300 rounded-lg p-8 space-y-6 text-slate-900 bg-white">
              <div className="text-center border-b-2 border-slate-900 pb-4 space-y-1">
                <p className="text-base font-bold uppercase tracking-wide">{settings.orgName}</p>
                <p className="text-xs text-slate-600">
                  {[settings.address, settings.kelurahan ? `Kel. ${settings.kelurahan}` : '', settings.kecamatan ? `Kec. ${settings.kecamatan}` : '', settings.city]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                {settings.contactPhone && <p className="text-xs text-slate-600">Telp: {settings.contactPhone}</p>}
              </div>

              <div className="text-center space-y-1">
                <p className="text-sm font-bold uppercase underline">{previewItem.letterType}</p>
                <p className="text-xs font-mono">Nomor: {previewItem.letterNumber || '-'}</p>
              </div>

              <div className="text-sm space-y-3 leading-relaxed">
                <p>Yang bertanda tangan di bawah ini, pengurus {settings.orgName}, dengan ini menerangkan bahwa:</p>
                <table className="w-full text-sm">
                  <tbody>
                    <tr>
                      <td className="w-40 py-1 text-slate-600">Nama Lengkap</td>
                      <td className="py-1 font-medium">: {previewItem.applicantName}</td>
                    </tr>
                    <tr>
                      <td className="py-1 text-slate-600">Alamat</td>
                      <td className="py-1">: {previewItem.address || '-'}</td>
                    </tr>
                    <tr>
                      <td className="py-1 text-slate-600 align-top">Keperluan</td>
                      <td className="py-1">: {previewItem.purpose}</td>
                    </tr>
                  </tbody>
                </table>
                <p>Demikian surat pengantar ini dibuat untuk dipergunakan sebagaimana mestinya.</p>
              </div>

              <div className="flex justify-end pt-6">
                <div className="text-center text-sm space-y-12 min-w-[200px]">
                  <div>
                    <p>{settings.city || 'Tempat'}, {formatDateId(previewItem.issueDate || previewItem.requestDate)}</p>
                    <p className="font-medium">Pengurus {settings.orgName}</p>
                  </div>
                  <p className="font-semibold underline">{previewItem.signerName || settings.chairmanName || 'Ketua RT/RW'}</p>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-accent rounded-lg cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Cetak Surat
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Surat Pengantar"
        description={`Hapus surat atas nama ${deleteTarget?.applicantName}?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
