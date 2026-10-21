import { prisma } from '../prisma';

export async function loadCart(userId: string) {
  const cart = await prisma.cart.findUnique({
    where: { userId },
    include: {
      items: {
        include: { product: { include: { platform: true } } },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  const items = (cart?.items ?? []).map((item) => ({
    id: item.id,
    productId: item.productId,
    title: item.product.title,
    platformName: item.product.platform.name,
    platformSlug: item.product.platform.slug,
    priceCents: item.product.priceCents,
    coverColor: item.product.coverColor,
    quantity: item.quantity,
    stock: item.product.stock,
    available: item.product.active && item.product.stock > 0,
    exceedsStock: item.quantity > item.product.stock,
    lineTotalCents: item.product.priceCents * item.quantity,
  }));

  return {
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotalCents: items.reduce((sum, item) => sum + item.lineTotalCents, 0),
    hasIssues: items.some((item) => !item.available || item.exceedsStock),
  };
}
