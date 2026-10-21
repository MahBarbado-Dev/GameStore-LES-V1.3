import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { audit } from '../audit';
import { ApiError } from '../errors';
import { prisma } from '../prisma';
import { clientSnapshot, nextClientCode } from '../services/clients';
import { validateNewCard } from '../services/orders';
import {
  adminCardSchema,
  adminCardUpdateSchema,
  clientAddressSchema,
  clientCreateSchema,
  clientUpdateSchema,
  passwordResetSchema,
} from '../validation';

export const adminClientsRouter = Router();

type AddressType = 'RESIDENCIAL' | 'COBRANCA' | 'ENTREGA';

const ADDRESS_TYPE_REQUIRED: Record<AddressType, string> = {
  RESIDENCIAL: 'residencial',
  COBRANCA: 'de cobrança',
  ENTREGA: 'de entrega',
};

type AddressInput = {
  residenceType: string;
  streetType: string;
  street: string;
  number: string;
  neighborhood: string;
  zipCode: string;
  city: string;
  state: string;
  country: string;
  notes?: string | null;
};

const listQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  status: z.enum(['TODOS', 'ATIVOS', 'INATIVOS']).optional().default('TODOS'),
  sort: z.enum(['nome', 'recentes', 'ranking']).optional().default('nome'),
});

const inactivateSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(200, 'O motivo deve ter no máximo 200 caracteres.')
    .optional()
    .or(z.literal('')),
});

function addressFields(input: AddressInput) {
  return {
    residenceType: input.residenceType,
    streetType: input.streetType,
    street: input.street,
    number: input.number,
    neighborhood: input.neighborhood,
    zipCode: input.zipCode,
    city: input.city,
    state: input.state,
    country: input.country,
    notes: input.notes?.trim() ? input.notes.trim() : null,
  };
}

function parseJson(value: string | null) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

async function findClient(id: string) {
  const client = await prisma.user.findUnique({ where: { id } });
  if (!client || client.role !== 'CLIENT') {
    throw new ApiError(404, 'Cliente não encontrado.');
  }
  return client;
}

async function ensureUniqueFields(email: string, cpf: string, ignoreId?: string) {
  const clash = await prisma.user.findFirst({
    where: {
      OR: [{ email }, { cpf }],
      ...(ignoreId ? { NOT: { id: ignoreId } } : {}),
    },
    select: { email: true, cpf: true },
  });

  if (!clash) return;
  if (clash.email === email) {
    throw new ApiError(409, 'Já existe um usuário cadastrado com este e-mail.');
  }
  throw new ApiError(409, 'Já existe um cliente cadastrado com este CPF.');
}

adminClientsRouter.get('/options', async (_req, res) => {
  const brands = await prisma.brand.findMany({ orderBy: { name: 'asc' } });
  res.json({ brands: brands.map((brand) => ({ id: brand.id, name: brand.name })) });
});

adminClientsRouter.get('/', async (req, res) => {
  const query = listQuerySchema.parse(req.query);
  const digits = query.q.replace(/\D/g, '');
  const where: Prisma.UserWhereInput = { role: 'CLIENT' };

  if (query.status === 'ATIVOS') where.active = true;
  if (query.status === 'INATIVOS') where.active = false;

  if (query.q) {
    const or: Prisma.UserWhereInput[] = [
      { name: { contains: query.q } },
      { email: { contains: query.q } },
      { code: { contains: query.q } },
    ];
    if (digits.length > 0) {
      or.push({ cpf: { contains: digits } }, { phoneNumber: { contains: digits } });
      if (digits.length > 9) {
        or.push({
          phoneArea: digits.slice(0, 2),
          phoneNumber: { contains: digits.slice(-9) },
        });
      }
    }
    where.OR = or;
  }

  const orderBy: Prisma.UserOrderByWithRelationInput[] =
    query.sort === 'recentes'
      ? [{ createdAt: 'desc' }]
      : query.sort === 'ranking'
        ? [{ ranking: 'desc' }, { name: 'asc' }]
        : [{ name: 'asc' }];

  const clients = await prisma.user.findMany({
    where,
    orderBy,
    include: {
      addresses: { where: { type: 'ENTREGA' }, orderBy: { createdAt: 'asc' }, take: 1 },
      _count: { select: { orders: true } },
    },
  });

  res.json({
    total: clients.length,
    clients: clients.map((client) => ({
      id: client.id,
      code: client.code,
      name: client.name,
      email: client.email,
      cpf: client.cpf,
      phoneType: client.phoneType,
      phoneArea: client.phoneArea,
      phoneNumber: client.phoneNumber,
      ranking: client.ranking,
      active: client.active,
      inactivatedAt: client.inactivatedAt,
      inactivatedReason: client.inactivatedReason,
      createdAt: client.createdAt,
      city: client.addresses[0]?.city ?? null,
      state: client.addresses[0]?.state ?? null,
      orderCount: client._count.orders,
    })),
  });
});

adminClientsRouter.get('/:id', async (req, res) => {
  const client = await prisma.user.findUnique({
    where: { id: req.params.id },
    include: {
      addresses: { orderBy: { createdAt: 'asc' } },
      cards: {
        include: { brand: true },
        orderBy: [{ preferred: 'desc' }, { createdAt: 'asc' }],
      },
      coupons: { orderBy: { createdAt: 'asc' } },
      orders: {
        orderBy: { createdAt: 'desc' },
        include: { items: { select: { title: true, quantity: true } } },
      },
    },
  });

  if (!client || client.role !== 'CLIENT') {
    throw new ApiError(404, 'Cliente não encontrado.');
  }

  const logs = await prisma.auditLog.findMany({
    where: { entityId: client.id, entity: 'Client' },
    orderBy: { createdAt: 'desc' },
    take: 20,
    include: { user: { select: { name: true } } },
  });

  const orderCount = client.orders.length;
  const totalSpentCents = client.orders.reduce((sum, order) => sum + order.totalCents, 0);

  res.json({
    client: {
      id: client.id,
      code: client.code,
      name: client.name,
      email: client.email,
      cpf: client.cpf,
      gender: client.gender,
      birthDate: client.birthDate,
      phoneType: client.phoneType,
      phoneArea: client.phoneArea,
      phoneNumber: client.phoneNumber,
      ranking: client.ranking,
      active: client.active,
      inactivatedAt: client.inactivatedAt,
      inactivatedReason: client.inactivatedReason,
      createdAt: client.createdAt,
      addresses: client.addresses.map((address) => ({
        id: address.id,
        label: address.label,
        type: address.type,
        residenceType: address.residenceType,
        streetType: address.streetType,
        street: address.street,
        number: address.number,
        neighborhood: address.neighborhood,
        zipCode: address.zipCode,
        city: address.city,
        state: address.state,
        country: address.country,
        notes: address.notes,
        createdAt: address.createdAt,
      })),
      cards: client.cards.map((card) => ({
        id: card.id,
        label: card.label,
        brandId: card.brandId,
        brandName: card.brand.name,
        last4: card.last4,
        printedName: card.printedName,
        preferred: card.preferred,
        createdAt: card.createdAt,
      })),
      coupons: client.coupons.map((coupon) => ({
        id: coupon.id,
        code: coupon.code,
        type: coupon.type,
        valueCents: coupon.valueCents,
        status: coupon.status,
        expiresAt: coupon.expiresAt,
        createdAt: coupon.createdAt,
      })),
      orders: client.orders.map((order) => ({
        id: order.id,
        number: order.number,
        status: order.status,
        createdAt: order.createdAt,
        totalCents: order.totalCents,
        itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
        titles: order.items.map((item) => item.title),
      })),
      stats: {
        orderCount,
        totalSpentCents,
        availableCoupons: client.coupons.filter((coupon) => coupon.status === 'DISPONIVEL').length,
      },
      auditLogs: logs.map((log) => ({
        id: log.id,
        action: log.action,
        actorName: log.user?.name ?? 'Sistema',
        before: parseJson(log.before),
        after: parseJson(log.after),
        createdAt: log.createdAt,
      })),
    },
  });
});

adminClientsRouter.post('/', async (req, res) => {
  const data = clientCreateSchema.parse(req.body);
  await ensureUniqueFields(data.email, data.cpf);

  const passwordHash = await bcrypt.hash(data.password, 10);

  try {
    const user = await prisma.$transaction(async (tx) => {
      const code = await nextClientCode(tx);
      const created = await tx.user.create({
        data: {
          code,
          name: data.name,
          email: data.email,
          cpf: data.cpf,
          gender: data.gender,
          birthDate: data.birthDate,
          phoneType: data.phoneType,
          phoneArea: data.phoneArea,
          phoneNumber: data.phoneNumber,
          ranking: data.ranking,
          passwordHash,
          role: 'CLIENT',
        },
      });

      await tx.address.createMany({
        data: [
          {
            userId: created.id,
            type: 'RESIDENCIAL',
            label: data.residential.label ?? 'Residencial',
            ...addressFields(data.residential),
          },
          {
            userId: created.id,
            type: 'COBRANCA',
            label: data.billing.label ?? 'Cobrança',
            ...addressFields(data.billing),
          },
          {
            userId: created.id,
            type: 'ENTREGA',
            label: data.delivery.label ?? 'Entrega',
            ...addressFields(data.delivery),
          },
        ],
      });

      let cardInfo: { brand: string; last4: string; preferred: boolean } | null = null;
      if (data.card) {
        const { brand, last4 } = await validateNewCard(tx, data.card);
        const preferred = data.card.preferred ?? true;
        await tx.card.create({
          data: {
            userId: created.id,
            label: data.card.label?.trim() || `${brand.name} final ${last4}`,
            brandId: brand.id,
            last4,
            printedName: data.card.printedName.trim().toUpperCase(),
            preferred,
          },
        });
        cardInfo = { brand: brand.name, last4, preferred };
      }

      await audit(tx, {
        userId: req.user!.id,
        action: 'CLIENT_CREATED',
        entity: 'Client',
        entityId: created.id,
        after: { ...clientSnapshot(created), addressCount: 3, card: cardInfo },
      });

      return created;
    });

    res.status(201).json({ client: { id: user.id, code: user.code } });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(409, 'E-mail, CPF ou código de cliente já cadastrado.');
    }
    throw error;
  }
});

adminClientsRouter.put('/:id', async (req, res) => {
  const client = await findClient(req.params.id);
  const data = clientUpdateSchema.parse(req.body);
  await ensureUniqueFields(data.email, data.cpf, client.id);

  try {
    const updated = await prisma.user.update({
      where: { id: client.id },
      data: {
        name: data.name,
        email: data.email,
        cpf: data.cpf,
        gender: data.gender,
        birthDate: data.birthDate,
        phoneType: data.phoneType,
        phoneArea: data.phoneArea,
        phoneNumber: data.phoneNumber,
        ranking: data.ranking,
      },
    });

    await audit(prisma, {
      userId: req.user!.id,
      action: 'CLIENT_UPDATED',
      entity: 'Client',
      entityId: client.id,
      before: clientSnapshot(client),
      after: clientSnapshot(updated),
    });

    res.json({ client: clientSnapshot(updated) });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(409, 'E-mail ou CPF já cadastrado para outro usuário.');
    }
    throw error;
  }
});

adminClientsRouter.post('/:id/password', async (req, res) => {
  const client = await findClient(req.params.id);
  const data = passwordResetSchema.parse(req.body);

  await prisma.user.update({
    where: { id: client.id },
    data: { passwordHash: await bcrypt.hash(data.password, 10) },
  });

  await audit(prisma, {
    userId: req.user!.id,
    action: 'CLIENT_PASSWORD_RESET',
    entity: 'Client',
    entityId: client.id,
    after: { passwordChanged: true, changedAt: new Date() },
  });

  res.status(204).end();
});

adminClientsRouter.patch('/:id/inactivate', async (req, res) => {
  const client = await findClient(req.params.id);
  if (!client.active) {
    throw new ApiError(409, 'Este cliente já está inativo.');
  }

  const body = inactivateSchema.parse(req.body ?? {});
  const reason = body.reason?.trim() || null;

  const updated = await prisma.user.update({
    where: { id: client.id },
    data: { active: false, inactivatedAt: new Date(), inactivatedReason: reason },
  });

  await audit(prisma, {
    userId: req.user!.id,
    action: 'CLIENT_INACTIVATED',
    entity: 'Client',
    entityId: client.id,
    before: { active: true },
    after: { active: false, reason },
  });

  res.json({ client: clientSnapshot(updated) });
});

adminClientsRouter.patch('/:id/reactivate', async (req, res) => {
  const client = await findClient(req.params.id);
  if (client.active) {
    throw new ApiError(409, 'Este cliente já está ativo.');
  }

  const updated = await prisma.user.update({
    where: { id: client.id },
    data: { active: true, inactivatedAt: null, inactivatedReason: null },
  });

  await audit(prisma, {
    userId: req.user!.id,
    action: 'CLIENT_REACTIVATED',
    entity: 'Client',
    entityId: client.id,
    before: { active: false, reason: client.inactivatedReason },
    after: { active: true },
  });

  res.json({ client: clientSnapshot(updated) });
});

adminClientsRouter.delete('/:id', async (req, res) => {
  const client = await findClient(req.params.id);

  const orderCount = await prisma.order.count({ where: { userId: client.id } });
  if (orderCount > 0) {
    throw new ApiError(
      409,
      `Este cliente possui ${orderCount} pedido(s) e não pode ser excluído. Inative o cliente para preservar o histórico.`,
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.coupon.deleteMany({ where: { ownerId: client.id } });
    await tx.user.delete({ where: { id: client.id } });
    await audit(tx, {
      userId: req.user!.id,
      action: 'CLIENT_DELETED',
      entity: 'Client',
      entityId: client.id,
      before: { ...clientSnapshot(client), orderCount },
    });
  });

  res.status(204).end();
});

adminClientsRouter.post('/:id/addresses', async (req, res) => {
  const client = await findClient(req.params.id);
  const data = clientAddressSchema.parse(req.body);

  const created = await prisma.address.create({
    data: {
      userId: client.id,
      type: data.type,
      label: data.label,
      ...addressFields(data),
    },
  });

  await audit(prisma, {
    userId: req.user!.id,
    action: 'CLIENT_ADDRESS_CREATED',
    entity: 'Client',
    entityId: client.id,
    after: { addressId: created.id, type: created.type, label: created.label },
  });

  res.status(201).json({ address: created });
});

adminClientsRouter.put('/:id/addresses/:addressId', async (req, res) => {
  const client = await findClient(req.params.id);
  const address = await prisma.address.findUnique({ where: { id: req.params.addressId } });
  if (!address || address.userId !== client.id) {
    throw new ApiError(404, 'Endereço não encontrado para este cliente.');
  }

  const data = clientAddressSchema.parse(req.body);

  if (address.type !== data.type) {
    const sameType = await prisma.address.count({
      where: { userId: client.id, type: address.type },
    });
    if (sameType <= 1) {
      throw new ApiError(
        409,
        `O cliente deve manter pelo menos um endereço ${ADDRESS_TYPE_REQUIRED[address.type as AddressType]}.`,
      );
    }
  }

  const updated = await prisma.address.update({
    where: { id: address.id },
    data: { type: data.type, label: data.label, ...addressFields(data) },
  });

  await audit(prisma, {
    userId: req.user!.id,
    action: 'CLIENT_ADDRESS_UPDATED',
    entity: 'Client',
    entityId: client.id,
    before: { addressId: address.id, type: address.type, label: address.label },
    after: { addressId: updated.id, type: updated.type, label: updated.label },
  });

  res.json({ address: updated });
});

adminClientsRouter.delete('/:id/addresses/:addressId', async (req, res) => {
  const client = await findClient(req.params.id);
  const address = await prisma.address.findUnique({ where: { id: req.params.addressId } });
  if (!address || address.userId !== client.id) {
    throw new ApiError(404, 'Endereço não encontrado para este cliente.');
  }

  const sameType = await prisma.address.count({
    where: { userId: client.id, type: address.type },
  });
  if (sameType <= 1) {
    throw new ApiError(
      409,
      `O cliente deve manter pelo menos um endereço ${ADDRESS_TYPE_REQUIRED[address.type as AddressType]}.`,
    );
  }

  await prisma.address.delete({ where: { id: address.id } });

  await audit(prisma, {
    userId: req.user!.id,
    action: 'CLIENT_ADDRESS_DELETED',
    entity: 'Client',
    entityId: client.id,
    before: { addressId: address.id, type: address.type, label: address.label },
  });

  res.status(204).end();
});

adminClientsRouter.post('/:id/cards', async (req, res) => {
  const client = await findClient(req.params.id);
  const data = adminCardSchema.parse(req.body);
  const { brand, last4 } = await validateNewCard(prisma, data);

  const cardCount = await prisma.card.count({ where: { userId: client.id } });
  const preferred = data.preferred ?? cardCount === 0;

  const created = await prisma.$transaction(async (tx) => {
    if (preferred) {
      await tx.card.updateMany({ where: { userId: client.id }, data: { preferred: false } });
    }
    return tx.card.create({
      data: {
        userId: client.id,
        label: data.label?.trim() || `${brand.name} final ${last4}`,
        brandId: brand.id,
        last4,
        printedName: data.printedName.trim().toUpperCase(),
        preferred,
      },
    });
  });

  await audit(prisma, {
    userId: req.user!.id,
    action: 'CLIENT_CARD_CREATED',
    entity: 'Client',
    entityId: client.id,
    after: { cardId: created.id, brand: brand.name, last4, preferred },
  });

  res.status(201).json({
    card: {
      id: created.id,
      label: created.label,
      brandId: brand.id,
      brandName: brand.name,
      last4,
      printedName: created.printedName,
      preferred: created.preferred,
      createdAt: created.createdAt,
    },
  });
});

adminClientsRouter.patch('/:id/cards/:cardId', async (req, res) => {
  const client = await findClient(req.params.id);
  const card = await prisma.card.findUnique({
    where: { id: req.params.cardId },
    include: { brand: true },
  });
  if (!card || card.userId !== client.id) {
    throw new ApiError(404, 'Cartão não encontrado para este cliente.');
  }

  const data = adminCardUpdateSchema.parse(req.body);

  const updated = await prisma.$transaction(async (tx) => {
    if (data.preferred) {
      await tx.card.updateMany({
        where: { userId: client.id, id: { not: card.id } },
        data: { preferred: false },
      });
    }
    return tx.card.update({
      where: { id: card.id },
      data: {
        ...(data.label !== undefined ? { label: data.label } : {}),
        ...(data.preferred !== undefined ? { preferred: data.preferred } : {}),
      },
    });
  });

  await audit(prisma, {
    userId: req.user!.id,
    action: 'CLIENT_CARD_UPDATED',
    entity: 'Client',
    entityId: client.id,
    before: { cardId: card.id, label: card.label, preferred: card.preferred },
    after: { cardId: updated.id, label: updated.label, preferred: updated.preferred },
  });

  res.json({
    card: {
      id: updated.id,
      label: updated.label,
      brandId: card.brand.id,
      brandName: card.brand.name,
      last4: updated.last4,
      printedName: updated.printedName,
      preferred: updated.preferred,
      createdAt: updated.createdAt,
    },
  });
});

adminClientsRouter.delete('/:id/cards/:cardId', async (req, res) => {
  const client = await findClient(req.params.id);
  const card = await prisma.card.findUnique({ where: { id: req.params.cardId } });
  if (!card || card.userId !== client.id) {
    throw new ApiError(404, 'Cartão não encontrado para este cliente.');
  }

  await prisma.card.delete({ where: { id: card.id } });

  await audit(prisma, {
    userId: req.user!.id,
    action: 'CLIENT_CARD_DELETED',
    entity: 'Client',
    entityId: client.id,
    before: { cardId: card.id, label: card.label, last4: card.last4, preferred: card.preferred },
  });

  res.status(204).end();
});
