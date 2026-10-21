import { Link, Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../AuthContext';

export function AdminRoute() {
  const { user } = useAuth();

  if (!user) return <Navigate to="/login" replace />;

  if (user.role !== 'ADMIN') {
    return (
      <section>
        <div className="empty-state">
          <h2>Acesso restrito</h2>
          <p className="muted">Esta área é exclusiva para administradores da GameStore.</p>
          <Link to="/" className="btn btn--primary">
            Voltar ao catálogo
          </Link>
        </div>
      </section>
    );
  }

  return <Outlet />;
}
