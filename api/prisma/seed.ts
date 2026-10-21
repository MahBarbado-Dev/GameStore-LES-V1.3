import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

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

  const client = await prisma.user.create({
    data: {
      name: 'Cliente Demo',
      email: 'cliente@demo.com',
      passwordHash: clientPassword,
      role: 'CLIENT',
      cpf: '12345678909',
      gender: 'Não informado',
      birthDate: new Date('1995-04-12'),
      phoneType: 'Celular',
      phoneArea: '11',
      phoneNumber: '999999999',
    },
  });

  await prisma.user.create({
    data: {
      name: 'Admin Master',
      email: 'admin@demo.com',
      passwordHash: adminPassword,
      role: 'ADMIN',
      cpf: '98765432100',
    },
  });

  await prisma.address.createMany({
    data: [
      {
        userId: client.id,
        label: 'Casa',
        residenceType: 'Casa',
        streetType: 'Rua',
        street: 'Rua das Palmeiras',
        number: '120',
        neighborhood: 'Jardim Paulista',
        zipCode: '01415-000',
        city: 'São Paulo',
        state: 'SP',
        country: 'Brasil',
      },
      {
        userId: client.id,
        label: 'Trabalho',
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

  const visa = brands.find((b) => b.name === 'Visa')!;
  const mastercard = brands.find((b) => b.name === 'Mastercard')!;
  await prisma.card.createMany({
    data: [
      { userId: client.id, label: 'Visa final 4242', brandId: visa.id, last4: '4242', printedName: 'CLIENTE DEMO' },
      { userId: client.id, label: 'Mastercard final 4444', brandId: mastercard.id, last4: '4444', printedName: 'CLIENTE DEMO' },
    ],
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
  }

  console.log(`Seed concluído: ${products.length} jogos, ${platforms.length} plataformas, 8 cupons.`);
  console.log('Cliente: cliente@demo.com / Senha@123');
  console.log('Admin: admin@demo.com / Admin@123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
