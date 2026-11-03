import express from 'express';
import cookieParser from 'cookie-parser';
import { requireAdmin, requireAuth, requireClient } from './auth';
import { errorHandler } from './errors';
import { authRouter } from './routes/auth';
import { catalogRouter } from './routes/catalog';
import { profileRouter } from './routes/profile';
import { cartRouter } from './routes/cart';
import { checkoutRouter } from './routes/checkout';
import { ordersRouter } from './routes/orders';
import { adminClientsRouter } from './routes/adminClients';
import { adminOrdersRouter } from './routes/adminOrders';
import { adminSalesRouter } from './routes/adminSales';
import { aiRouter } from './routes/ai';

export const app = express();

app.use(express.json());
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/catalog', catalogRouter);
app.use('/api/profile', requireAuth, profileRouter);
app.use('/api/cart', requireAuth, cartRouter);
app.use('/api/checkout', requireAuth, checkoutRouter);
app.use('/api/orders', requireAuth, ordersRouter);
app.use('/api/ai', requireAuth, requireClient, aiRouter);
app.use('/api/admin/clients', requireAuth, requireAdmin, adminClientsRouter);
app.use('/api/admin/orders', requireAuth, requireAdmin, adminOrdersRouter);
app.use('/api/admin/sales-history', requireAuth, requireAdmin, adminSalesRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Rota não encontrada.' });
});

app.use(errorHandler);
