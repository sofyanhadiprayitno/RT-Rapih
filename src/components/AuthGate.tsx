import { useState } from 'react';
import { Building2, LogOut, ShieldAlert, Copy, Check } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../types';

export function AuthGate() {
  const { user, loginWithGoogle, logout } = useApp();
  const [signingIn, setSigningIn] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await loginWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  const copyUid = () => {
    if (!user?.uid) return;
    navigator.clipboard?.writeText(user.uid);
    setCopiedUid(true);
    window.setTimeout(() => setCopiedUid(false), 2000);
  };

  // Logged in, but NOT an active authorized officer
  if (user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-900">Akses Pengurus Diperlukan</h1>
              <p className="text-xs text-slate-500">Akun Anda belum terdaftar sebagai pengurus aktif</p>
            </div>
          </div>

          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <p>
              Untuk menjaga keamanan data warga dan keuangan lingkungan, sistem hanya dapat diakses oleh akun pengurus yang telah didaftarkan oleh Admin RT/RW.
            </p>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Email Anda</span>
                <span className="font-mono text-slate-900 truncate">{user.email}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">UID</span>
                <button
                  type="button"
                  onClick={copyUid}
                  className="inline-flex items-center gap-1.5 font-mono text-slate-700 hover:text-slate-900 cursor-pointer"
                >
                  <span className="truncate max-w-[160px]">{user.uid}</span>
                  {copiedUid ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Hubungi admin pengurus ({BOOTSTRAPPED_ADMIN_EMAIL}) untuk mengaktifkan akses email Anda melalui menu Pengurus &amp; Akun.
            </p>
          </div>

          <button
            type="button"
            onClick={logout}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Keluar / Ganti Akun Google
          </button>
        </div>
      </div>
    );
  }

  // Unauthenticated Sign-In screen with balanced 2-column architectural split
  return (
    <div className="min-h-screen bg-slate-50 grid lg:grid-cols-12 items-stretch">
      {/* Left Architectural Image Panel */}
      <div className="hidden lg:block lg:col-span-6 relative overflow-hidden bg-slate-900">
        <img
          src="/src/assets/images/balai_warga_hero_1797937039868.jpg"
          alt="Balai Warga lingkungan perumahan modern"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-10 text-white space-y-3 max-w-xl">
          <p className="text-xs font-medium tracking-wide text-slate-300">
            Administrasi Lingkungan Terpadu
          </p>
          <h2 className="text-3xl font-semibold leading-tight tracking-tight" style={{ textWrap: 'balance' }}>
            Kelola data warga, keuangan, layanan surat, dan kegiatan RT/RW dalam satu sistem rapi.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Akses berbasis akun pengurus dengan pencatatan tersimpan aman secara permanen di cloud untuk sekretaris, bendahara, dan ketua lingkungan.
          </p>
        </div>
      </div>

      {/* Right Sign-In Form Panel */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-8">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2.5 text-slate-900">
              <div className="w-9 h-9 rounded-lg bg-accent flex items-center justify-center text-white">
                <Building2 className="w-5 h-5" />
              </div>
              <span className="text-xl font-semibold tracking-tight">WargaRapi</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 pt-2" style={{ textWrap: 'balance' }}>
              Masuk ke Ruang Pengurus RT/RW
            </h1>
            <p className="text-sm text-slate-500 leading-relaxed">
              Gunakan akun Google yang terdaftar sebagai pengurus untuk mengelola administrasi warga, iuran, kas, pengaduan, surat pengantar, jadwal ronda, dan arsip lingkungan.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <button
              type="button"
              onClick={handleLogin}
              disabled={signingIn}
              className="w-full inline-flex items-center justify-center gap-3 px-4 py-3 text-sm font-medium text-white bg-accent rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
                />
              </svg>
              {signingIn ? 'Membuka jendela masuk...' : 'Masuk dengan Akun Google'}
            </button>

            <div className="pt-4 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs text-slate-500">
              <div>
                <p className="font-medium text-slate-700">18 Modul Terpadu</p>
                <p>Warga, kas, ronda, hingga arsip</p>
              </div>
              <div>
                <p className="font-medium text-slate-700">Hak Akses Pengurus</p>
                <p>Atur menu per jabatan dengan aman</p>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-400">
            Admin utama dapat menambahkan akun pengurus baru di menu Pengurus &amp; Akun setelah masuk.
          </p>
        </div>
      </div>
    </div>
  );
}
