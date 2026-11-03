import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { shippingCentsFor } from '../src/services/money';

const prisma = new PrismaClient();

const platforms = [
  { name: 'Xbox', slug: 'xbox' },
  { name: 'PlayStation', slug: 'playstation' },
  { name: 'Nintendo Switch', slug: 'nintendo-switch' },
];

const products = [
  { code: 'XB001', title: 'Forza Horizon 5', priceCents: 29990, stock: 0, color: '#0e7490', platform: 'xbox' },
  { code: 'XB002', title: 'Gears 5', priceCents: 14990, stock: 5, color: '#1d4ed8', platform: 'xbox' },
  { code: 'XB003', title: 'Halo Infinite', priceCents: 19990, stock: 7, color: '#15803d', platform: 'xbox' },
  { code: 'XB004', title: 'Starfield', priceCents: 24990, stock: 4, color: '#1e3a8a', platform: 'xbox' },
  { code: 'XB005', title: 'Sea of Thieves', priceCents: 9990, stock: 9, color: '#0891b2', platform: 'xbox' },
  { code: 'XB006', title: 'Ori and the Will of the Wisps', priceCents: 7990, stock: 6, color: '#7c3aed', platform: 'xbox' },
  { code: 'XB007', title: 'Hi-Fi Rush', priceCents: 12990, stock: 8, color: '#d97706', platform: 'xbox' },
  { code: 'XB008', title: 'Grounded', priceCents: 8990, stock: 10, color: '#4d7c0f', platform: 'xbox' },
  { code: 'PS001', title: 'Ghost of Tsushima', priceCents: 19990, stock: 0, color: '#b91c1c', platform: 'playstation' },
  { code: 'PS002', title: 'God of War Ragnarök', priceCents: 34990, stock: 0, color: '#0c4a6e', platform: 'playstation' },
  { code: 'PS003', title: "Marvel's Spider-Man 2", priceCents: 29990, stock: 6, color: '#dc2626', platform: 'playstation' },
  { code: 'PS004', title: 'The Last of Us Part II', priceCents: 19990, stock: 5, color: '#365314', platform: 'playstation' },
  { code: 'PS005', title: 'Bloodborne', priceCents: 9990, stock: 4, color: '#4c1d95', platform: 'playstation' },
  { code: 'PS006', title: 'Returnal', priceCents: 14990, stock: 7, color: '#0f766e', platform: 'playstation' },
  { code: 'PS007', title: 'Ratchet & Clank: Rift Apart', priceCents: 24990, stock: 3, color: '#c2410c', platform: 'playstation' },
  { code: 'PS008', title: "Uncharted 4: A Thief's End", priceCents: 8990, stock: 9, color: '#a16207', platform: 'playstation' },
  { code: 'NS001', title: 'The Legend of Zelda: Tears of the Kingdom', priceCents: 34990, stock: 5, color: '#15803d', platform: 'nintendo-switch' },
  { code: 'NS002', title: 'Mario Kart 8 Deluxe', priceCents: 29990, stock: 8, color: '#dc2626', platform: 'nintendo-switch' },
  { code: 'NS003', title: 'Super Mario Odyssey', priceCents: 24990, stock: 6, color: '#e11d48', platform: 'nintendo-switch' },
  { code: 'NS004', title: 'Animal Crossing: New Horizons', priceCents: 29990, stock: 9, color: '#16a34a', platform: 'nintendo-switch' },
  { code: 'NS005', title: 'Metroid Dread', priceCents: 19990, stock: 4, color: '#1e40af', platform: 'nintendo-switch' },
  { code: 'NS006', title: 'Splatoon 3', priceCents: 24990, stock: 7, color: '#a21caf', platform: 'nintendo-switch' },
  { code: 'NS007', title: 'Pokémon Scarlet', priceCents: 29990, stock: 3, color: '#ea580c', platform: 'nintendo-switch' },
  { code: 'NS008', title: 'Hollow Knight', priceCents: 3490, stock: 8, color: '#0f172a', platform: 'nintendo-switch' },
];

async function main() {
  const brands = await Promise.all(
    ['Visa', 'Mastercard', 'Elo', 'American Express', 'Hipercard'].map((name) =>
      prisma.brand.create({ data: { name } }),
    ),
  );

  const platformIds = new Map<string, string>();
  for (const p of platforms) {
    const created = await prisma.platform.create({ data: p });
    platformIds.set(p.slug, created.id);
  }

  const clientPassword = await bcrypt.hash('Senha@123', 10);
  const adminPassword = await bcrypt.hash('Admin@123', 10);

  type SeedAddress = {
    label: string;
    type: 'RESIDENCIAL' | 'COBRANCA' | 'ENTREGA';
    residenceType: string;
    streetType: string;
    street: string;
    number: string;
    neighborhood: string;
    zipCode: string;
    city: string;
    state: string;
    country: string;
    notes?: string;
  };

  async function createClient(input: {
    code: string;
    name: string;
    email: string;
    cpf: string;
    gender: string;
    birthDate: string;
    phoneArea: string;
    phoneNumber: string;
    ranking: number;
    active?: boolean;
    inactivatedAt?: Date;
    inactivatedReason?: string;
    addresses: SeedAddress[];
  }) {
    const user = await prisma.user.create({
      data: {
        code: input.code,
        name: input.name,
        email: input.email,
        passwordHash: clientPassword,
        role: 'CLIENT',
        cpf: input.cpf,
        gender: input.gender,
        birthDate: new Date(`${input.birthDate}T00:00:00.000Z`),
        phoneType: 'Celular',
        phoneArea: input.phoneArea,
        phoneNumber: input.phoneNumber,
        ranking: input.ranking,
        active: input.active ?? true,
        inactivatedAt: input.inactivatedAt ?? null,
        inactivatedReason: input.inactivatedReason ?? null,
      },
    });
    await prisma.address.createMany({
      data: input.addresses.map((address) => ({ ...address, userId: user.id })),
    });
    return user;
  }

  function addressSet(base: Omit<SeedAddress, 'label' | 'type'>): SeedAddress[] {
    return [
      { ...base, label: 'Residencial', type: 'RESIDENCIAL' },
      { ...base, label: 'Cobrança', type: 'COBRANCA' },
      { ...base, label: 'Entrega', type: 'ENTREGA' },
    ];
  }

  const demoAddress: SeedAddress = {
    label: 'Casa',
    type: 'ENTREGA',
    residenceType: 'Casa',
    streetType: 'Rua',
    street: 'Rua das Palmeiras',
    number: '120',
    neighborhood: 'Jardim Paulista',
    zipCode: '01415-000',
    city: 'São Paulo',
    state: 'SP',
    country: 'Brasil',
  };

  const client = await createClient({
    code: 'CLI-0001',
    name: 'Cliente Demo',
    email: 'cliente@demo.com',
    cpf: '12345678909',
    gender: 'Prefiro não informar',
    birthDate: '1995-04-12',
    phoneArea: '11',
    phoneNumber: '999999999',
    ranking: 75,
    addresses: [
      demoAddress,
      { ...demoAddress, label: 'Residencial', type: 'RESIDENCIAL' },
      { ...demoAddress, label: 'Cobrança', type: 'COBRANCA' },
      {
        label: 'Trabalho',
        type: 'ENTREGA',
        residenceType: 'Apartamento',
        streetType: 'Avenida',
        street: 'Avenida Paulista',
        number: '1000',
        neighborhood: 'Bela Vista',
        zipCode: '01310-100',
        city: 'São Paulo',
        state: 'SP',
        country: 'Brasil',
        notes: 'Portaria 2',
      },
    ],
  });

  await prisma.user.create({
    data: {
      code: 'ADM-0001',
      name: 'Admin Master',
      email: 'admin@demo.com',
      passwordHash: adminPassword,
      role: 'ADMIN',
      cpf: '98765432100',
    },
  });

  const visa = brands.find((b) => b.name === 'Visa')!;
  const mastercard = brands.find((b) => b.name === 'Mastercard')!;
  const elo = brands.find((b) => b.name === 'Elo')!;
  const hipercard = brands.find((b) => b.name === 'Hipercard')!;
  await prisma.card.createMany({
    data: [
      {
        userId: client.id,
        label: 'Visa final 4242',
        brandId: visa.id,
        last4: '4242',
        printedName: 'CLIENTE DEMO',
        preferred: true,
      },
      {
        userId: client.id,
        label: 'Mastercard final 4444',
        brandId: mastercard.id,
        last4: '4444',
        printedName: 'CLIENTE DEMO',
      },
    ],
  });

  const ana = await createClient({
    code: 'CLI-0002',
    name: 'Ana Paula Souza',
    email: 'ana.souza@demo.com',
    cpf: '52998224725',
    gender: 'Feminino',
    birthDate: '1992-08-20',
    phoneArea: '21',
    phoneNumber: '988887777',
    ranking: 40,
    addresses: addressSet({
      residenceType: 'Apartamento',
      streetType: 'Rua',
      street: 'Rua das Acácias',
      number: '55',
      neighborhood: 'Botafogo',
      zipCode: '22250-040',
      city: 'Rio de Janeiro',
      state: 'RJ',
      country: 'Brasil',
    }),
  });
  await prisma.card.create({
    data: {
      userId: ana.id,
      label: 'Elo final 3030',
      brandId: elo.id,
      last4: '3030',
      printedName: 'ANA PAULA SOUZA',
      preferred: true,
    },
  });

  const bruno = await createClient({
    code: 'CLI-0003',
    name: 'Bruno Lima',
    email: 'bruno.lima@demo.com',
    cpf: '39053344705',
    gender: 'Masculino',
    birthDate: '1988-02-03',
    phoneArea: '31',
    phoneNumber: '977776666',
    ranking: 10,
    active: false,
    inactivatedAt: new Date('2026-09-15T14:00:00.000Z'),
    inactivatedReason: 'Solicitou o encerramento da conta.',
    addresses: addressSet({
      residenceType: 'Casa',
      streetType: 'Rua',
      street: 'Rua da Bahia',
      number: '900',
      neighborhood: 'Centro',
      zipCode: '30160-011',
      city: 'Belo Horizonte',
      state: 'MG',
      country: 'Brasil',
    }),
  });

  const carla = await createClient({
    code: 'CLI-0004',
    name: 'Carla Mendes',
    email: 'carla.mendes@demo.com',
    cpf: '11144477735',
    gender: 'Feminino',
    birthDate: '1999-11-30',
    phoneArea: '41',
    phoneNumber: '966665555',
    ranking: 95,
    addresses: addressSet({
      residenceType: 'Apartamento',
      streetType: 'Rua',
      street: 'Rua XV de Novembro',
      number: '200',
      neighborhood: 'Centro',
      zipCode: '80020-310',
      city: 'Curitiba',
      state: 'PR',
      country: 'Brasil',
    }),
  });
  await prisma.card.create({
    data: {
      userId: carla.id,
      label: 'Hipercard final 6060',
      brandId: hipercard.id,
      last4: '6060',
      printedName: 'CARLA MENDES',
      preferred: true,
    },
  });

  await prisma.coupon.createMany({
    data: [
      { code: 'TROCA20A', type: 'TROCA', valueCents: 2000, ownerId: client.id },
      { code: 'TROCA40A', type: 'TROCA', valueCents: 4000, ownerId: client.id },
      { code: 'TROCA35A', type: 'TROCA', valueCents: 3500, ownerId: client.id },
      { code: 'TROCA20B', type: 'TROCA', valueCents: 2000, ownerId: client.id },
      { code: 'TROCA40B', type: 'TROCA', valueCents: 4000, ownerId: client.id },
      { code: 'TROCA35B', type: 'TROCA', valueCents: 3500, ownerId: client.id },
      { code: 'PROMO10', type: 'PROMOCIONAL', valueCents: 1000 },
      { code: 'PROMO15', type: 'PROMOCIONAL', valueCents: 1500 },
    ],
  });

  const productsByPlatform = new Map<string, { id: string; title: string; priceCents: number }[]>();

  for (const p of products) {
    const created = await prisma.product.create({
      data: {
        code: p.code,
        title: p.title,
        description: `${p.title} para ${platforms.find((pl) => pl.slug === p.platform)?.name}.`,
        priceCents: p.priceCents,
        stock: p.stock,
        coverColor: p.color,
        platformId: platformIds.get(p.platform)!,
      },
    });

    if (p.stock > 0) {
      await prisma.stockEntry.create({
        data: {
          productId: created.id,
          quantity: p.stock,
          costCents: Math.round(p.priceCents * 0.6),
          supplier: 'Distribuidora GameStore',
          entryDate: new Date('2026-09-01T12:00:00.000Z'),
        },
      });
    }

    const platformProducts = productsByPlatform.get(p.platform) ?? [];
    platformProducts.push({ id: created.id, title: created.title, priceCents: created.priceCents });
    productsByPlatform.set(p.platform, platformProducts);
  }

  const historyContexts = await Promise.all(
    [ana, carla, bruno].map(async (user) => {
      const [address, card] = await Promise.all([
        prisma.address.findFirst({ where: { userId: user.id, type: 'ENTREGA' } }),
        prisma.card.findFirst({
          where: { userId: user.id },
          include: { brand: true },
          orderBy: { preferred: 'desc' },
        }),
      ]);
      if (!address) throw new Error(`Endereço de entrega ausente para ${user.email}.`);
      return {
        user,
        address,
        card: card
          ? { brandName: card.brand.name, last4: card.last4, printedName: card.printedName }
          : { brandName: 'Visa', last4: '1111', printedName: user.name.toUpperCase() },
      };
    }),
  );

  const OTHER_STATUSES = ['EM_PROCESSAMENTO', 'EM_TRANSITO', 'CANCELADO', 'PAGAMENTO_REALIZADO'];
  const HISTORY_START_YEAR = 2025;
  const HISTORY_START_MONTH_INDEX = 5; // junho/2025
  const SALES_PER_PLATFORM = 3;
  const now = new Date();
  const monthCount =
    (now.getUTCFullYear() - HISTORY_START_YEAR) * 12 +
    (now.getUTCMonth() - HISTORY_START_MONTH_INDEX) +
    1;
  let historicalSequence = 0;
  let deliveredOrders = 0;
  let otherOrders = 0;

  for (let monthIndex = 0; monthIndex < monthCount; monthIndex += 1) {
    const monthStart = new Date(
      Date.UTC(HISTORY_START_YEAR, HISTORY_START_MONTH_INDEX + monthIndex, 1),
    );
    const year = monthStart.getUTCFullYear();
    const month = monthStart.getUTCMonth();
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const isCurrentMonth = year === now.getUTCFullYear() && month === now.getUTCMonth();
    const maxDay = isCurrentMonth ? Math.max(1, now.getUTCDate()) : lastDay;

    const createHistoricalOrder = async (input: {
      platformIndex: number;
      status: string;
      day: number;
      quantity: number;
      productShift: number;
      clientIndex: number;
      hour: number;
    }) => {
      const context = historyContexts[input.clientIndex % historyContexts.length];
      const platform = platforms[input.platformIndex % platforms.length];
      const platformProducts = productsByPlatform.get(platform.slug);
      if (!platformProducts || platformProducts.length === 0) {
        throw new Error(`Nenhum produto cadastrado para ${platform.name}.`);
      }
      const product = platformProducts[(monthIndex * 3 + input.productShift) % platformProducts.length];
      const subtotalCents = product.priceCents * input.quantity;
      const shippingCents = shippingCentsFor(context.address.state, input.quantity);
      const totalCents = subtotalCents + shippingCents;
      const createdAt = new Date(
        Date.UTC(year, month, Math.min(input.day, maxDay), input.hour, 0, 0),
      );
      historicalSequence += 1;
      const number = `PED-${year}-${String(historicalSequence).padStart(4, '0')}`;

      await prisma.order.create({
        data: {
          number,
          userId: context.user.id,
          status: input.status,
          createdAt,
          subtotalCents,
          shippingCents,
          totalCents,
          couponAppliedCents: 0,
          cardsTotalCents: totalCents,
          exchangeCouponCents: 0,
          addressResidenceType: context.address.residenceType,
          addressStreetType: context.address.streetType,
          addressStreet: context.address.street,
          addressNumber: context.address.number,
          addressNeighborhood: context.address.neighborhood,
          addressZipCode: context.address.zipCode,
          addressCity: context.address.city,
          addressState: context.address.state,
          addressCountry: context.address.country,
          addressNotes: context.address.notes,
          items: {
            create: [
              {
                productId: product.id,
                title: product.title,
                platformName: platform.name,
                unitPriceCents: product.priceCents,
                quantity: input.quantity,
                totalCents: subtotalCents,
              },
            ],
          },
          cardPayments: {
            create: [
              {
                brandName: context.card.brandName,
                last4: context.card.last4,
                printedName: context.card.printedName,
                amountCents: totalCents,
              },
            ],
          },
        },
      });

      if (input.status === 'ENTREGUE') deliveredOrders += 1;
      else otherOrders += 1;
    };

    for (let platformIndex = 0; platformIndex < platforms.length; platformIndex += 1) {
      for (let saleIndex = 0; saleIndex < SALES_PER_PLATFORM; saleIndex += 1) {
        await createHistoricalOrder({
          platformIndex,
          status: 'ENTREGUE',
          day: 4 + saleIndex * 7 + platformIndex * 2,
          quantity: 1 + ((monthIndex + platformIndex + saleIndex) % 3),
          productShift: platformIndex * 3 + saleIndex,
          clientIndex: monthIndex + platformIndex + saleIndex,
          hour: 9 + platformIndex * 3 + saleIndex,
        });
      }
    }

    for (let statusIndex = 0; statusIndex < OTHER_STATUSES.length; statusIndex += 1) {
      await createHistoricalOrder({
        platformIndex: monthIndex + statusIndex,
        status: OTHER_STATUSES[statusIndex],
        day: 23 + statusIndex,
        quantity: 1 + (statusIndex % 2),
        productShift: 1 + statusIndex * 2,
        clientIndex: monthIndex + statusIndex + 1,
        hour: 13 + statusIndex,
      });
    }
  }

  const demoYear = now.getUTCFullYear();
  let demoSequence = historicalSequence;

  const createDemoOrder = async (input: {
    clientIndex: number;
    status: string;
    quantity: number;
    productIndex: number;
    createdAt: Date;
  }) => {
    const context = historyContexts[input.clientIndex];
    const platform = platforms[input.productIndex % platforms.length];
    const platformProducts = productsByPlatform.get(platform.slug);
    if (!platformProducts || platformProducts.length === 0) {
      throw new Error(`Nenhum produto cadastrado para ${platform.name}.`);
    }
    const product = platformProducts[input.productIndex % platformProducts.length];
    const subtotalCents = product.priceCents * input.quantity;
    const shippingCents = shippingCentsFor(context.address.state, input.quantity);
    const totalCents = subtotalCents + shippingCents;
    demoSequence += 1;

    return prisma.order.create({
      data: {
        number: `PED-${demoYear}-${String(demoSequence).padStart(4, '0')}`,
        userId: context.user.id,
        status: input.status,
        createdAt: input.createdAt,
        subtotalCents,
        shippingCents,
        totalCents,
        couponAppliedCents: 0,
        cardsTotalCents: totalCents,
        exchangeCouponCents: 0,
        addressResidenceType: context.address.residenceType,
        addressStreetType: context.address.streetType,
        addressStreet: context.address.street,
        addressNumber: context.address.number,
        addressNeighborhood: context.address.neighborhood,
        addressZipCode: context.address.zipCode,
        addressCity: context.address.city,
        addressState: context.address.state,
        addressCountry: context.address.country,
        addressNotes: context.address.notes,
        items: {
          create: [
            {
              productId: product.id,
              title: product.title,
              platformName: platform.name,
              unitPriceCents: product.priceCents,
              quantity: input.quantity,
              totalCents: subtotalCents,
            },
          ],
        },
        cardPayments: {
          create: [
            {
              brandName: context.card.brandName,
              last4: context.card.last4,
              printedName: context.card.printedName,
              amountCents: totalCents,
            },
          ],
        },
      },
    });
  };

  await createDemoOrder({
    clientIndex: 0,
    status: 'EM_ABERTO',
    quantity: 1,
    productIndex: 1,
    createdAt: new Date(Date.UTC(demoYear, now.getUTCMonth(), now.getUTCDate(), 10, 0, 0)),
  });
  await createDemoOrder({
    clientIndex: 1,
    status: 'EM_ABERTO',
    quantity: 2,
    productIndex: 2,
    createdAt: new Date(Date.UTC(demoYear, now.getUTCMonth(), Math.max(1, now.getUTCDate() - 1), 15, 0, 0)),
  });

  const deliveredItemsFor = async (userId: string, take: number) => {
    const orders = await prisma.order.findMany({
      where: { userId, status: 'ENTREGUE' },
      orderBy: { createdAt: 'desc' },
      take,
      include: { items: { take: 1 } },
    });
    return orders.map((order) => order.items[0]).filter(Boolean);
  };

  const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const anaItems = await deliveredItemsFor(historyContexts[0].user.id, 2);
  const carlaItems = await deliveredItemsFor(historyContexts[1].user.id, 2);

  if (anaItems[0]) {
    await prisma.orderItem.update({
      where: { id: anaItems[0].id },
      data: {
        exchangeStatus: 'TROCA_SOLICITADA',
        exchangeReason: 'Caixa amassada na entrega.',
        exchangeRequestedAt: daysAgo(2),
        exchangeUpdatedAt: daysAgo(2),
      },
    });
  }
  if (carlaItems[0]) {
    await prisma.orderItem.update({
      where: { id: carlaItems[0].id },
      data: {
        exchangeStatus: 'TROCA_AUTORIZADA',
        exchangeReason: 'O jogo não inicia.',
        exchangeRequestedAt: daysAgo(4),
        exchangeUpdatedAt: daysAgo(1),
      },
    });
  }
  if (carlaItems[1]) {
    await prisma.orderItem.update({
      where: { id: carlaItems[1].id },
      data: {
        exchangeStatus: 'ITEM_ENVIADO',
        exchangeReason: 'Produto com defeito de fabricação.',
        exchangeRequestedAt: daysAgo(6),
        exchangeUpdatedAt: daysAgo(2),
      },
    });
  }

  console.log(
    `Seed concluído: ${products.length} jogos, ${platforms.length} plataformas, 8 cupons e ${deliveredOrders + otherOrders} pedidos históricos (${deliveredOrders} ENTREGUES, ${otherOrders} em outros status).`,
  );
  console.log('Demonstração de pedidos: 2 pedidos EM ABERTO e 3 trocas em andamento (ana.souza e carla.mendes).');
  console.log('Cliente: cliente@demo.com / Senha@123');
  console.log('Admin: admin@demo.com / Admin@123');
  console.log('Outros clientes: ana.souza@demo.com e carla.mendes@demo.com / Senha@123');
  console.log('Cliente inativo para demonstração: bruno.lima@demo.com');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
