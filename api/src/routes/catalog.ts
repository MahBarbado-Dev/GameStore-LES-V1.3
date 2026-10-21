import { Router } from 'express';
import { prisma } from '../prisma';

export const catalogRouter = Router();

catalogRouter.get('/platforms', async (_req, res) => {
  const platforms = await prisma.platform.findMany({
    orderBy: { createdAt: 'asc' },
    include: { _count: { select: { products: { where: { active: true } } } } },
  });
  res.json({
    platforms: platforms.map((platform) => ({
      id: platform.id,
      name: platform.name,
      slug: platform.slug,
      productCount: platform._count.products,
    })),
  });
});

catalogRouter.get('/products', async (req, res) => {
  const platform = typeof req.query.platform === 'string' ? req.query.platform : undefined;
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  const products = await prisma.product.findMany({
    where: {
      active: true,
      ...(platform ? { platform: { slug: platform } } : {}),
      ...(search ? { title: { contains: search } } : {}),
    },
    include: { platform: true },
    orderBy: { createdAt: 'asc' },
  });

  res.json({
    products: products.map((product) => ({
      id: product.id,
      code: product.code,
      title: product.title,
      description: product.description,
      priceCents: product.priceCents,
      stock: product.stock,
      coverColor: product.coverColor,
      platformName: product.platform.name,
      platformSlug: product.platform.slug,
    })),
  });
});
