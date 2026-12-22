import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import {
  ArrowRight,
  CalendarDays,
  CreditCard,
  FileText,
  MessageSquareWarning,
  Users,
  Wallet,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatDateId, formatRupiah, statusTextColor } from '../lib/format';
import { useApp } from '../context/AppContext';
import type { AgendaItem, CashTransaction, Complaint, DuesBill, MenuId, Resident } from '../types';
import { PageHeader, TableSkeleton } from '../components/UI';

export function DashboardView() {
  const { settings, setActiveMenu, canAccess } = useApp();
  const [loading, setLoading] = useState(true);
  const [residents, setResidents] = useState<Resident[]>([]);
  const [bills, setBills] = useState<DuesBill[]>([]);
  const [cashTxs, setCashTxs] = useState<CashTransaction[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [agendas, setAgendas] = useState<AgendaItem[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [resSnap, billSnap, cashSnap, compSnap, agSnap] = await Promise.all([
          getDocs(query(collection(db, 'residents'), limit(300))),
          getDocs(query(collection(db, 'duesBills'), limit(300))),
          getDocs(query(collection(db, 'cashTransactions'), orderBy('date', 'desc'), limit(200))),
          getDocs(query(collection(db, 'complaints'), orderBy('reportDate', 'desc'), limit(100))),
          getDocs(query(collection(db, 'agendas'), limit(100))),
        ]);
        if (!active) return;
        setResidents(resSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Resident, 'id'>) })));
        setBills(billSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DuesBill, 'id'>) })));
        setCashTxs(cashSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CashTransaction, 'id'>) })));
        setComplaints(compSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Complaint, 'id'>) })));
        setAgendas(agSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AgendaItem, 'id'>) })));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'dashboard');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => {
    const activeFamilies = residents.filter((r) => r.domicileStatus !== 'Pindah').length;
    const totalMembers = residents
      .filter((r) => r.domicileStatus !== 'Pindah')
      .reduce((acc, r) => acc + (r.familyCount || 0), 0);

    const unpaidBills = bills.filter((b) => b.status === 'Belum Dibayar' || b.status === 'Sebagian');
    const unpaidAmount = unpaidBills.reduce((acc, b) => acc + Math.max(0, (b.amount || 0) - (b.paidAmount || 0)), 0);

    const totalIn = cashTxs
      .filter((t) => t.txType === 'Pemasukan')
      .reduce((acc, t) => acc + (t.amount || 0), 0);
    const totalOut = cashTxs
      .filter((t) => t.txType === 'Pengeluaran')
      .reduce((acc, t) => acc + (t.amount || 0), 0);
    const balance = totalIn - totalOut;

    const openComplaints = complaints.filter((c) => c.status === 'Baru' || c.status === 'Diproses');

    return {
      activeFamilies,
      totalMembers,
      unpaidCount: unpaidBills.length,
      unpaidAmount,
      totalIn,
      totalOut,
      balance,
      openComplaints,
    };
  }, [residents, bills, cashTxs, complaints]);

  const cashChartData = useMemo(() => {
    const map = new Map<string, { month: string; Pemasukan: number; Pengeluaran: number }>();
    cashTxs.forEach((tx) => {
      const m = (tx.date || '').slice(0, 7);
      if (!m) return;
      if (!map.has(m)) map.set(m, { month: m, Pemasukan: 0, Pengeluaran: 0 });
      const entry = map.get(m)!;
      if (tx.txType === 'Pemasukan') entry.Pemasukan += tx.amount || 0;
      else entry.Pengeluaran += tx.amount || 0;
    });
    return Array.from(map.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6);
  }, [cashTxs]);

  const upcomingAgendas = useMemo(() => {
    return agendas
      .filter((a) => a.status !== 'Selesai')
      .sort((a, b) => (a.dateOrTarget || '').localeCompare(b.dateOrTarget || ''))
      .slice(0, 5);
  }, [agendas]);

  const quickActions: { id: MenuId; label: string; desc: string; icon: typeof Users }[] = [
    { id: 'residents', label: 'Data Warga', desc: 'Kelola kepala keluarga', icon: Users },
    { id: 'dues-payments', label: 'Pembayaran', desc: 'Catat iuran masuk', icon: CreditCard },
    { id: 'complaints', label: 'Pengaduan', desc: 'Tindak lanjuti laporan', icon: MessageSquareWarning },
    { id: 'letters', label: 'Surat Pengantar', desc: 'Terbitkan surat warga', icon: FileText },
    { id: 'cashbook', label: 'Buku Kas', desc: 'Pemasukan & pengeluaran', icon: Wallet },
    { id: 'agendas', label: 'Agenda', desc: 'Jadwal kegiatan & program', icon: CalendarDays },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Dashboard ${settings.orgName}`}
        subtitle={[settings.address, settings.contactPhone].filter(Boolean).join(' · ') || 'Ringkasan operasional dan layanan lingkungan RT/RW'}
      />

      {loading ? (
        <TableSkeleton rows={4} cols={4} />
      ) : (
        <>
          {/* 4-column Summary KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <p className="text-xs font-medium text-slate-500">Keluarga Aktif</p>
              <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                {stats.activeFamilies} KK
              </p>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {stats.totalMembers} jiwa terdaftar
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <p className="text-xs font-medium text-slate-500">Iuran Belum Lunas</p>
              <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                {formatRupiah(stats.unpaidAmount)}
              </p>
              <p className="text-xs text-amber-700 font-mono tabular-nums">
                {stats.unpaidCount} tagihan menunggu pembayaran
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <p className="text-xs font-medium text-slate-500">Saldo Kas Saat Ini</p>
              <p className={`text-2xl font-semibold font-mono tabular-nums ${stats.balance < 0 ? 'text-rose-700' : 'text-slate-900'}`}>
                {formatRupiah(stats.balance)}
              </p>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                Masuk {formatRupiah(stats.totalIn)}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <p className="text-xs font-medium text-slate-500">Pengaduan Perlu Tindakan</p>
              <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                {stats.openComplaints.length} Laporan
              </p>
              <p className="text-xs text-slate-500">
                Status Baru atau Diproses
              </p>
            </div>
          </div>

          {/* Quick Access Grid */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Akses Cepat</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {quickActions.filter((q) => canAccess(q.id)).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveMenu(item.id)}
                    className="group bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-4 text-left space-y-2 transition-colors cursor-pointer"
                  >
                    <Icon className="w-4 h-4 text-accent" />
                    <div>
                      <p className="text-sm font-medium text-slate-900">{item.label}</p>
                      <p className="text-xs text-slate-500 truncate">{item.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cash Chart & Open Complaints Split */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Arus Kas Bulanan</h2>
                  <p className="text-xs text-slate-500">Ringkasan pemasukan dan pengeluaran berdasarkan buku kas</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveMenu('cashbook')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline whitespace-nowrap cursor-pointer"
                >
                  Lihat Buku Kas <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="pt-4 flex-1 min-h-[240px]">
                {cashChartData.length === 0 ? (
                  <div className="h-full min-h-[220px] flex items-center justify-center text-sm text-slate-400">
                    Belum ada transaksi kas tercatat untuk ditampilkan.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={cashChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => `${Math.round(v / 1000)}rb`}
                      />
                      <Tooltip
                        formatter={(value) => formatRupiah(Number(value ?? 0))}
                        contentStyle={{
                          borderRadius: '8px',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="Pemasukan" fill="#0f766e" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Pengeluaran" fill="#e11d48" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Pengaduan Aktif</h2>
                  <p className="text-xs text-slate-500">Laporan yang masih perlu tindak lanjut</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveMenu('complaints')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline whitespace-nowrap cursor-pointer"
                >
                  Semua <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-slate-100 flex-1">
                {stats.openComplaints.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-400">
                    Tidak ada pengaduan aktif yang menunggu tindakan.
                  </p>
                ) : (
                  stats.openComplaints.slice(0, 5).map((item) => (
                    <div key={item.id} className="py-3 space-y-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="text-sm font-medium text-slate-900 truncate">{item.reporterName}</p>
                        <span className={`text-xs font-medium shrink-0 ${statusTextColor(item.status)}`}>
                          {item.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-1">{item.description}</p>
                      <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                        {formatDateId(item.reportDate)} · {item.location || item.category || 'Umum'}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Upcoming Agenda List */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Agenda Kegiatan Lingkungan</h2>
                <p className="text-xs text-slate-500">Rapat warga, kerja bakti, posyandu, dan program kerja mendatang</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveMenu('agendas')}
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline whitespace-nowrap cursor-pointer"
              >
                Kelola Agenda <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {upcomingAgendas.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-400">
                Belum ada agenda atau program kerja terjadwal.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500">
                      <th className="px-5 py-3">Kegiatan / Program</th>
                      <th className="px-5 py-3">Jenis</th>
                      <th className="px-5 py-3">Tanggal / Target</th>
                      <th className="px-5 py-3">Lokasi</th>
                      <th className="px-5 py-3">Koordinator</th>
                      <th className="px-5 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {upcomingAgendas.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3 font-medium text-slate-900">{a.title}</td>
                        <td className="px-5 py-3 text-slate-600">{a.itemKind}</td>
                        <td className="px-5 py-3 text-slate-600 font-mono tabular-nums whitespace-nowrap">
                          {formatDateId(a.dateOrTarget)} {a.time ? `· ${a.time}` : ''}
                        </td>
                        <td className="px-5 py-3 text-slate-600">{a.location || '-'}</td>
                        <td className="px-5 py-3 text-slate-600">{a.coordinator || '-'}</td>
                        <td className={`px-5 py-3 text-right text-xs font-medium ${statusTextColor(a.status)}`}>
                          {a.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
