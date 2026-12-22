import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { Download, ExternalLink, FileText, Trash2, Upload } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampStr, currentPeriod, formatFileSize, safeExternalUrl } from '../lib/format';
import { useApp } from '../context/AppContext';
import type { ArchiveDoc } from '../types';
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

const CATEGORIES: ArchiveDoc['category'][] = [
  'Surat',
  'Notulen',
  'Keuangan',
  'Kegiatan',
  'Aset',
  'Data Warga',
  'Lainnya',
];

const MAX_UPLOAD_BYTES = 250 * 1024; // 250 KB safe for Firestore blob doc

export function ArchivesView() {
  const { user, officer, showToast } = useApp();
  const [items, setItems] = useState<ArchiveDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'Semua' | ArchiveDoc['category']>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ArchiveDoc | null>(null);

  const [form, setForm] = useState({
    title: '',
    category: 'Surat' as ArchiveDoc['category'],
    docNumber: '',
    period: currentPeriod(),
    uploaderName: officer?.name || '',
    description: '',
    externalUrl: '',
  });
  const [fileMeta, setFileMeta] = useState<{ name: string; type: string; size: number; dataUrl: string } | null>(null);
  const [fileError, setFileError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'archives'), orderBy('createdAt', 'desc'), limit(200)));
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ArchiveDoc, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'archives');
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
      if (catFilter !== 'Semua' && a.category !== catFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        (a.docNumber || '').toLowerCase().includes(q) ||
        (a.period || '').toLowerCase().includes(q) ||
        (a.uploaderName || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, catFilter]);

  const openCreate = () => {
    setForm({
      title: '',
      category: 'Surat',
      docNumber: '',
      period: currentPeriod(),
      uploaderName: officer?.name || '',
      description: '',
      externalUrl: '',
    });
    setFileMeta(null);
    setFileError('');
    setModalOpen(true);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setFileError('');
    const file = e.target.files?.[0];
    if (!file) {
      setFileMeta(null);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setFileError('Ukuran file melebihi 250 KB untuk unggahan langsung. Gunakan kolom tautan eksternal (misalnya Google Drive) untuk file yang lebih besar.');
      setFileMeta(null);
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length <= 360000) {
        setFileMeta({
          name: file.name.slice(0, 160),
          type: (file.type || 'application/octet-stream').slice(0, 100),
          size: file.size,
          dataUrl: reader.result,
        });
      } else {
        setFileError('File terlalu besar setelah dikodekan. Gunakan tautan eksternal.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.title.trim()) return;
    setSaving(true);
    try {
      const ref = await addDoc(collection(db, 'archives'), {
        title: clampStr(form.title, 160),
        category: form.category,
        docNumber: clampStr(form.docNumber, 80),
        period: clampStr(form.period, 40),
        uploaderName: clampStr(form.uploaderName, 100),
        description: clampStr(form.description, 500),
        fileName: fileMeta?.name || '',
        fileType: fileMeta?.type || '',
        fileSize: fileMeta?.size || 0,
        externalUrl: clampStr(form.externalUrl, 400),
        hasBlob: Boolean(fileMeta),
        createdAt: serverTimestamp(),
        createdBy: user.uid,
      });

      if (fileMeta) {
        await setDoc(doc(db, 'archiveBlobs', ref.id), {
          dataUrl: fileMeta.dataUrl,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
      }

      showToast('Dokumen arsip berhasil disimpan.');
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'archives');
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async (item: ArchiveDoc) => {
    if (item.hasBlob) {
      setDownloadingId(item.id);
      try {
        const blobSnap = await getDoc(doc(db, 'archiveBlobs', item.id));
        if (blobSnap.exists()) {
          const dataUrl = blobSnap.data().dataUrl as string;
          const a = document.createElement('a');
          a.href = dataUrl;
          a.download = item.fileName || `${item.title}`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        } else {
          showToast('Berkas tidak ditemukan.', 'error');
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `archiveBlobs/${item.id}`);
      } finally {
        setDownloadingId(null);
      }
      return;
    }

    const safeUrl = safeExternalUrl(item.externalUrl);
    if (safeUrl) {
      const a = document.createElement('a');
      a.href = safeUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'archives', deleteTarget.id));
      if (deleteTarget.hasBlob) {
        try {
          await deleteDoc(doc(db, 'archiveBlobs', deleteTarget.id));
        } catch {
          // Blob cleanup optional
        }
      }
      showToast('Dokumen arsip dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `archives/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dokumen & Arsip"
        subtitle="Pengelompokan dokumen surat, notulen, keuangan, kegiatan, aset, dan data warga beserta unduhan."
        primaryAction={{ label: 'Unggah Dokumen', onClick: openCreate, icon: <Upload className="w-4 h-4" /> }}
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Cari judul, nomor dokumen, atau pengunggah..." />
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
        <TableSkeleton rows={5} cols={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada dokumen di arsip"
          description="Unggah berkas (maks 250 KB) atau simpan tautan dokumen penting RT/RW agar tersusun rapi."
          actionLabel="Unggah Dokumen Pertama"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="px-4 py-3">Dokumen</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3">Nomor &amp; Periode</th>
                  <th className="px-4 py-3">Pengunggah</th>
                  <th className="px-4 py-3 text-right">Berkas</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const extUrl = safeExternalUrl(item.externalUrl);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3">
                        <div className="flex items-start gap-2.5">
                          <FileText className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium text-slate-900">{item.title}</p>
                            {item.description && <p className="text-xs text-slate-500 truncate max-w-[260px]">{item.description}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{item.category}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        <p>{item.docNumber || '-'}</p>
                        <p className="text-slate-400">{item.period || '-'}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{item.uploaderName || '-'}</td>
                      <td className="px-4 py-3 text-right text-xs text-slate-500 whitespace-nowrap">
                        {item.hasBlob ? formatFileSize(item.fileSize) : extUrl ? 'Tautan' : '-'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {(item.hasBlob || extUrl) && (
                            <button
                              type="button"
                              onClick={() => handleDownload(item)}
                              disabled={downloadingId === item.id}
                              className="p-1.5 text-slate-500 hover:text-accent rounded-md cursor-pointer disabled:opacity-50"
                              title={item.hasBlob ? 'Unduh file' : 'Buka tautan'}
                            >
                              {item.hasBlob ? <Download className="w-4 h-4" /> : <ExternalLink className="w-4 h-4" />}
                            </button>
                          )}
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
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Unggah Dokumen & Arsip">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Judul Dokumen" required>
              <TextInput required maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </FormField>
            <FormField label="Kategori" required>
              <SelectInput value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ArchiveDoc['category'] })}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </SelectInput>
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Nomor Dokumen">
              <TextInput maxLength={80} value={form.docNumber} onChange={(e) => setForm({ ...form, docNumber: e.target.value })} />
            </FormField>
            <FormField label="Periode">
              <TextInput maxLength={40} value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} placeholder="2026-12" />
            </FormField>
            <FormField label="Pengunggah">
              <TextInput maxLength={100} value={form.uploaderName} onChange={(e) => setForm({ ...form, uploaderName: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Unggah File (Maks. 250 KB)" hint="Mendukung PDF, gambar, CSV, atau dokumen kecil langsung tersimpan di database.">
            <input
              type="file"
              onChange={handleFileChange}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-slate-200 file:text-xs file:font-medium file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
            />
            {fileMeta && (
              <p className="text-xs text-emerald-700 mt-1">
                Siap diunggah: {fileMeta.name} ({formatFileSize(fileMeta.size)})
              </p>
            )}
            {fileError && <p className="text-xs text-rose-600 mt-1">{fileError}</p>}
          </FormField>
          <FormField label="Atau Tautan Eksternal (Google Drive / URL)">
            <TextInput type="url" maxLength={400} value={form.externalUrl} onChange={(e) => setForm({ ...form, externalUrl: e.target.value })} placeholder="https://drive.google.com/..." />
          </FormField>
          <FormField label="Keterangan">
            <TextareaInput rows={2} maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </FormField>
          <FormActions onCancel={() => setModalOpen(false)} submitLabel="Simpan Dokumen" loading={saving} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Dokumen Arsip"
        description={`Hapus "${deleteTarget?.title}" beserta berkasnya dari arsip?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
