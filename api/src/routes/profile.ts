import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { audit } from '../audit';
import { prisma } from '../prisma';
import { ApiError } from '../errors';
import { validateNewCard } from '../services/orders';
import { addressBaseSchema, cardBaseSchema, ownPasswordChangeSchema } from '../validation';

export const profileRouter = Router();

const ADDRESS_TYPE_REQUIRED: Record<string, string> = {
  RESIDENCIAL: 'residencial',
  COBRANCA: 'de cobrança',
  ENTREGA: 'de entrega',
};

const addressSchema = addressBaseSchema.extend({
  label: z.string().trim().min(2, 'Informe um nome curto para o endereço.').max(40),
});

const cardSchema = cardBaseSchema.extend({
  label: z.string().trim().max(40).optional().or(z.literal('')),
});

profileRouter.get('/', async (req, res) => {
  const userId = req.user!.id;

  const [user, addresses, cards, coupons, brands] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    prisma.address.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    prisma.card.findMany({
      where: { userId },
      include: { brand: true },
      orderBy: [{ preferred: 'desc' }, { createdAt: 'asc' }],
    }),
    prisma.coupon.findMany({
      where: {
        status: 'DISPONIVEL',
        OR: [{ ownerId: userId }, { type: 'PROMOCIONAL', ownerId: null }],
      },
      orderBy: { valueCents: 'desc' },
    }),
    prisma.brand.findMany({ orderBy: { name: 'asc' } }),
  ]);

  res.json({
    client: {
      code: user.code,
      name: user.name,
      email: user.email,
      cpf: user.cpf,
      gender: user.gender,
      birthDate: user.birthDate,
      phoneType: user.phoneType,
      phoneArea: user.phoneArea,
      phoneNumber: user.phoneNumber,
      ranking: user.ranking,
      createdAt: user.createdAt,
    },
    addresses,
    cards: cards.map((card) => ({
      id: card.id,
      label: card.label,
      brandId: card.brandId,
      brandName: card.brand.name,
      last4: card.last4,
      printedName: card.printedName,
      preferred: card.preferred,
    })),
    coupons: coupons.map((coupon) => ({
      id: coupon.id,
      code: coupon.code,
      type: coupon.type,
      valueCents: coupon.valueCents,
      expiresAt: coupon.expiresAt,
    })),
    brands: brands.map((brand) => ({ id: brand.id, name: brand.name })),
  });
});

profileRouter.post('/addresses', async (req, res) => {
  const userId = req.user!.id;
  const data = addressSchema.parse(req.body);
  const created = await prisma.address.create({
    data: { ...data, notes: data.notes || null, type: 'ENTREGA', userId },
  });
  await audit(prisma, {
    userId,
    action: 'ADDRESS_CREATED',
    entity: 'Address',
    entityId: created.id,
    after: created,
  });
  res.status(201).json({ address: created });
});

profileRouter.post('/cards', async (req, res) => {
  const userId = req.user!.id;
  const data = cardSchema.parse(req.body);
  const { brand, last4 } = await validateNewCard(prisma, {
    brandId: data.brandId,
    number: data.number,
    printedName: data.printedName,
    securityCode: data.securityCode,
  });

  // O número completo e o CVV são validados e descartados; guardamos só a
  // bandeira, o nome impresso e os 4 últimos dígitos.
  const cardCount = await prisma.card.count({ where: { userId } });
  const created = await prisma.card.create({
    data: {
      userId,
      label: data.label?.trim() || `${brand.name} final ${last4}`,
      brandId: brand.id,
      last4,
      printedName: data.printedName.trim().toUpperCase(),
      preferred: cardCount === 0,
    },
  });
  await audit(prisma, {
    userId,
    action: 'CARD_CREATED',
    entity: 'Card',
    entityId: created.id,
    after: { brand: brand.name, last4, label: created.label },
  });
  res.status(201).json({
    card: {
      id: created.id,
      label: created.label,
      brandId: created.brandId,
      brandName: brand.name,
      last4: created.last4,
      printedName: created.printedName,
      preferred: created.preferred,
    },
  });
});

profileRouter.get('/brands', async (_req, res) => {
  const brands = await prisma.brand.findMany({ orderBy: { name: 'asc' } });
  res.json({ brands: brands.map((brand) => ({ id: brand.id, name: brand.name })) });
});

profileRouter.post('/password', async (req, res) => {
  const userId = req.user!.id;
  const data = ownPasswordChangeSchema.parse(req.body);

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await bcrypt.compare(data.currentPassword, user.passwordHash))) {
    throw new ApiError(400, 'Senha atual incorreta.');
  }

  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: await bcrypt.hash(data.password, 10) },
  });

  await audit(prisma, {
    userId,
    action: 'PASSWORD_CHANGED',
    entity: 'User',
    entityId: userId,
    after: { passwordChanged: true, changedAt: new Date() },
  });

  res.status(204).end();
});

profileRouter.delete('/addresses/:id', async (req, res) => {
  const userId = req.user!.id;
  const address = await prisma.address.findUnique({ where: { id: req.params.id } });
  if (!address || address.userId !== userId) throw new ApiError(404, 'Endereço não encontrado.');

  const sameType = await prisma.address.count({ where: { userId, type: address.type } });
  if (sameType <= 1) {
    throw new ApiError(
      409,
      `Mantenha pelo menos um endereço ${ADDRESS_TYPE_REQUIRED[address.type] ?? 'de cada tipo'}.`,
    );
  }

  await prisma.address.delete({ where: { id: address.id } });
  await audit(prisma, {
    userId,
    action: 'ADDRESS_DELETED',
    entity: 'Address',
    entityId: address.id,
    before: address,
  });
  res.status(204).end();
});

profileRouter.delete('/cards/:id', async (req, res) => {
  const userId = req.user!.id;
  const card = await prisma.card.findUnique({ where: { id: req.params.id } });
  if (!card || card.userId !== userId) throw new ApiError(404, 'Cartão não encontrado.');
  await prisma.card.delete({ where: { id: card.id } });
  await audit(prisma, {
    userId,
    action: 'CARD_DELETED',
    entity: 'Card',
    entityId: card.id,
    before: { last4: card.last4, label: card.label },
  });
  res.status(204).end();
});
