import { ErrorBoundary } from './components/ErrorBoundary';
import { AppProvider, useApp } from './context/AppContext';
import { AuthGate } from './components/AuthGate';
import { AppShell } from './components/AppShell';
import { DashboardView } from './modules/DashboardView';
import { ResidentsView } from './modules/ResidentsView';
import { MutationsView } from './modules/MutationsView';
import { DuesBillsView } from './modules/DuesBillsView';
import { DuesPaymentsView } from './modules/DuesPaymentsView';
import { CashbookView } from './modules/CashbookView';
import { ComplaintsView } from './modules/ComplaintsView';
import { LettersView } from './modules/LettersView';
import { PatrolView } from './modules/PatrolView';
import { AgendasView } from './modules/AgendasView';
import { ActivityNotesView } from './modules/ActivityNotesView';
import { AssetsView } from './modules/AssetsView';
import { ProcurementsView } from './modules/ProcurementsView';
import { SocialAidView } from './modules/SocialAidView';
import { ContactsView } from './modules/ContactsView';
import { ArchivesView } from './modules/ArchivesView';
import { OfficersView } from './modules/OfficersView';
import { SettingsView } from './modules/SettingsView';
import { CustomMenuView } from './modules/CustomMenuView';

function WorkspaceRouter() {
  const { authReady, officerLoading, user, isAuthorizedOfficer, activeMenu, canAccess, settings } = useApp();

  if (!authReady || officerLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-slate-300 border-t-slate-800 rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-500">Memuat ruang kerja RT/RW...</p>
        </div>
      </div>
    );
  }

  if (!user || !isAuthorizedOfficer) {
    return <AuthGate />;
  }

  const renderContent = () => {
    if (!canAccess(activeMenu)) {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
          <h2 className="text-base font-semibold text-slate-900">Akses Terbatas</h2>
          <p className="text-sm text-slate-500">Akun pengurus Anda tidak memiliki izin untuk membuka menu ini.</p>
        </div>
      );
    }

    if (activeMenu.startsWith('custom:')) {
      const id = activeMenu.replace('custom:', '');
      const menuCfg = settings.customMenus.find((m) => m.id === id);
      if (menuCfg) return <CustomMenuView key={menuCfg.id} menu={menuCfg} />;
      return <DashboardView />;
    }

    switch (activeMenu) {
      case 'dashboard':
        return <DashboardView />;
      case 'residents':
        return <ResidentsView />;
      case 'mutations':
        return <MutationsView />;
      case 'dues-bills':
        return <DuesBillsView />;
      case 'dues-payments':
        return <DuesPaymentsView />;
      case 'cashbook':
        return <CashbookView />;
      case 'complaints':
        return <ComplaintsView />;
      case 'letters':
        return <LettersView />;
      case 'patrol':
        return <PatrolView />;
      case 'agendas':
        return <AgendasView />;
      case 'activity-notes':
        return <ActivityNotesView />;
      case 'assets':
        return <AssetsView />;
      case 'procurements':
        return <ProcurementsView />;
      case 'social-aid':
        return <SocialAidView />;
      case 'contacts':
        return <ContactsView />;
      case 'archives':
        return <ArchivesView />;
      case 'officers':
        return <OfficersView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return <AppShell>{renderContent()}</AppShell>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <WorkspaceRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}
