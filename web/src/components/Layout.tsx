import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import { useCart } from '../CartContext';
import type { Platform } from '../types';
import { BoxIcon, CartIcon, ChartIcon, GamepadIcon, SparklesIcon, UserIcon, UsersIcon } from './Icons';

export function Layout() {
  const { user, logout } = useAuth();
  const { cart } = useCart();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const activePlatform = searchParams.get('platform');

  useEffect(() => {
    api<{ platforms: Platform[] }>('/catalog/platforms')
      .then((data) => setPlatforms(data.platforms))
      .catch(() => setPlatforms([]));
  }, []);

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link to="/" className="sidebar__brand">
          <GamepadIcon size={26} />
          <span>
            GameStore<small>Shop</small>
          </span>
        </Link>

        <p className="sidebar__label">Menu</p>
        <nav className="sidebar__nav">
          <NavLink to="/" end className={({ isActive }) => (isActive && !activePlatform ? 'is-active' : '')}>
            <GamepadIcon size={18} /> Página inicial
          </NavLink>
          <NavLink to="/orders" className={({ isActive }) => (isActive ? 'is-active' : '')}>
            <CartIcon size={18} /> Meus pedidos
          </NavLink>
          {user?.role === 'CLIENT' && (
            <NavLink
              to="/recommendations"
              className={({ isActive }) => (isActive ? 'is-active' : '')}
              data-testid="nav-recommendations"
            >
              <SparklesIcon size={18} /> Assistente IA
            </NavLink>
          )}
          <NavLink to="/profile" className={({ isActive }) => (isActive ? 'is-active' : '')}>
            <UserIcon size={18} /> Perfil
          </NavLink>
        </nav>

        {user?.role === 'ADMIN' && (
          <>
            <p className="sidebar__label">Administração</p>
            <nav className="sidebar__nav">
              <NavLink
                to="/admin/clientes"
                className={({ isActive }) => (isActive ? 'is-active' : '')}
                data-testid="admin-nav-clients"
              >
                <UsersIcon size={18} /> Clientes
              </NavLink>
              <NavLink
                to="/admin/pedidos"
                className={({ isActive }) => (isActive ? 'is-active' : '')}
                data-testid="admin-nav-orders"
              >
                <BoxIcon size={18} /> Pedidos
              </NavLink>
              <NavLink
                to="/admin/vendas"
                className={({ isActive }) => (isActive ? 'is-active' : '')}
                data-testid="admin-nav-sales"
              >
                <ChartIcon size={18} /> Análise de vendas
              </NavLink>
            </nav>
          </>
        )}

        <p className="sidebar__label">Plataformas</p>
        <nav className="sidebar__nav sidebar__nav--platforms">
          <Link to="/" className={!activePlatform ? 'is-active' : ''}>
            <span className="platform-dot platform-dot--all" /> Todas as plataformas
          </Link>
          {platforms.map((platform) => (
            <Link
              key={platform.id}
              to={`/?platform=${platform.slug}`}
              className={activePlatform === platform.slug ? 'is-active' : ''}
            >
              <span className="platform-dot" /> {platform.name}
              <span className="sidebar__count">{platform.productCount}</span>
            </Link>
          ))}
        </nav>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <Link to="/" className="topbar__brand">
            <GamepadIcon size={22} /> GameStore <span>Shop</span>
          </Link>
          <div className="topbar__actions">
            <Link to="/cart" className="icon-button" aria-label="Abrir carrinho" data-testid="cart-link">
              <CartIcon size={22} />
              {cart && cart.itemCount > 0 && (
                <span className="cart-badge" data-testid="cart-badge">
                  {cart.itemCount}
                </span>
              )}
            </Link>
            <div className="user-chip">
              <UserIcon size={18} />
              <span>{user?.name}</span>
            </div>
            <button type="button" className="btn btn--ghost btn--sm" onClick={handleLogout}>
              Sair
            </button>
          </div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
