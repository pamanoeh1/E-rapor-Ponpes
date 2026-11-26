import { useCallback, useEffect, useState } from 'react';
import type { AuthSession, PortalStateResponse, PublicClassSummary } from './types/rapor';
import { api } from './utils/api';
import { applyDocumentFavicon } from './utils/favicon';
import { PortalMicrosite } from './components/PortalMicrosite';
import { AuthModal } from './components/AuthModal';
import { AdminDashboard } from './components/AdminDashboard';
import { ClassWorkspace } from './components/ClassWorkspace';
import { FloatingFalakWidget } from './components/FloatingFalakWidget';

type ViewMode =
  | { view: 'portal' }
  | { view: 'admin' }
  | { view: 'class'; classId: string; fromAdmin?: boolean };

export default function App() {
  const [portal, setPortal] = useState<PortalStateResponse | null>(null);
  const [selectedYear, setSelectedYear] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>({ view: 'portal' });
  const [authModal, setAuthModal] = useState<
    | { type: 'admin'; needsSetup: boolean }
    | { type: 'class'; classSummary: PublicClassSummary }
    | null
  >(null);

  const loadPortal = useCallback(async (yearOverride?: string) => {
    try {
      const data = await api.getPortal(yearOverride);
      setPortal(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortal(selectedYear);
  }, [loadPortal, selectedYear]);

  useEffect(() => {
    applyDocumentFavicon(portal?.settings?.faviconUrl);
  }, [portal?.settings?.faviconUrl]);

  const handleChangeAcademicYear = (year: string) => {
    setSelectedYear(year);
  };

  const handleSelectClass = (cls: PublicClassSummary) => {
    if (session && (session.role === 'admin' || session.classId === cls.id)) {
      setViewMode({ view: 'class', classId: cls.id, fromAdmin: session.role === 'admin' });
      return;
    }
    setAuthModal({ type: 'class', classSummary: cls });
  };

  const handleSelectAdmin = () => {
    if (session?.role === 'admin') {
      setViewMode({ view: 'admin' });
      return;
    }
    if (!portal) return;
    setAuthModal({ type: 'admin', needsSetup: portal.adminNeedsSetup });
  };

  const handleAuthSuccess = (newSession: AuthSession) => {
    setSession(newSession);
    setAuthModal(null);
    loadPortal(selectedYear);
    if (newSession.role === 'admin') {
      setViewMode({ view: 'admin' });
    } else if (newSession.classId) {
      setViewMode({ view: 'class', classId: newSession.classId });
    }
  };

  const handleLogout = () => {
    setSession(null);
    setViewMode({ view: 'portal' });
    loadPortal(selectedYear);
  };

  const handleBackToPortal = () => {
    setViewMode({ view: 'portal' });
    loadPortal(selectedYear);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm font-medium text-slate-600">
          Memuat Portal E-Rapor Nurul Muhibbin...
        </p>
      </div>
    );
  }

  if (error || !portal) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center">
          <p className="text-sm font-semibold text-red-700">{error || 'Gagal memuat data.'}</p>
          <button
            type="button"
            onClick={() => loadPortal(selectedYear)}
            className="mt-4 rounded-lg bg-emerald-900 px-4 py-2 text-xs font-semibold text-white"
          >
            Coba Lagi
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {viewMode.view === 'portal' && (
        <PortalMicrosite
          portal={portal}
          onChangeAcademicYear={handleChangeAcademicYear}
          onSelectClass={handleSelectClass}
          onSelectAdmin={handleSelectAdmin}
        />
      )}

      {viewMode.view === 'admin' && session?.role === 'admin' && (
        <AdminDashboard
          session={session}
          onOpenClass={(classId) => setViewMode({ view: 'class', classId, fromAdmin: true })}
          onBackToPortal={handleBackToPortal}
          onLogout={handleLogout}
          onSettingsUpdated={(nextSettings) => {
            applyDocumentFavicon(nextSettings.faviconUrl);
            setPortal((prev) => (prev ? { ...prev, settings: nextSettings } : prev));
          }}
        />
      )}

      {viewMode.view === 'class' && session && (
        <ClassWorkspace
          classId={viewMode.classId}
          session={session}
          onBackToPortal={handleBackToPortal}
          onBackToAdmin={viewMode.fromAdmin ? () => setViewMode({ view: 'admin' }) : undefined}
          onLogout={handleLogout}
        />
      )}

      <AuthModal
        mode={authModal}
        onClose={() => setAuthModal(null)}
        onSuccess={handleAuthSuccess}
      />

      <FloatingFalakWidget />
    </>
  );
}
