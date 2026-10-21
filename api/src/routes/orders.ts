import { Router } from 'express';
import { prisma } from '../prisma';
import { ApiError } from '../errors';
import { serializeOrder, type FullOrder } from '../services/orders';

export const ordersRouter = Router();

const orderInclude = {
  items: true,
  cardPayments: true,
  couponUsages: { include: { coupon: true } },
  generatedExchange: true,
} as const;

ordersRouter.get('/', async (req, res) => {
  const orders = await prisma.order.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
    include: { items: { select: { id: true, title: true, quantity: true } } },
  });

  res.json({
    orders: orders.map((order) => ({
      id: order.id,
      number: order.number,
      status: order.status,
      createdAt: order.createdAt,
      totalCents: order.totalCents,
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      titles: order.items.map((item) => item.title),
    })),
  });
});

ordersRouter.get('/:id', async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: orderInclude,
  });
  if (!order || order.userId !== req.user!.id) {
    throw new ApiError(404, 'Pedido não encontrado.');
  }
  res.json({ order: serializeOrder(order as FullOrder) });
});
