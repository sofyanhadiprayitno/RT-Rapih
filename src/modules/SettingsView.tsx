import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2, UserCog } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { slugifyId } from '../lib/format';
import { THEME_OPTIONS, type AppSettings, type ThemeColor } from '../types';
import { FormField, PageHeader, TextareaInput, TextInput } from '../components/UI';

export function SettingsView() {
  const { settings, saveSettings, isAdmin, setActiveMenu, showToast } = useApp();
  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [newMenuName, setNewMenuName] = useState('');
  const [newMenuDesc, setNewMenuDesc] = useState('');
  const [newFieldName, setNewFieldName] = useState('');

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleThemeSelect = (color: ThemeColor) => {
    setForm((prev) => ({ ...prev, themeColor: color }));
    document.documentElement.setAttribute('data-theme', color);
  };

  const handleAddMenu = () => {
    const label = newMenuName.trim();
    if (!label) return;
    if (form.customMenus.length >= 10) {
      showToast('Maksimal 10 menu tambahan.', 'error');
      return;
    }
    const id = slugifyId(label);
    if (form.customMenus.some((m) => m.id === id)) {
      showToast('Menu dengan nama tersebut sudah ada.', 'error');
      return;
    }
    setForm((prev) => ({
      ...prev,
      customMenus: [...prev.customMenus, { id, label: label.slice(0, 60), description: newMenuDesc.trim().slice(0, 160) }],
    }));
    setNewMenuName('');
    setNewMenuDesc('');
  };

  const handleRemoveMenu = (id: string) => {
    setForm((prev) => ({
      ...prev,
      customMenus: prev.customMenus.filter((m) => m.id !== id),
    }));
  };

  const handleAddField = () => {
    const field = newFieldName.trim();
    if (!field) return;
    if (form.customResidentFields.length >= 10) {
      showToast('Maksimal 10 kolom tambahan data warga.', 'error');
      return;
    }
    if (form.customResidentFields.includes(field)) return;
    setForm((prev) => ({
      ...prev,
      customResidentFields: [...prev.customResidentFields, field.slice(0, 60)],
    }));
    setNewFieldName('');
  };

  const handleRemoveField = (field: string) => {
    setForm((prev) => ({
      ...prev,
      customResidentFields: prev.customResidentFields.filter((f) => f !== field),
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    try {
      await saveSettings(form);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengaturan Aplikasi"
        subtitle="Identitas RT/RW, warna tampilan, kolom kustom data warga, dan penambahan menu sesuai kebutuhan."
        secondaryActions={
          <button
            type="button"
            onClick={() => setActiveMenu('officers')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <UserCog className="w-4 h-4" />
            Kelola Akun Pengurus
          </button>
        }
      />

      {!isAdmin && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-4 text-sm">
          Hanya Admin Pengurus yang dapat mengubah pengaturan aplikasi. Anda saat ini dalam mode lihat saja.
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl">
        {/* Identitas RT/RW */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Identitas &amp; Kontak RT/RW</h2>
            <p className="text-xs text-slate-500">Ditampilkan pada navigasi, dashboard, dan kop surat pengantar.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama RT/RW / Lingkungan" required>
              <TextInput required disabled={!isAdmin} maxLength={120} value={form.orgName} onChange={(e) => setForm({ ...form, orgName: e.target.value })} />
            </FormField>
            <FormField label="Nama Ketua / Penandatangan Default">
              <TextInput disabled={!isAdmin} maxLength={100} value={form.chairmanName || ''} onChange={(e) => setForm({ ...form, chairmanName: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <FormField label="No. RT">
              <TextInput disabled={!isAdmin} maxLength={20} value={form.rtNumber || ''} onChange={(e) => setForm({ ...form, rtNumber: e.target.value })} />
            </FormField>
            <FormField label="No. RW">
              <TextInput disabled={!isAdmin} maxLength={20} value={form.rwNumber || ''} onChange={(e) => setForm({ ...form, rwNumber: e.target.value })} />
            </FormField>
            <FormField label="Kelurahan / Desa">
              <TextInput disabled={!isAdmin} maxLength={80} value={form.kelurahan || ''} onChange={(e) => setForm({ ...form, kelurahan: e.target.value })} />
            </FormField>
            <FormField label="Kecamatan">
              <TextInput disabled={!isAdmin} maxLength={80} value={form.kecamatan || ''} onChange={(e) => setForm({ ...form, kecamatan: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Kota / Kabupaten">
              <TextInput disabled={!isAdmin} maxLength={80} value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </FormField>
            <FormField label="Nomor Kontak">
              <TextInput disabled={!isAdmin} maxLength={40} value={form.contactPhone || ''} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
            </FormField>
            <FormField label="Email Sekretariat">
              <TextInput disabled={!isAdmin} type="email" maxLength={120} value={form.contactEmail || ''} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Alamat Sekretariat / Balai Warga">
            <TextareaInput rows={2} disabled={!isAdmin} maxLength={240} value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </FormField>
        </section>

        {/* Warna Tampilan */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Warna Tampilan Aplikasi</h2>
            <p className="text-xs text-slate-500">Pilih aksen utama yang digunakan pada tombol, menu aktif, dan indikator fokus.</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {THEME_OPTIONS.map((opt) => {
              const selected = form.themeColor === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => handleThemeSelect(opt.id)}
                  className={`flex items-center gap-3 p-3 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                    selected ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span className="w-5 h-5 rounded-md shrink-0" style={{ backgroundColor: opt.swatch }} />
                  <span className="text-sm font-medium text-slate-800">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Kolom Kustom Data Warga */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Kolom Kustom Data Warga</h2>
            <p className="text-xs text-slate-500">Tambahkan atribut khusus (maks. 10 kolom) yang otomatis muncul di formulir Data Warga dan ekspor CSV.</p>
          </div>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {form.customResidentFields.length === 0 ? (
              <p className="p-4 text-xs text-slate-400">Belum ada kolom tambahan.</p>
            ) : (
              form.customResidentFields.map((field) => (
                <div key={field} className="px-4 py-2.5 flex items-center justify-between gap-2 text-sm">
                  <span className="text-slate-800">{field}</span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleRemoveField(field)}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label={`Hapus ${field}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
          {isAdmin && (
            <div className="flex gap-2">
              <TextInput
                maxLength={60}
                value={newFieldName}
                onChange={(e) => setNewFieldName(e.target.value)}
                placeholder="Nama kolom baru (mis. Golongan Darah)"
              />
              <button
                type="button"
                onClick={handleAddField}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah
              </button>
            </div>
          )}
        </section>

        {/* Penambahan Menu / Fitur Kustom */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Menu Tambahan RT/RW</h2>
            <p className="text-xs text-slate-500">Buat modul pencatatan tambahan (maks. 10) seperti Bank Sampah, Karang Taruna, atau PKK yang langsung muncul di sidebar.</p>
          </div>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {form.customMenus.length === 0 ? (
              <p className="p-4 text-xs text-slate-400">Belum ada menu tambahan.</p>
            ) : (
              form.customMenus.map((m) => (
                <div key={m.id} className="px-4 py-3 flex items-center justify-between gap-2 text-sm">
                  <div>
                    <p className="font-medium text-slate-900">{m.label}</p>
                    <p className="text-xs text-slate-500">{m.description || 'Pencatatan kustom lingkungan'}</p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleRemoveMenu(m.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label={`Hapus ${m.label}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
          {isAdmin && (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-4">
                <TextInput
                  maxLength={60}
                  value={newMenuName}
                  onChange={(e) => setNewMenuName(e.target.value)}
                  placeholder="Nama menu (mis. Bank Sampah)"
                />
              </div>
              <div className="sm:col-span-6">
                <TextInput
                  maxLength={160}
                  value={newMenuDesc}
                  onChange={(e) => setNewMenuDesc(e.target.value)}
                  placeholder="Deskripsi singkat fungsi menu"
                />
              </div>
              <button
                type="button"
                onClick={handleAddMenu}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah
              </button>
            </div>
          )}
        </section>

        {isAdmin && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 text-sm font-medium text-white bg-accent rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
