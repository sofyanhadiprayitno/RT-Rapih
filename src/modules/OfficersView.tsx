import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Pencil, Shield, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampStr } from '../lib/format';
import { useApp } from '../context/AppContext';
import {
  ALL_CORE_PERMISSION_IDS,
  CORE_MENUS,
  type Officer,
  type OfficerInvite,
} from '../types';
import {
  ConfirmDialog,
  EmptyState,
  FormActions,
  FormField,
  Modal,
  PageHeader,
  SelectInput,
  TableSkeleton,
  TextInput,
} from '../components/UI';

export function OfficersView() {
  const { user, isAdmin, settings, showToast } = useApp();
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [invites, setInvites] = useState<OfficerInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOfficer, setEditingOfficer] = useState<Officer | null>(null);
  const [editingInvite, setEditingInvite] = useState<OfficerInvite | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'officer' | 'invite'; id: string; name: string } | null>(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    position: 'Sekretaris RT',
    area: '',
    status: 'Aktif' as 'Aktif' | 'Nonaktif',
    isAdmin: false,
    permissions: ['dashboard', 'residents', 'letters'] as string[],
    authNote: '',
  });

  const allPermissionOptions = [
    ...CORE_MENUS.map((m) => ({ id: m.id, label: m.label, group: m.group })),
    ...settings.customMenus.map((cm) => ({ id: `custom:${cm.id}`, label: cm.label, group: 'Menu Tambahan' })),
  ];

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const offSnap = await getDocs(query(collection(db, 'officers'), limit(100)));
      setOfficers(offSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Officer, 'id'>) })));
      if (isAdmin) {
        const invSnap = await getDocs(query(collection(db, 'officerInvites'), limit(100)));
        setInvites(invSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OfficerInvite, 'id'>) })));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'officers');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditingOfficer(null);
    setEditingInvite(null);
    setForm({
      name: '',
      email: '',
      phone: '',
      position: 'Bendahara',
      area: '',
      status: 'Aktif',
      isAdmin: false,
      permissions: ['dashboard', 'dues-bills', 'dues-payments', 'cashbook'],
      authNote: '',
    });
    setModalOpen(true);
  };

  const openEditOfficer = (o: Officer) => {
    setEditingOfficer(o);
    setEditingInvite(null);
    setForm({
      name: o.name,
      email: o.email,
      phone: o.phone || '',
      position: o.position,
      area: o.area || '',
      status: o.status,
      isAdmin: o.isAdmin,
      permissions: [...(o.permissions || ['dashboard'])],
      authNote: o.authNote || '',
    });
    setModalOpen(true);
  };

  const openEditInvite = (inv: OfficerInvite) => {
    setEditingOfficer(null);
    setEditingInvite(inv);
    setForm({
      name: inv.name,
      email: inv.email,
      phone: inv.phone || '',
      position: inv.position,
      area: inv.area || '',
      status: inv.status,
      isAdmin: inv.isAdmin,
      permissions: [...(inv.permissions || ['dashboard'])],
      authNote: '',
    });
    setModalOpen(true);
  };

  const togglePermission = (id: string) => {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(id)
        ? prev.permissions.filter((p) => p !== id)
        : [...prev.permissions, id],
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin || !form.name.trim() || !form.email.trim()) return;
    setSaving(true);
    const emailNormalized = form.email.trim().toLowerCase();
    const perms = form.isAdmin ? ALL_CORE_PERMISSION_IDS : Array.from(new Set(['dashboard', ...form.permissions])).slice(0, 30);

    try {
      if (editingOfficer) {
        await updateDoc(doc(db, 'officers', editingOfficer.id), {
          name: clampStr(form.name, 100),
          email: clampStr(emailNormalized, 120),
          phone: clampStr(form.phone, 40),
          position: clampStr(form.position, 80),
          area: clampStr(form.area, 120),
          status: form.status,
          isAdmin: form.isAdmin,
          permissions: perms,
          authNote: clampStr(form.authNote, 200),
          updatedAt: serverTimestamp(),
        });
        showToast('Informasi akun pengurus diperbarui.');
      } else if (editingInvite) {
        await updateDoc(doc(db, 'officerInvites', editingInvite.id), {
          name: clampStr(form.name, 100),
          phone: clampStr(form.phone, 40),
          position: clampStr(form.position, 80),
          area: clampStr(form.area, 120),
          status: form.status,
          isAdmin: form.isAdmin,
          permissions: perms,
        });
        showToast('Undangan pengurus diperbarui.');
      } else {
        // Save pre-registered invite keyed by email so first Google sign-in auto-links securely
        await setDoc(doc(db, 'officerInvites', emailNormalized), {
          email: clampStr(emailNormalized, 120),
          name: clampStr(form.name, 100),
          phone: clampStr(form.phone, 40),
          position: clampStr(form.position, 80),
          area: clampStr(form.area, 120),
          status: form.status,
          isAdmin: form.isAdmin,
          permissions: perms,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        });
        showToast('Akun pengurus didaftarkan. Saat masuk dengan email Google tersebut, akses langsung aktif.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'officers');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const col = deleteTarget.kind === 'officer' ? 'officers' : 'officerInvites';
      await deleteDoc(doc(db, col, deleteTarget.id));
      showToast('Akun pengurus dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, deleteTarget.id);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengurus & Akun"
        subtitle="Kelola daftar akun pengurus, jabatan, wilayah tugas, status aktif, dan hak akses menu."
        primaryAction={isAdmin ? { label: 'Tambah Pengurus', onClick: openCreate } : undefined}
      />

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-start gap-3 text-sm text-slate-600">
        <Shield className="w-4 h-4 text-accent mt-0.5 shrink-0" />
        <p className="leading-relaxed">
          Otentikasi dan keamanan kata sandi dikelola langsung melalui <span className="font-medium text-slate-900">Akun Google</span> masing-masing pengurus sehingga password tidak pernah disimpan di database aplikasi. Admin cukup mendaftarkan alamat email Google dan hak akses menu di bawah ini.
        </p>
      </div>

      {loading ? (
        <TableSkeleton rows={4} cols={6} />
      ) : (
        <div className="space-y-6">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Pengurus Aktif Terdaftar ({officers.length})</h2>
            {officers.length === 0 ? (
              <EmptyState
                title="Belum ada dokumen pengurus tertaut"
                description="Akun admin utama aktif secara otomatis. Tambahkan pengurus baru menggunakan email Google mereka."
                actionLabel={isAdmin ? 'Tambah Pengurus Pertama' : undefined}
                onAction={isAdmin ? openCreate : undefined}
              />
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                        <th className="px-4 py-3">Nama &amp; Email</th>
                        <th className="px-4 py-3">Kontak</th>
                        <th className="px-4 py-3">Jabatan &amp; Tugas</th>
                        <th className="px-4 py-3">Hak Akses</th>
                        <th className="px-4 py-3">Status</th>
                        {isAdmin && <th className="px-4 py-3 text-right">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {officers.map((o) => (
                        <tr key={o.id} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{o.name}</p>
                            <p className="text-xs font-mono text-slate-500">{o.email}</p>
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums text-slate-600">{o.phone || '-'}</td>
                          <td className="px-4 py-3">
                            <p className="text-slate-800">{o.position}</p>
                            <p className="text-xs text-slate-500">{o.area || '-'}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {o.isAdmin ? 'Admin Penuh' : `${(o.permissions || []).length} menu`}
                          </td>
                          <td className={`px-4 py-3 text-xs font-medium ${o.status === 'Aktif' ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {o.status}
                          </td>
                          {isAdmin && (
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-1">
                                <button type="button" onClick={() => openEditOfficer(o)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer" title="Ubah">
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button type="button" onClick={() => setDeleteTarget({ kind: 'officer', id: o.id, name: o.name })} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer" title="Hapus">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {isAdmin && invites.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Menunggu Login Pertama ({invites.length})</h2>
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                        <th className="px-4 py-3">Nama &amp; Email Undangan</th>
                        <th className="px-4 py-3">Jabatan &amp; Tugas</th>
                        <th className="px-4 py-3">Hak Akses</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {invites.map((inv) => (
                        <tr key={inv.id} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{inv.name}</p>
                            <p className="text-xs font-mono text-slate-500">{inv.email}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-slate-800">{inv.position}</p>
                            <p className="text-xs text-slate-500">{inv.area || '-'}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {inv.isAdmin ? 'Admin Penuh' : `${(inv.permissions || []).length} menu`}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-amber-700">Menunggu Masuk</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <button type="button" onClick={() => openEditInvite(inv)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer" title="Ubah">
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button type="button" onClick={() => setDeleteTarget({ kind: 'invite', id: inv.id, name: inv.name })} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer" title="Batalkan">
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
            </div>
          )}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingOfficer || editingInvite ? 'Ubah Akun Pengurus' : 'Daftarkan Akun Pengurus Baru'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Lengkap" required>
              <TextInput required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </FormField>
            <FormField label="Email Akun Google" required>
              <TextInput
                type="email"
                required
                disabled={Boolean(editingInvite)}
                maxLength={120}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="nama@gmail.com"
              />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Nomor Kontak">
              <TextInput maxLength={40} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </FormField>
            <FormField label="Jabatan" required>
              <TextInput required maxLength={80} value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} />
            </FormField>
            <FormField label="Wilayah / Tugas">
              <TextInput maxLength={120} value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} placeholder="Blok A-B / Keuangan" />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Status Akun" required>
              <SelectInput value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'Aktif' | 'Nonaktif' })}>
                <option value="Aktif">Aktif</option>
                <option value="Nonaktif">Nonaktif</option>
              </SelectInput>
            </FormField>
            <FormField label="Tingkat Akses">
              <label className="flex items-center gap-2.5 h-[38px] px-3 border border-slate-200 rounded-lg cursor-pointer bg-white">
                <input
                  type="checkbox"
                  checked={form.isAdmin}
                  onChange={(e) => setForm({ ...form, isAdmin: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <span className="text-sm text-slate-800">Admin Penuh (semua menu &amp; pengaturan)</span>
              </label>
            </FormField>
          </div>

          {!form.isAdmin && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-700">Hak Akses Menu</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {allPermissionOptions.map((perm) => (
                  <label
                    key={perm.id}
                    className="flex items-center gap-2 px-2.5 py-2 border border-slate-200 rounded-lg text-xs text-slate-700 cursor-pointer hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={perm.id === 'dashboard' || form.permissions.includes(perm.id)}
                      disabled={perm.id === 'dashboard'}
                      onChange={() => togglePermission(perm.id)}
                    />
                    <span className="truncate">{perm.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {editingOfficer && (
            <FormField label="Catatan Keamanan / Pengelolaan Akun">
              <TextInput
                maxLength={200}
                value={form.authNote}
                onChange={(e) => setForm({ ...form, authNote: e.target.value })}
                placeholder="Catatan reset akses / pergantian perangkat"
              />
            </FormField>
          )}

          <FormActions onCancel={() => setModalOpen(false)} submitLabel="Simpan Akun" loading={saving} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Akun Pengurus"
        description={`Hapus akses pengurus untuk ${deleteTarget?.name}?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
      />
    </div>
  );
}
