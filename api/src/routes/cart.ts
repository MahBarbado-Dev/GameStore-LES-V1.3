import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../audit';
import { prisma } from '../prisma';
import { ApiError } from '../errors';
import {
  cartExpiryFrom,
  loadCart,
  prepareCart,
  reservedQuantitiesByProduct,
} from '../services/cart';

export const cartRouter = Router();

const quantitySchema = z.number().int('Quantidade inválida.').min(1, 'Quantidade mínima é 1.').max(99);

const addSchema = z.object({
  productId: z.string().min(1),
  quantity: quantitySchema.default(1),
});

const updateSchema = z.object({
  quantity: quantitySchema,
});

async function availabilityFor(productId: string, stock: number, cartId: string) {
  const reservedByOthers =
    (await reservedQuantitiesByProduct([productId], { excludeCartId: cartId })).get(productId) ?? 0;
  return Math.max(0, stock - reservedByOthers);
}

cartRouter.get('/', async (req, res) => {
  res.json({ cart: await loadCart(req.user!.id) });
});

cartRouter.post('/items', async (req, res) => {
  const userId = req.user!.id;
  const { productId, quantity } = addSchema.parse(req.body);

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || !product.active) throw new ApiError(400, 'Jogo indisponível.');

  const prepared = await prepareCart(userId);
  const cart =
    prepared.cart ?? (await prisma.cart.create({ data: { userId }, include: { items: true } }));

  const existing = cart.items.find((item) => item.productId === productId) ?? null;
  const newQuantity = (existing?.quantity ?? 0) + quantity;
  const capacity = await availabilityFor(productId, product.stock, cart.id);

  if (newQuantity > capacity) {
    throw new ApiError(
      409,
      capacity <= 0
        ? `"${product.title}" está reservado para outro cliente no momento. Tente novamente em alguns minutos.`
        : `Quantidade acima do estoque disponível de "${product.title}" (${capacity} unidade(s)).`,
    );
  }

  const expiresAt = cart.expiresAt ?? cartExpiryFrom(new Date());

  const item = await prisma.$transaction(async (tx) => {
    const saved = await tx.cartItem.upsert({
      where: { cartId_productId: { cartId: cart.id, productId } },
      create: { cartId: cart.id, productId, quantity },
      update: { quantity: newQuantity },
    });
    await tx.cart.update({ where: { id: cart.id }, data: { expiresAt } });
    return saved;
  });

  await audit(prisma, {
    userId,
    action: existing ? 'CART_ITEM_UPDATED' : 'CART_ITEM_ADDED',
    entity: 'CartItem',
    entityId: item.id,
    before: existing ? { quantity: existing.quantity } : undefined,
    after: { productId, quantity: item.quantity, reservationExpiresAt: expiresAt },
  });

  res.status(201).json({ cart: await loadCart(userId) });
});

cartRouter.patch('/items/:productId', async (req, res) => {
  const userId = req.user!.id;
  const { quantity } = updateSchema.parse(req.body);
  const productId = req.params.productId;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw new ApiError(404, 'Jogo não encontrado.');

  const prepared = await prepareCart(userId);
  const cart = prepared.cart;
  const item = cart?.items.find((entry) => entry.productId === productId) ?? null;
  if (!cart || !item) throw new ApiError(404, 'Item não encontrado no carrinho.');

  const capacity = await availabilityFor(productId, product.stock, cart.id);
  if (quantity > capacity) {
    throw new ApiError(
      409,
      `Quantidade acima do estoque disponível de "${product.title}" (${capacity} unidade(s)).`,
    );
  }

  const updated = await prisma.cartItem.update({ where: { id: item.id }, data: { quantity } });
  await audit(prisma, {
    userId,
    action: 'CART_ITEM_UPDATED',
    entity: 'CartItem',
    entityId: item.id,
    before: { quantity: item.quantity },
    after: { quantity: updated.quantity },
  });

  res.json({ cart: await loadCart(userId) });
});

cartRouter.delete('/items/:productId', async (req, res) => {
  const userId = req.user!.id;
  const productId = req.params.productId;

  const prepared = await prepareCart(userId);
  const cart = prepared.cart;
  const item = cart?.items.find((entry) => entry.productId === productId) ?? null;
  if (!cart || !item) throw new ApiError(404, 'Item não encontrado no carrinho.');

  const lastItem = cart.items.length === 1;

  await prisma.$transaction(async (tx) => {
    await tx.cartItem.delete({ where: { id: item.id } });
    if (lastItem) {
      await tx.cart.update({ where: { id: cart.id }, data: { expiresAt: null } });
    }
  });

  await audit(prisma, {
    userId,
    action: 'CART_ITEM_REMOVED',
    entity: 'CartItem',
    entityId: item.id,
    before: { productId, quantity: item.quantity },
  });

  res.json({ cart: await loadCart(userId) });
});
