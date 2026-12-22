import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ALL_CORE_PERMISSION_IDS,
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_SETTINGS,
  type AppSettings,
  type MenuId,
  type Officer,
} from '../types';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: number;
  text: string;
  type: ToastType;
}

interface AppContextValue {
  user: User | null;
  authReady: boolean;
  officerLoading: boolean;
  officer: Officer | null;
  isAdmin: boolean;
  isAuthorizedOfficer: boolean;
  settings: AppSettings;
  settingsLoading: boolean;
  activeMenu: MenuId;
  setActiveMenu: (menu: MenuId) => void;
  canAccess: (menuId: MenuId) => boolean;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  saveSettings: (next: AppSettings) => Promise<void>;
  showToast: (text: string, type?: ToastType) => void;
  toasts: ToastMessage[];
  dismissToast: (id: number) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [officerLoading, setOfficerLoading] = useState(false);
  const [officer, setOfficer] = useState<Officer | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAuthorizedOfficer, setIsAuthorizedOfficer] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [activeMenu, setActiveMenu] = useState<MenuId>('dashboard');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((text: string, type: ToastType = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, text, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Apply dynamic theme color attribute to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.themeColor || 'teal');
  }, [settings.themeColor]);

  const loadSettings = useCallback(async () => {
    setSettingsLoading(true);
    try {
      const snap = await getDoc(doc(db, 'settings', 'main'));
      if (snap.exists()) {
        const data = snap.data() as Partial<AppSettings>;
        setSettings({
          ...DEFAULT_SETTINGS,
          ...data,
          customMenus: Array.isArray(data.customMenus) ? data.customMenus : [],
          customResidentFields: Array.isArray(data.customResidentFields)
            ? data.customResidentFields
            : DEFAULT_SETTINGS.customResidentFields,
        });
      } else {
        setSettings(DEFAULT_SETTINGS);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'settings/main');
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  // Resolve officer access on login
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setOfficer(null);
      setIsAdmin(false);
      setIsAuthorizedOfficer(false);

      if (!currentUser || !currentUser.emailVerified) {
        setAuthReady(true);
        setOfficerLoading(false);
        return;
      }

      setOfficerLoading(true);
      const emailLower = (currentUser.email || '').toLowerCase();
      const isBootstrap = emailLower === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

      try {
        // Check direct officer doc first
        const officerRef = doc(db, 'officers', currentUser.uid);
        const officerSnap = await getDoc(officerRef);

        if (officerSnap.exists()) {
          const data = { id: officerSnap.id, ...(officerSnap.data() as Omit<Officer, 'id'>) };
          setOfficer(data);
          const active = data.status === 'Aktif';
          setIsAdmin(isBootstrap || (active && data.isAdmin));
          setIsAuthorizedOfficer(isBootstrap || active);
        } else if (isBootstrap) {
          // Bootstrapped admin has immediate access without requiring a doc first
          setIsAdmin(true);
          setIsAuthorizedOfficer(true);
          setOfficer({
            id: currentUser.uid,
            uid: currentUser.uid,
            name: currentUser.displayName || 'Admin Utama RT/RW',
            email: currentUser.email || BOOTSTRAPPED_ADMIN_EMAIL,
            position: 'Ketua / Admin Utama',
            status: 'Aktif',
            isAdmin: true,
            permissions: ALL_CORE_PERMISSION_IDS,
          });
        } else if (currentUser.email) {
          // Check pre-registered invite keyed by email
          const inviteRef = doc(db, 'officerInvites', currentUser.email);
          const inviteSnap = await getDoc(inviteRef);
          if (inviteSnap.exists()) {
            const invite = inviteSnap.data();
            const newOfficerPayload = {
              uid: currentUser.uid,
              name: invite.name || currentUser.displayName || 'Pengurus',
              email: currentUser.email,
              phone: invite.phone || '',
              position: invite.position || 'Pengurus',
              area: invite.area || '',
              status: invite.status || 'Aktif',
              isAdmin: Boolean(invite.isAdmin),
              permissions: Array.isArray(invite.permissions) ? invite.permissions : ['dashboard'],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
              createdBy: currentUser.uid,
            };
            await setDoc(officerRef, newOfficerPayload);
            try {
              await deleteDoc(inviteRef);
            } catch {
              // Invite cleanup optional
            }
            const linkedOfficer: Officer = {
              id: currentUser.uid,
              uid: currentUser.uid,
              name: newOfficerPayload.name,
              email: newOfficerPayload.email,
              phone: newOfficerPayload.phone,
              position: newOfficerPayload.position,
              area: newOfficerPayload.area,
              status: newOfficerPayload.status,
              isAdmin: newOfficerPayload.isAdmin,
              permissions: newOfficerPayload.permissions,
            };
            setOfficer(linkedOfficer);
            setIsAdmin(linkedOfficer.status === 'Aktif' && linkedOfficer.isAdmin);
            setIsAuthorizedOfficer(linkedOfficer.status === 'Aktif');
          }
        }
      } catch (err) {
        console.error('Officer verification error:', err);
        if (isBootstrap) {
          setIsAdmin(true);
          setIsAuthorizedOfficer(true);
        }
      } finally {
        setOfficerLoading(false);
        setAuthReady(true);
      }
    });

    return unsub;
  }, []);

  // Load settings only when user is an authorized officer
  useEffect(() => {
    if (authReady && user && isAuthorizedOfficer) {
      loadSettings().catch(() => {
        // Fallback to default settings if unreadable
        setSettings(DEFAULT_SETTINGS);
      });
    }
  }, [authReady, user, isAuthorizedOfficer, loadSettings]);

  const canAccess = useCallback(
    (menuId: MenuId): boolean => {
      if (isAdmin) return true;
      if (!isAuthorizedOfficer || !officer) return false;
      if (menuId === 'dashboard') return true;
      if (menuId.startsWith('custom:')) {
        return officer.permissions.includes(menuId) || officer.permissions.includes('settings');
      }
      return officer.permissions.includes(menuId);
    },
    [isAdmin, isAuthorizedOfficer, officer]
  );

  const loginWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      showToast('Gagal masuk dengan Google. Silakan coba lagi.', 'error');
    }
  }, [showToast]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setActiveMenu('dashboard');
  }, []);

  const saveSettings = useCallback(
    async (next: AppSettings) => {
      if (!user) return;
      const payload = {
        orgName: next.orgName.trim().slice(0, 120) || 'RT / RW',
        rtNumber: (next.rtNumber || '').trim().slice(0, 20),
        rwNumber: (next.rwNumber || '').trim().slice(0, 20),
        kelurahan: (next.kelurahan || '').trim().slice(0, 80),
        kecamatan: (next.kecamatan || '').trim().slice(0, 80),
        city: (next.city || '').trim().slice(0, 80),
        address: (next.address || '').trim().slice(0, 240),
        contactPhone: (next.contactPhone || '').trim().slice(0, 40),
        contactEmail: (next.contactEmail || '').trim().slice(0, 120),
        chairmanName: (next.chairmanName || '').trim().slice(0, 100),
        themeColor: next.themeColor,
        customMenus: next.customMenus.slice(0, 10),
        customResidentFields: next.customResidentFields.slice(0, 10),
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      };
      try {
        await setDoc(doc(db, 'settings', 'main'), payload);
        setSettings(next);
        showToast('Pengaturan aplikasi berhasil disimpan.');
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'settings/main');
      }
    },
    [user, showToast]
  );

  return (
    <AppContext.Provider
      value={{
        user,
        authReady,
        officerLoading,
        officer,
        isAdmin,
        isAuthorizedOfficer,
        settings,
        settingsLoading,
        activeMenu,
        setActiveMenu,
        canAccess,
        loginWithGoogle,
        logout,
        refreshSettings: loadSettings,
        saveSettings,
        showToast,
        toasts,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
