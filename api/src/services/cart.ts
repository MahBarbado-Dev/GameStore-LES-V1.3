import { audit } from '../audit';
import { prisma } from '../prisma';
import { resolveCoverImage } from './covers';

export const CART_TTL_MINUTES = 20;
export const CART_EXPIRED_MESSAGE =
  'O prazo de 20 minutos do carrinho expirou e os itens reservados foram liberados. Adicione os jogos novamente.';

export function cartExpiryFrom(now: Date) {
  return new Date(now.getTime() + CART_TTL_MINUTES * 60_000);
}

export async function prepareCart(userId: string) {
  const cart = await prisma.cart.findUnique({
    where: { userId },
    include: { items: { include: { product: { include: { platform: true } } } } },
  });
  if (!cart) return { cart: null, expired: false };

  const now = new Date();

  if (cart.items.length === 0) {
    if (cart.expiresAt) {
      await prisma.cart.update({ where: { id: cart.id }, data: { expiresAt: null } });
      return { cart: { ...cart, expiresAt: null }, expired: false };
    }
    return { cart, expired: false };
  }

  if (!cart.expiresAt) {
    const expiresAt = cartExpiryFrom(now);
    await prisma.cart.update({ where: { id: cart.id }, data: { expiresAt } });
    return { cart: { ...cart, expiresAt }, expired: false };
  }

  if (cart.expiresAt.getTime() <= now.getTime()) {
    await prisma.$transaction([
      prisma.cartItem.deleteMany({ where: { cartId: cart.id } }),
      prisma.cart.update({ where: { id: cart.id }, data: { expiresAt: null } }),
    ]);
    await audit(prisma, {
      userId,
      action: 'CART_RESERVATION_EXPIRED',
      entity: 'Cart',
      entityId: cart.id,
      before: {
        expiresAt: cart.expiresAt,
        items: cart.items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
      },
      after: { expiresAt: null, items: [] },
    });
    return { cart: { ...cart, items: [], expiresAt: null }, expired: true };
  }

  return { cart, expired: false };
}

export async function reservedQuantitiesByProduct(
  productIds?: string[],
  options: { excludeCartId?: string; now?: Date } = {},
) {
  if (productIds && productIds.length === 0) return new Map<string, number>();
  const now = options.now ?? new Date();

  const rows = await prisma.cartItem.findMany({
    where: {
      ...(productIds ? { productId: { in: productIds } } : {}),
      ...(options.excludeCartId ? { cartId: { not: options.excludeCartId } } : {}),
      cart: { expiresAt: { gt: now } },
    },
    select: { productId: true, quantity: true },
  });

  const reserved = new Map<string, number>();
  for (const row of rows) {
    reserved.set(row.productId, (reserved.get(row.productId) ?? 0) + row.quantity);
  }
  return reserved;
}

export async function loadCart(userId: string) {
  const prepared = await prepareCart(userId);
  const cart = prepared.cart;
  const cartItems = cart?.items ?? [];

  const reservedByOthers = await reservedQuantitiesByProduct(
    cartItems.map((item) => item.productId),
    { excludeCartId: cart?.id },
  );

  const items = cartItems.map((item) => {
    const reserved = reservedByOthers.get(item.productId) ?? 0;
    const stock = Math.max(0, item.product.stock - reserved);
    return {
      id: item.id,
      productId: item.productId,
      title: item.product.title,
      platformName: item.product.platform.name,
      platformSlug: item.product.platform.slug,
      priceCents: item.product.priceCents,
      coverColor: item.product.coverColor,
      coverImage: resolveCoverImage(item.product.coverImage),
      quantity: item.quantity,
      stock,
      available: item.product.active && stock > 0,
      exceedsStock: item.quantity > stock,
      lineTotalCents: item.product.priceCents * item.quantity,
    };
  });

  return {
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotalCents: items.reduce((sum, item) => sum + item.lineTotalCents, 0),
    hasIssues: items.some((item) => !item.available || item.exceedsStock),
    expiresAt: cart?.expiresAt ?? null,
    expired: prepared.expired,
  };
}
