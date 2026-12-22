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
import { ArrowLeftRight, Pencil, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampNum, clampStr, formatDateId, statusTextColor, todayIso } from '../lib/format';
import { useApp } from '../context/AppContext';
import type { AssetItem, AssetTransaction } from '../types';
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

const CONDITIONS: AssetItem['condition'][] = ['Baik', 'Perlu Perbaikan', 'Rusak', 'Dihapuskan'];
const TX_TYPES: AssetTransaction['txType'][] = ['Masuk', 'Dipinjam', 'Dikembalikan', 'Dihapuskan'];

export function AssetsView() {
  const { user, officer, showToast } = useApp();
  const [items, setItems] = useState<AssetItem[]>([]);
  const [txs, setTxs] = useState<AssetTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'inventaris' | 'riwayat'>('inventaris');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txAsset, setTxAsset] = useState<AssetItem | null>(null);
  const [editing, setEditing] = useState<AssetItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AssetItem | null>(null);

  const [form, setForm] = useState({
    itemKind: 'Barang' as AssetItem['itemKind'],
    name: '',
    category: '',
    location: '',
    quantity: '1',
    availableQty: '1',
    condition: 'Baik' as AssetItem['condition'],
    custodian: officer?.name || '',
    notes: '',
  });

  const [txForm, setTxForm] = useState({
    txType: 'Dipinjam' as AssetTransaction['txType'],
    quantity: '1',
    borrowerName: '',
    dueDate: '',
    txDate: todayIso(),
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [assetSnap, txSnap] = await Promise.all([
        getDocs(query(collection(db, 'assets'), orderBy('name', 'asc'), limit(200))),
        getDocs(query(collection(db, 'assetTransactions'), orderBy('txDate', 'desc'), limit(200))),
      ]);
      setItems(assetSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssetItem, 'id'>) })));
      setTxs(txSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssetTransaction, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'assets');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((a) => {
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        (a.location || '').toLowerCase().includes(q) ||
        (a.custodian || '').toLowerCase().includes(q) ||
        (a.category || '').toLowerCase().includes(q)
      );
    });
  }, [items, search]);

  const filteredTxs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return txs.filter((t) => {
      if (!q) return true;
      return (
        t.assetName.toLowerCase().includes(q) ||
        (t.borrowerName || '').toLowerCase().includes(q) ||
        t.txType.toLowerCase().includes(q)
      );
    });
  }, [txs, search]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      itemKind: 'Barang',
      name: '',
      category: '',
      location: '',
      quantity: '1',
      availableQty: '1',
      condition: 'Baik',
      custodian: officer?.name || '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (a: AssetItem) => {
    setEditing(a);
    setForm({
      itemKind: a.itemKind,
      name: a.name,
      category: a.category || '',
      location: a.location || '',
      quantity: String(a.quantity),
      availableQty: String(a.availableQty),
      condition: a.condition,
      custodian: a.custodian || '',
      notes: a.notes || '',
    });
    setModalOpen(true);
  };

  const openTx = (a: AssetItem) => {
    setTxAsset(a);
    setTxForm({
      txType: 'Dipinjam',
      quantity: '1',
      borrowerName: '',
      dueDate: '',
      txDate: todayIso(),
      notes: '',
    });
    setTxModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !form.name.trim()) return;
    setSaving(true);
    const total = clampNum(form.quantity, 0, 100000);
    const avail = clampNum(form.availableQty, 0, total);
    const payload = {
      itemKind: form.itemKind,
      name: clampStr(form.name, 120),
      category: clampStr(form.category, 80),
      location: clampStr(form.location, 160),
      quantity: total,
      availableQty: avail,
      condition: form.condition,
      custodian: clampStr(form.custodian, 100),
      notes: clampStr(form.notes, 500),
      updatedAt: serverTimestamp(),
    };
    try {
      if (editing) {
        await updateDoc(doc(db, 'assets', editing.id), payload);
        showToast('Aset/inventaris diperbarui.');
      } else {
        await addDoc(collection(db, 'assets'), {
          ...payload,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
        showToast('Aset/inventaris baru ditambahkan.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'assets');
    } finally {
      setSaving(false);
    }
  };

  const handleTxSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !txAsset) return;
    const qty = clampNum(txForm.quantity, 1, 100000);
    setSaving(true);
    try {
      await addDoc(collection(db, 'assetTransactions'), {
        assetId: txAsset.id,
        assetName: txAsset.name,
        txType: txForm.txType,
        quantity: qty,
        borrowerName: clampStr(txForm.borrowerName, 120),
        dueDate: clampStr(txForm.dueDate, 20),
        txDate: clampStr(txForm.txDate, 20),
        notes: clampStr(txForm.notes, 400),
        createdAt: serverTimestamp(),
        createdBy: user.uid,
      });

      let nextTotal = txAsset.quantity;
      let nextAvail = txAsset.availableQty;
      let nextCond = txAsset.condition;
      if (txForm.txType === 'Masuk') {
        nextTotal += qty;
        nextAvail += qty;
      } else if (txForm.txType === 'Dipinjam') {
        nextAvail = Math.max(0, nextAvail - qty);
      } else if (txForm.txType === 'Dikembalikan') {
        nextAvail = Math.min(nextTotal, nextAvail + qty);
      } else if (txForm.txType === 'Dihapuskan') {
        nextTotal = Math.max(0, nextTotal - qty);
        nextAvail = Math.max(0, nextAvail - qty);
        if (nextTotal === 0) nextCond = 'Dihapuskan';
      }

      await updateDoc(doc(db, 'assets', txAsset.id), {
        quantity: nextTotal,
        availableQty: nextAvail,
        condition: nextCond,
        updatedAt: serverTimestamp(),
      });

      showToast(`Mutasi barang "${txForm.txType}" berhasil dicatat.`);
      setTxModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'assetTransactions');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'assets', deleteTarget.id));
      showToast('Aset/inventaris dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `assets/${deleteTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Aset & Inventaris"
        subtitle="Pendataan fasilitas, barang lingkungan, ketersediaan, serta riwayat masuk, pinjam, kembali, dan penghapusan."
        primaryAction={{ label: 'Tambah Aset / Barang', onClick: openCreate }}
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Cari nama barang, lokasi, atau peminjam..." />
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'inventaris', label: 'Daftar Aset & Barang', count: items.length },
            { value: 'riwayat', label: 'Riwayat Peminjaman / Mutasi', count: txs.length },
          ]}
        />
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : tab === 'inventaris' ? (
        filteredItems.length === 0 ? (
          <EmptyState
            title="Belum ada aset atau inventaris"
            description="Catat tenda, kursi, sound system, peralatan kerja bakti, atau fasilitas lingkungan lainnya."
            actionLabel="Tambah Aset Pertama"
            onAction={openCreate}
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                    <th className="px-4 py-3">Nama</th>
                    <th className="px-4 py-3">Jenis</th>
                    <th className="px-4 py-3">Lokasi Simpan</th>
                    <th className="px-4 py-3 text-right">Tersedia / Total</th>
                    <th className="px-4 py-3">Penanggung Jawab</th>
                    <th className="px-4 py-3">Kondisi</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{a.name}</p>
                        {a.category && <p className="text-xs text-slate-500">{a.category}</p>}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{a.itemKind}</td>
                      <td className="px-4 py-3 text-slate-600">{a.location || '-'}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                        {a.availableQty} / {a.quantity}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{a.custodian || '-'}</td>
                      <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${statusTextColor(a.condition)}`}>
                        {a.condition}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => openTx(a)} className="p-1.5 text-slate-400 hover:text-accent rounded-md cursor-pointer" title="Catat masuk / pinjam / kembali">
                            <ArrowLeftRight className="w-4 h-4" />
                          </button>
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
        )
      ) : filteredTxs.length === 0 ? (
        <EmptyState
          title="Belum ada riwayat pergerakan barang"
          description="Klik ikon panah pada daftar aset untuk mencatat barang masuk, dipinjam, dikembalikan, atau dihapuskan."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Barang</th>
                  <th className="px-4 py-3">Aktivitas</th>
                  <th className="px-4 py-3 text-right">Jumlah</th>
                  <th className="px-4 py-3">Peminjam / Pihak</th>
                  <th className="px-4 py-3">Batas Kembali</th>
                  <th className="px-4 py-3">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTxs.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">{formatDateId(t.txDate)}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{t.assetName}</td>
                    <td className={`px-4 py-3 text-xs font-medium ${statusTextColor(t.txType)}`}>{t.txType}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">{t.quantity}</td>
                    <td className="px-4 py-3 text-slate-600">{t.borrowerName || '-'}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {t.dueDate ? formatDateId(t.dueDate) : '-'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 max-w-[200px] truncate">{t.notes || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Asset Create/Edit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Ubah Aset / Inventaris' : 'Tambah Aset / Inventaris'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Jenis" required>
              <SelectInput value={form.itemKind} onChange={(e) => setForm({ ...form, itemKind: e.target.value as AssetItem['itemKind'] })}>
                <option value="Barang">Barang Inventaris</option>
                <option value="Fasilitas">Fasilitas / Aset</option>
              </SelectInput>
            </FormField>
            <FormField label="Kondisi" required>
              <SelectInput value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value as AssetItem['condition'] })}>
                {CONDITIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </SelectInput>
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Aset / Barang" required>
              <TextInput required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </FormField>
            <FormField label="Kategori">
              <TextInput maxLength={80} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Acara, Kebersihan, Elektronik..." />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Jumlah Total" required>
              <TextInput type="number" min={0} required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            </FormField>
            <FormField label="Jumlah Tersedia" required>
              <TextInput type="number" min={0} required value={form.availableQty} onChange={(e) => setForm({ ...form, availableQty: e.target.value })} />
            </FormField>
            <FormField label="Penanggung Jawab">
              <TextInput maxLength={100} value={form.custodian} onChange={(e) => setForm({ ...form, custodian: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Lokasi / Penyimpanan">
            <TextInput maxLength={160} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Gudang Balai Warga" />
          </FormField>
          <FormField label="Catatan">
            <TextareaInput rows={2} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <FormActions onCancel={() => setModalOpen(false)} loading={saving} />
        </form>
      </Modal>

      {/* Asset Transaction Modal */}
      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title={`Mutasi Inventaris: ${txAsset?.name || ''}`}
        subtitle={txAsset ? `Tersedia saat ini: ${txAsset.availableQty} dari ${txAsset.quantity}` : ''}
      >
        <form onSubmit={handleTxSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Jenis Mutasi" required>
              <SelectInput value={txForm.txType} onChange={(e) => setTxForm({ ...txForm, txType: e.target.value as AssetTransaction['txType'] })}>
                {TX_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Jumlah" required>
              <TextInput type="number" min={1} required value={txForm.quantity} onChange={(e) => setTxForm({ ...txForm, quantity: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Tanggal" required>
              <TextInput type="date" required value={txForm.txDate} onChange={(e) => setTxForm({ ...txForm, txDate: e.target.value })} />
            </FormField>
            <FormField label="Batas Pengembalian (bila dipinjam)">
              <TextInput type="date" value={txForm.dueDate} onChange={(e) => setTxForm({ ...txForm, dueDate: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Nama Peminjam / Pihak Terkait">
            <TextInput maxLength={120} value={txForm.borrowerName} onChange={(e) => setTxForm({ ...txForm, borrowerName: e.target.value })} />
          </FormField>
          <FormField label="Catatan">
            <TextareaInput rows={2} maxLength={400} value={txForm.notes} onChange={(e) => setTxForm({ ...txForm, notes: e.target.value })} />
          </FormField>
          <FormActions onCancel={() => setTxModalOpen(false)} submitLabel="Simpan Mutasi" loading={saving} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Aset"
        description={`Hapus "${deleteTarget?.name}" dari daftar aset & inventaris?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
