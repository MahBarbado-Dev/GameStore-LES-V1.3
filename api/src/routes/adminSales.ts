import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../errors';
import { prisma } from '../prisma';

export const adminSalesRouter = Router();

const MONTH_LABELS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const querySchema = z.object({
  start: z.string({ required_error: 'Informe o mês inicial.' }),
  end: z.string({ required_error: 'Informe o mês final.' }),
  categories: z.string().optional(),
});

function parseMonth(value: string, label: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    throw new ApiError(400, `${label} inválido. Use o formato AAAA-MM.`);
  }
  const [year, month] = value.split('-').map(Number);
  return { year, monthIndex: month - 1 };
}

function monthKey(year: number, monthIndex: number) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

function buildBuckets(
  startYear: number,
  startMonthIndex: number,
  endYear: number,
  endMonthIndex: number,
) {
  const buckets: { key: string; label: string; longLabel: string }[] = [];
  const cursor = new Date(Date.UTC(startYear, startMonthIndex, 1));
  const last = new Date(Date.UTC(endYear, endMonthIndex, 1));

  while (cursor <= last) {
    const label = `${MONTH_LABELS[cursor.getUTCMonth()]}/${cursor.getUTCFullYear()}`;
    buckets.push({
      key: monthKey(cursor.getUTCFullYear(), cursor.getUTCMonth()),
      label,
      longLabel: label,
    });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return buckets;
}

adminSalesRouter.get('/', async (req, res) => {
  const startedAt = performance.now();
  const query = querySchema.parse(req.query);
  const start = parseMonth(query.start, 'Mês inicial');
  const end = parseMonth(query.end, 'Mês final');
  const startKey = monthKey(start.year, start.monthIndex);
  const endKey = monthKey(end.year, end.monthIndex);

  if (endKey < startKey) {
    throw new ApiError(400, 'O mês final não pode ser anterior ao mês inicial (RF0056).');
  }

  const startDate = new Date(Date.UTC(start.year, start.monthIndex, 1));
  const endExclusive = new Date(Date.UTC(end.year, end.monthIndex + 1, 1));

  const platforms = await prisma.platform.findMany({ orderBy: { name: 'asc' } });
  const requestedIds = (query.categories ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  const selectedPlatforms = requestedIds.length
    ? platforms.filter((platform) => requestedIds.includes(platform.id))
    : platforms;

  if (selectedPlatforms.length === 0) {
    throw new ApiError(400, 'Selecione ao menos uma categoria válida para a comparação (RF0057).');
  }

  const orders = await prisma.order.findMany({
    where: { status: 'ENTREGUE', createdAt: { gte: startDate, lt: endExclusive } },
    select: {
      id: true,
      createdAt: true,
      items: {
        select: {
          totalCents: true,
          product: { select: { platformId: true } },
        },
      },
    },
  });

  const buckets = buildBuckets(start.year, start.monthIndex, end.year, end.monthIndex);
  const bucketIndexByKey = new Map(buckets.map((bucket, index) => [bucket.key, index]));

  const totalsByPlatform = new Map<string, number[]>(
    selectedPlatforms.map((platform) => [platform.id, Array<number>(buckets.length).fill(0)]),
  );

  let totalCents = 0;
  const ordersWithSales = new Set<string>();

  for (const order of orders) {
    const index = bucketIndexByKey.get(
      monthKey(order.createdAt.getUTCFullYear(), order.createdAt.getUTCMonth()),
    );
    if (index === undefined) continue;

    for (const item of order.items) {
      const totals = totalsByPlatform.get(item.product.platformId);
      if (!totals) continue;
      totals[index] += item.totalCents;
      totalCents += item.totalCents;
      ordersWithSales.add(order.id);
    }
  }

  res.json({
    start: startKey,
    end: endKey,
    buckets,
    availableCategories: platforms.map((platform) => ({
      id: platform.id,
      name: platform.name,
      slug: platform.slug,
    })),
    series: selectedPlatforms.map((platform) => ({
      categoryId: platform.id,
      name: platform.name,
      slug: platform.slug,
      totalsCents: totalsByPlatform.get(platform.id)!,
    })),
    totalCents,
    orderCount: ordersWithSales.size,
    durationMs: Math.round(performance.now() - startedAt),
  });
});
