import { Component, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { SiteProvider } from './contexts/SiteContext';
import { ToastProvider } from './contexts/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';
import AppShell from './components/AppShell';
import { WorkspaceProvider } from './contexts/WorkspaceContext';
import LoginPage from './pages/LoginPage';
import OfficialPage from './pages/OfficialPage';
import ChatPage from './pages/ChatPage';
import LandingPage from './pages/LandingPage';
import SearchPage from './pages/SearchPage';
import IntegrationsPage from './pages/IntegrationsPage';
import LibraryPage from './pages/LibraryPage';
import FoldersPage from './pages/FoldersPage';
import SettingsPage from './pages/SettingsPage';
import PlansPage from './pages/PlansPage';
import ProfilePage from './pages/ProfilePage';
import DashboardPage from './pages/DashboardPage';
import AdminPage from './pages/AdminPage';
import HelpPage from './pages/HelpPage';
import SharePage from './pages/SharePage';

class Boundary extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: '' };
  static getDerivedStateFromError(error: Error) { return { error: error.message }; }
  render() {
    if (this.state.error) {
      return (
        <div className="grid h-screen place-items-center bg-[#07090e] px-6 text-center text-white">
          <div>
            <h1 className="font-display text-2xl">NEXORA hit a problem</h1>
            <p className="mt-2 text-sm text-white/50">{this.state.error}</p>
            <button className="mt-4 rounded-xl bg-white px-3 py-2 text-sm text-black" onClick={() => window.location.assign('/')}>Reload</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <Boundary>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <SiteProvider>
            <WorkspaceProvider>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/official" element={<OfficialPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/share/:token" element={<SharePage />} />
              {/* The AI workspace is open to guests (free mode needs no account). */}
              <Route element={<AppShell />}>
                <Route path="/chat" element={<ChatPage />} />
                <Route path="/c/:id" element={<ChatPage />} />
                <Route path="/help" element={<HelpPage />} />
              </Route>
              {/* Owner console gates itself: non-owners get the 403 screen. */}
              <Route path="/admin" element={<AdminPage />} />
              <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
                <Route path="/search" element={<SearchPage />} />
                <Route path="/integrations" element={<IntegrationsPage />} />
                <Route path="/library" element={<LibraryPage />} />
                <Route path="/folders" element={<FoldersPage />} />
                <Route path="/folders/:id" element={<FoldersPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/plans" element={<PlansPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </WorkspaceProvider>
            </SiteProvider>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </Boundary>
  );
}
