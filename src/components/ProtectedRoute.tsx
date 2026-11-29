import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import Logo from './Logo';

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="h-app grid place-items-center bg-[#15151b]">
        <div className="flex flex-col items-center gap-3">
          <Logo size={56} glow />
          <p className="text-sm text-white/45">Opening NEXORA…</p>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}
