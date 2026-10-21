import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../audit';
import { prisma } from '../prisma';
import { ApiError } from '../errors';
import { loadCart } from '../services/cart';

export const cartRouter = Router();

const quantitySchema = z.number().int('Quantidade inválida.').min(1, 'Quantidade mínima é 1.').max(99);

const addSchema = z.object({
  productId: z.string().min(1),
  quantity: quantitySchema.default(1),
});

const updateSchema = z.object({
  quantity: quantitySchema,
});

cartRouter.get('/', async (req, res) => {
  res.json({ cart: await loadCart(req.user!.id) });
});

cartRouter.post('/items', async (req, res) => {
  const userId = req.user!.id;
  const { productId, quantity } = addSchema.parse(req.body);

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || !product.active) throw new ApiError(400, 'Jogo indisponível.');
  if (product.stock <= 0) {
    throw new ApiError(409, `"${product.title}" está indisponível em estoque.`);
  }

  const cart = await prisma.cart.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });

  const existing = await prisma.cartItem.findUnique({
    where: { cartId_productId: { cartId: cart.id, productId } },
  });
  const newQuantity = (existing?.quantity ?? 0) + quantity;
  if (newQuantity > product.stock) {
    throw new ApiError(
      409,
      `Quantidade acima do estoque disponível de "${product.title}" (${product.stock} unidade(s)).`,
    );
  }

  const item = await prisma.cartItem.upsert({
    where: { cartId_productId: { cartId: cart.id, productId } },
    create: { cartId: cart.id, productId, quantity },
    update: { quantity: newQuantity },
  });

  await audit(prisma, {
    userId,
    action: existing ? 'CART_ITEM_UPDATED' : 'CART_ITEM_ADDED',
    entity: 'CartItem',
    entityId: item.id,
    before: existing ? { quantity: existing.quantity } : undefined,
    after: { productId, quantity: item.quantity },
  });

  res.status(201).json({ cart: await loadCart(userId) });
});

cartRouter.patch('/items/:productId', async (req, res) => {
  const userId = req.user!.id;
  const { quantity } = updateSchema.parse(req.body);
  const productId = req.params.productId;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw new ApiError(404, 'Jogo não encontrado.');
  if (quantity > product.stock) {
    throw new ApiError(
      409,
      `Quantidade acima do estoque disponível de "${product.title}" (${product.stock} unidade(s)).`,
    );
  }

  const cart = await prisma.cart.findUnique({ where: { userId } });
  const item = cart
    ? await prisma.cartItem.findUnique({
        where: { cartId_productId: { cartId: cart.id, productId } },
      })
    : null;
  if (!cart || !item) throw new ApiError(404, 'Item não encontrado no carrinho.');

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

  const cart = await prisma.cart.findUnique({ where: { userId } });
  const item = cart
    ? await prisma.cartItem.findUnique({
        where: { cartId_productId: { cartId: cart.id, productId } },
      })
    : null;
  if (!item) throw new ApiError(404, 'Item não encontrado no carrinho.');

  await prisma.cartItem.delete({ where: { id: item.id } });
  await audit(prisma, {
    userId,
    action: 'CART_ITEM_REMOVED',
    entity: 'CartItem',
    entityId: item.id,
    before: { productId, quantity: item.quantity },
  });

  res.json({ cart: await loadCart(userId) });
});
