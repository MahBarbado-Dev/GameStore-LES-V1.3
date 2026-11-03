import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './AuthContext';
import { CartProvider } from './CartContext';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AdminRoute } from './components/AdminRoute';
import { Login } from './pages/Login';
import { Catalog } from './pages/Catalog';
import { CartPage } from './pages/CartPage';
import { Checkout } from './pages/Checkout';
import { OrdersPage } from './pages/OrdersPage';
import { OrderDetailPage } from './pages/OrderDetailPage';
import { ProfilePage } from './pages/ProfilePage';
import { AdminClientsPage } from './pages/admin/AdminClientsPage';
import { AdminClientCreatePage } from './pages/admin/AdminClientCreatePage';
import { AdminClientDetailPage } from './pages/admin/AdminClientDetailPage';
import { AdminOrdersPage } from './pages/admin/AdminOrdersPage';
import { AdminOrderDetailPage } from './pages/admin/AdminOrderDetailPage';
import { SalesHistoryPage } from './pages/admin/SalesHistoryPage';
import { RecommendationsPage } from './pages/RecommendationsPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<Layout />}>
                <Route index element={<Catalog />} />
                <Route path="cart" element={<CartPage />} />
                <Route path="checkout" element={<Checkout />} />
                <Route path="orders" element={<OrdersPage />} />
                <Route path="orders/:id" element={<OrderDetailPage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="recommendations" element={<RecommendationsPage />} />
                <Route element={<AdminRoute />}>
                  <Route path="admin/clientes" element={<AdminClientsPage />} />
                  <Route path="admin/clientes/novo" element={<AdminClientCreatePage />} />
                  <Route path="admin/clientes/:id" element={<AdminClientDetailPage />} />
                  <Route path="admin/pedidos" element={<AdminOrdersPage />} />
                  <Route path="admin/pedidos/:id" element={<AdminOrderDetailPage />} />
                  <Route path="admin/vendas" element={<SalesHistoryPage />} />
                </Route>
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
