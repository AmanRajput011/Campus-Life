import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext.tsx';
import { LoginPage } from './pages/auth/LoginPage.tsx';
import { RegisterPage } from './pages/auth/RegisterPage.tsx';
import {
  ForgotPasswordPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from './pages/auth/ForgotResetPages.tsx';
import { OnboardingPage } from './pages/OnboardingPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { SubjectsPage } from './pages/SubjectsPage.tsx';
import { SyllabusPage } from './pages/SyllabusPage.tsx';
import { MaterialsPage } from './pages/MaterialsPage.tsx';
import { ExamsPage } from './pages/ExamsPage.tsx';
import { QuestionsPage } from './pages/QuestionsPage.tsx';
import { PyqsPage } from './pages/PyqsPage.tsx';
import { SavedPage } from './pages/SavedPage.tsx';
import { NotificationsPage } from './pages/NotificationsPage.tsx';
import { AnnouncementDetailPage } from './pages/AnnouncementDetailPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { AdminConsolePage } from './pages/AdminConsolePage.tsx';
import { WelcomePage } from './pages/WelcomePage.tsx';
import { TeamPage } from './pages/TeamPage.tsx';
import { AppUpdateManager } from './components/pwa/AppUpdateManager.tsx';
import { hasShownLaunchIntro, markLaunchIntroShown } from './lib/onboarding-intro.ts';

const FullPageLoader: React.FC = () => (
  <div className="safe-pt safe-pb flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFF] px-4 text-[#1454E8]">
    <Loader2 className="h-9 w-9 animate-spin" />
    <p className="mt-3 font-heading text-sm font-semibold text-[#102A66]">
      Loading Campus Life...
    </p>
  </div>
);

const ProtectedRoute: React.FC<{ children: React.ReactNode; requireOnboarding?: boolean }> = ({
  children,
  requireOnboarding = true,
}) => {
  const { profile, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!profile) return <Navigate to="/login" replace />;
  if (requireOnboarding && !profile.onboardingCompleted) {
    return <Navigate to="/onboarding" replace />;
  }
  return <>{children}</>;
};

const AdminRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, loading, refreshRole } = useAuth();
  const [checking, setChecking] = React.useState(true);
  const [allowed, setAllowed] = React.useState(false);
  const [verifyError, setVerifyError] = React.useState<string | null>(null);
  const [unauthorized, setUnauthorized] = React.useState(false);

  const verify = React.useCallback(async () => {
    setChecking(true);
    setVerifyError(null);
    setUnauthorized(false);
    const result = await refreshRole();
    if (result.unauthorized) {
      setUnauthorized(true);
      setAllowed(false);
    } else if (result.error) {
      setVerifyError(result.error);
      setAllowed(false);
    } else {
      setAllowed(result.isAdmin);
    }
    setChecking(false);
  }, [refreshRole]);

  React.useEffect(() => {
    if (loading) return;
    if (!profile) {
      setChecking(false);
      return;
    }
    void verify();
  }, [loading, profile?.id, verify]);

  if (loading || (profile && checking)) {
    return (
      <div className="safe-pt safe-pb flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFF] px-4 text-[#1454E8]">
        <Loader2 className="h-9 w-9 animate-spin" />
        <p className="mt-3 font-heading text-sm font-semibold text-[#102A66]">
          Verifying administrator permissions...
        </p>
      </div>
    );
  }
  if (!profile || unauthorized) return <Navigate to="/login" replace />;
  if (verifyError) {
    return (
      <div className="safe-pt safe-pb flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFF] px-4 text-center">
        <div className="max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="font-heading text-base font-bold text-[#102A66]">
            Unable to verify permissions
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{verifyError}</p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void verify()}
              className="rounded-full bg-[#1454E8] px-4 py-2 text-xs font-bold text-white hover:bg-[#0E3EB5] cursor-pointer"
            >
              Retry
            </button>
            <a
              href="/dashboard"
              className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-[#102A66] hover:bg-slate-50"
            >
              Dashboard
            </a>
          </div>
        </div>
      </div>
    );
  }
  if (!allowed) {
    return <Navigate to="/dashboard" replace state={{ accessDenied: true }} />;
  }
  return <>{children}</>;
};

const PublicOnlyRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (profile) {
    return <Navigate to={profile.onboardingCompleted ? '/dashboard' : '/onboarding'} replace />;
  }
  return <>{children}</>;
};

const BYPASS_LAUNCH_INTRO_PATHS = new Set([
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/team',
]);

const RootAuthRedirect: React.FC = () => {
  const { profile, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (profile) {
    return <Navigate to={profile.onboardingCompleted ? '/dashboard' : '/onboarding'} replace />;
  }
  return <Navigate to="/login" replace />;
};

const LaunchIntroGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const [introDone, setIntroDone] = React.useState<boolean>(() => hasShownLaunchIntro());

  const handleComplete = React.useCallback(() => {
    markLaunchIntroShown();
    setIntroDone(true);
  }, []);

  if (!introDone && !BYPASS_LAUNCH_INTRO_PATHS.has(location.pathname)) {
    return <WelcomePage onComplete={handleComplete} />;
  }

  return <>{children}</>;
};

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('Campus Life render error:', error);
  }

  private handleReload = () => {
    this.setState({ hasError: false });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="safe-pt safe-pb flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFF] px-5 text-center">
          <div className="max-w-sm rounded-2xl border border-[#DCE5F5] bg-white p-6 shadow-sm">
            <h1 className="font-heading text-lg font-bold text-[#102A66]">
              Campus Life couldn&apos;t load
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#546B94]">
              Something interrupted the screen while opening. Tap below to reload cleanly — your account and data are safe.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-4 rounded-full bg-[#1454E8] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#0E3EB5] cursor-pointer"
            >
              Reload Campus Life
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <LaunchIntroGate>
            <Routes>
              <Route path="/login" element={<PublicOnlyRoute><LoginPage /></PublicOnlyRoute>} />
              <Route path="/signup" element={<PublicOnlyRoute><RegisterPage /></PublicOnlyRoute>} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />

              <Route
                path="/onboarding"
                element={
                  <ProtectedRoute requireOnboarding={false}>
                    <OnboardingPage />
                  </ProtectedRoute>
                }
              />

              <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
              <Route path="/subjects" element={<ProtectedRoute><SubjectsPage /></ProtectedRoute>} />
              <Route path="/syllabus" element={<ProtectedRoute><SyllabusPage /></ProtectedRoute>} />
              <Route path="/materials" element={<ProtectedRoute><MaterialsPage /></ProtectedRoute>} />
              <Route path="/exams" element={<ProtectedRoute><ExamsPage /></ProtectedRoute>} />
              <Route path="/questions" element={<ProtectedRoute><QuestionsPage /></ProtectedRoute>} />
              <Route path="/pyqs" element={<ProtectedRoute><PyqsPage /></ProtectedRoute>} />
              <Route path="/saved" element={<ProtectedRoute><SavedPage /></ProtectedRoute>} />
              <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
              <Route path="/announcements/:id" element={<ProtectedRoute><AnnouncementDetailPage /></ProtectedRoute>} />
              <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />

              <Route path="/welcome" element={<WelcomePage />} />
              <Route path="/team" element={<TeamPage />} />

              <Route path="/admin" element={<AdminRoute><AdminConsolePage /></AdminRoute>} />
              <Route path="/admin/*" element={<AdminRoute><AdminConsolePage /></AdminRoute>} />

              <Route path="/" element={<RootAuthRedirect />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </LaunchIntroGate>
          <AppUpdateManager />
        </AuthProvider>
      </BrowserRouter>
    </AppErrorBoundary>
  );
}
