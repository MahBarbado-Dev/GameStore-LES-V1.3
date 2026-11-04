import { prisma } from '../prisma';

export const FEATURE_NAMES = [
  'platformAffinity',
  'genreAffinity',
  'priceFit',
  'titleSimilarity',
  'popularity',
  'collaborative',
  'feedbackAffinity',
  'inStock',
] as const;

const BIAS_INDEX = FEATURE_NAMES.length;
const FEEDBACK_INDEX = FEATURE_NAMES.indexOf('feedbackAffinity');
const WEIGHT_COUNT = FEATURE_NAMES.length + 1;
const EPOCHS = 900;
const LEARNING_RATE = 0.25;
const L2 = 0.0005;

type ProductRecord = {
  id: string;
  title: string;
  genre: string;
  priceCents: number;
  stock: number;
  platformId: string;
  platformName: string;
  platformSlug: string;
  coverColor: string;
};

type PurchaseEntry = {
  orderId: string;
  product: ProductRecord;
  quantity: number;
  createdAt: Date;
};

type FeedbackEntry = {
  userId: string;
  productId: string;
  positive: boolean;
  feedbackAt: Date;
};

type UserStats = {
  purchaseCount: number;
  purchased: PurchaseEntry[];
  purchasedIds: Set<string>;
  platformCounts: Map<string, number>;
  genreCounts: Map<string, number>;
  avgPriceCents: number;
  feedbackProducts: Map<string, number>;
  feedbackPlatforms: Map<string, { pos: number; neg: number }>;
  feedbackGenres: Map<string, { pos: number; neg: number }>;
};

type TrainingContext = {
  products: ProductRecord[];
  purchasesByUser: Map<string, PurchaseEntry[]>;
  productUsers: Map<string, Set<string>>;
  feedback: FeedbackEntry[];
  feedbackMessages: { userId: string; positive: boolean; feedbackAt: Date }[];
  orderCount: number;
  feedbackCount: number;
};

type ModelData = {
  version: number;
  weights: number[];
  trainedAt: Date;
  ordersUsed: number;
  feedbackUsed: number;
  samples: number;
  positives: number;
  accuracy: number;
  auc: number;
};

export type Recommendation = {
  id: string;
  title: string;
  platformName: string;
  platformSlug: string;
  genre: string;
  priceCents: number;
  coverColor: string;
  stock: number;
  score: number;
  reason: string;
};

export type ProfileSummary = {
  orders: number;
  items: number;
  avgPriceCents: number;
  platforms: { name: string; count: number }[];
  genres: { name: string; count: number }[];
  topTitles: string[];
  feedback: { useful: number; notUseful: number };
};

let queue: Promise<ModelData> | null = null;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function prng(seed: number) {
  let state = seed || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizeToken(token: string): string {
  return token
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const STOP_WORDS = new Set([
  'the',
  'of',
  'and',
  'a',
  'an',
  'para',
  'com',
  'dos',
  'das',
  'de',
  'do',
  'da',
  'e',
  'em',
  'the',
  'will',
  'part',
]);

function tokensFor(text: string): Set<string> {
  return new Set(
    text
      .split(/[^a-z0-9]+/i)
      .map(normalizeToken)
      .filter((token) => token.length > 2 && !STOP_WORDS.has(token)),
  );
}

function jaccard(left: Set<string>, right: Set<string>): number {
  if (left.size === 0 || right.size === 0) return 0;
  let intersection = 0;
  for (const token of left) {
    if (right.has(token)) intersection += 1;
  }
  return intersection / (left.size + right.size - intersection);
}

function signal(entry: { pos: number; neg: number } | undefined): number {
  if (!entry) return 0;
  return (entry.pos - entry.neg) / (entry.pos + entry.neg + 1);
}

function bump(map: Map<string, { pos: number; neg: number }>, key: string, positive: boolean) {
  const current = map.get(key) ?? { pos: 0, neg: 0 };
  if (positive) current.pos += 1;
  else current.neg += 1;
  map.set(key, current);
}

function productRecord(product: {
  id: string;
  title: string;
  genre: string;
  priceCents: number;
  stock: number;
  coverColor: string;
  platformId: string;
  platform: { name: string; slug: string };
}): ProductRecord {
  return {
    id: product.id,
    title: product.title,
    genre: product.genre,
    priceCents: product.priceCents,
    stock: product.stock,
    coverColor: product.coverColor,
    platformId: product.platformId,
    platformName: product.platform.name,
    platformSlug: product.platform.slug,
  };
}

function parseRecommendations(value: string | null): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => (typeof item === 'object' && item && 'id' in item ? String(item.id) : null))
      .filter((id): id is string => Boolean(id));
  } catch {
    return [];
  }
}

async function loadContext(): Promise<TrainingContext> {
  const [products, orders, feedbackRows, orderCount, feedbackCount] = await Promise.all([
    prisma.product.findMany({ where: { active: true }, include: { platform: true } }),
    prisma.order.findMany({
      where: { status: { not: 'CANCELADO' } },
      select: {
        id: true,
        userId: true,
        createdAt: true,
        items: {
          select: {
            quantity: true,
            product: { include: { platform: true } },
          },
        },
      },
    }),
    prisma.aiMessage.findMany({
      where: { role: 'ASSISTANT', feedback: { not: null }, recommendations: { not: null } },
      select: {
        feedback: true,
        recommendations: true,
        feedbackAt: true,
        createdAt: true,
        conversation: { select: { userId: true } },
      },
    }),
    prisma.order.count({ where: { status: { not: 'CANCELADO' } } }),
    prisma.aiMessage.count({ where: { role: 'ASSISTANT', feedback: { not: null } } }),
  ]);

  const catalog = new Map(products.map((product) => [product.id, productRecord(product)]));
  const purchasesByUser = new Map<string, PurchaseEntry[]>();
  const productUsers = new Map<string, Set<string>>();

  for (const order of orders) {
    for (const item of order.items) {
      const product = catalog.get(item.product.id);
      if (!product) continue;
      const entries = purchasesByUser.get(order.userId) ?? [];
      entries.push({
        orderId: order.id,
        product,
        quantity: item.quantity,
        createdAt: order.createdAt,
      });
      purchasesByUser.set(order.userId, entries);

      const users = productUsers.get(product.id) ?? new Set<string>();
      users.add(order.userId);
      productUsers.set(product.id, users);
    }
  }

  const feedback: FeedbackEntry[] = [];
  const feedbackMessages: { userId: string; positive: boolean; feedbackAt: Date }[] = [];
  for (const row of feedbackRows) {
    if (row.feedback !== 'UTIL' && row.feedback !== 'NAO_UTIL') continue;
    const positive = row.feedback === 'UTIL';
    feedbackMessages.push({
      userId: row.conversation.userId,
      positive,
      feedbackAt: row.feedbackAt ?? row.createdAt,
    });
    for (const productId of parseRecommendations(row.recommendations)) {
      feedback.push({
        userId: row.conversation.userId,
        productId,
        positive,
        feedbackAt: row.feedbackAt ?? row.createdAt,
      });
    }
  }

  return {
    products: products.map(productRecord),
    purchasesByUser,
    productUsers,
    feedback,
    feedbackMessages,
    orderCount,
    feedbackCount,
  };
}

function buildStats(userId: string, context: TrainingContext): UserStats {
  const purchases = context.purchasesByUser.get(userId) ?? [];
  const platformCounts = new Map<string, number>();
  const genreCounts = new Map<string, number>();
  let totalQuantity = 0;
  let totalCents = 0;

  for (const entry of purchases) {
    totalQuantity += entry.quantity;
    totalCents += entry.product.priceCents * entry.quantity;
    platformCounts.set(
      entry.product.platformId,
      (platformCounts.get(entry.product.platformId) ?? 0) + entry.quantity,
    );
    genreCounts.set(entry.product.genre, (genreCounts.get(entry.product.genre) ?? 0) + entry.quantity);
  }

  const feedbackProducts = new Map<string, number>();
  const feedbackPlatforms = new Map<string, { pos: number; neg: number }>();
  const feedbackGenres = new Map<string, { pos: number; neg: number }>();
  const latest = new Map<string, FeedbackEntry>();

  for (const entry of context.feedback) {
    if (entry.userId !== userId) continue;
    const previous = latest.get(entry.productId);
    if (!previous || previous.feedbackAt <= entry.feedbackAt) latest.set(entry.productId, entry);
  }

  const productById = new Map(context.products.map((product) => [product.id, product]));
  for (const entry of latest.values()) {
    feedbackProducts.set(entry.productId, entry.positive ? 1 : -1);
    const product = productById.get(entry.productId);
    if (!product) continue;
    bump(feedbackPlatforms, product.platformId, entry.positive);
    bump(feedbackGenres, product.genre, entry.positive);
  }

  return {
    purchaseCount: totalQuantity,
    purchased: purchases,
    purchasedIds: new Set(purchases.map((entry) => entry.product.id)),
    platformCounts,
    genreCounts,
    avgPriceCents: totalQuantity > 0 ? totalCents / totalQuantity : 0,
    feedbackProducts,
    feedbackPlatforms,
    feedbackGenres,
  };
}

function featuresFor(
  stats: UserStats,
  product: ProductRecord,
  context: TrainingContext,
): number[] {
  const total = stats.purchaseCount;
  const platformAffinity = total > 0 ? (stats.platformCounts.get(product.platformId) ?? 0) / total : 0;
  const genreAffinity = total > 0 ? (stats.genreCounts.get(product.genre) ?? 0) / total : 0;
  const priceFit =
    total > 0
      ? 1 -
        Math.min(
          1,
          Math.abs(product.priceCents - stats.avgPriceCents) /
            Math.max(stats.avgPriceCents, product.priceCents, 1),
        )
      : 0.5;

  const candidateTokens = tokensFor(`${product.title} ${product.genre}`);
  let titleSimilarity = 0;
  for (const entry of stats.purchased) {
    const similarity = jaccard(candidateTokens, tokensFor(`${entry.product.title} ${entry.product.genre}`));
    if (similarity > titleSimilarity) titleSimilarity = similarity;
  }

  const candidateUsers = context.productUsers.get(product.id);
  const maxUsers = Math.max(
    1,
    ...Array.from(context.productUsers.values(), (users) => users.size),
  );
  const popularity = candidateUsers ? candidateUsers.size / maxUsers : 0;

  let collaborativeTotal = 0;
  for (const entry of stats.purchased) {
    const purchasedUsers = context.productUsers.get(entry.product.id);
    if (!purchasedUsers || !candidateUsers) continue;
    let common = 0;
    for (const user of candidateUsers) {
      if (purchasedUsers.has(user)) common += 1;
    }
    collaborativeTotal += common / Math.sqrt(purchasedUsers.size * candidateUsers.size);
  }
  const collaborative =
    stats.purchased.length > 0
      ? clamp(collaborativeTotal / stats.purchased.length, 0, 1)
      : 0;

  const directFeedback = stats.feedbackProducts.get(product.id) ?? 0;
  const feedbackAffinity = clamp(
    0.4 * directFeedback +
      0.3 * signal(stats.feedbackPlatforms.get(product.platformId)) +
      0.3 * signal(stats.feedbackGenres.get(product.genre)),
    -0.5,
    0.5,
  );

  return [
    platformAffinity,
    genreAffinity,
    priceFit,
    titleSimilarity,
    popularity,
    collaborative,
    feedbackAffinity,
    product.stock > 0 ? 1 : 0,
  ];
}

function sigmoid(value: number): number {
  if (value >= 0) return 1 / (1 + Math.exp(-value));
  const exp = Math.exp(value);
  return exp / (1 + exp);
}

function score(weights: number[], features: number[]): number {
  let value = weights[BIAS_INDEX];
  for (let index = 0; index < features.length; index += 1) {
    value += weights[index] * features[index];
  }
  return sigmoid(value);
}

function aucScore(samples: { label: number; score: number }[]): number {
  const positives = samples.filter((sample) => sample.label === 1);
  const negatives = samples.filter((sample) => sample.label === 0);
  if (positives.length === 0 || negatives.length === 0) return 0.5;
  let wins = 0;
  for (const positive of positives) {
    for (const negative of negatives) {
      if (positive.score > negative.score) wins += 1;
      else if (positive.score === negative.score) wins += 0.5;
    }
  }
  return wins / (positives.length * negatives.length);
}

async function currentCounts() {
  const [ordersUsed, feedbackUsed] = await Promise.all([
    prisma.order.count({ where: { status: { not: 'CANCELADO' } } }),
    prisma.aiMessage.count({ where: { role: 'ASSISTANT', feedback: { not: null } } }),
  ]);
  return { ordersUsed, feedbackUsed };
}

function parseModel(row: {
  version: number;
  weights: string;
  trainedAt: Date;
  ordersUsed: number;
  feedbackUsed: number;
  samples: number;
  positives: number;
  accuracy: number;
  auc: number;
}): ModelData {
  let weights: number[] = [];
  try {
    const parsed = JSON.parse(row.weights) as { values?: unknown };
    if (Array.isArray(parsed.values) && parsed.values.every((value) => typeof value === 'number')) {
      weights = parsed.values as number[];
    }
  } catch {
    weights = [];
  }
  if (weights.length !== WEIGHT_COUNT) weights = new Array(WEIGHT_COUNT).fill(0);
  return { ...row, weights };
}

async function train(context: TrainingContext): Promise<ModelData> {
  const users = new Set<string>([
    ...context.purchasesByUser.keys(),
    ...context.feedback.map((entry) => entry.userId),
  ]);

  const statsCache = new Map<string, UserStats>();
  const statsFor = (userId: string) => {
    const cached = statsCache.get(userId);
    if (cached) return cached;
    const created = buildStats(userId, context);
    statsCache.set(userId, created);
    return created;
  };

  // Preferência implícita: recompra igual ou acima da mediana do cliente conta como
  // exemplo positivo; produtos sem recompra (ou nunca comprados) são negativos.
  const samples: { features: number[]; label: number }[] = [];
  for (const userId of users) {
    const stats = statsFor(userId);
    const quantityByProduct = new Map<string, number>();
    for (const entry of stats.purchased) {
      quantityByProduct.set(
        entry.product.id,
        (quantityByProduct.get(entry.product.id) ?? 0) + entry.quantity,
      );
    }
    const quantities = [...quantityByProduct.values()].sort((left, right) => left - right);
    const median =
      quantities.length === 0
        ? 0
        : quantities.length % 2 === 1
          ? quantities[Math.floor(quantities.length / 2)]
          : (quantities[quantities.length / 2 - 1] + quantities[quantities.length / 2]) / 2;

    for (const product of context.products) {
      const quantity = quantityByProduct.get(product.id) ?? 0;
      samples.push({
        features: featuresFor(stats, product, context),
        label: quantity > 0 && quantity >= median ? 1 : 0,
      });
    }
  }

  const weights = new Array(WEIGHT_COUNT).fill(0);
  if (samples.length > 0) {
    const positiveCount = samples.filter((sample) => sample.label === 1).length;
    const negativeCount = samples.length - positiveCount;
    const classWeight = (label: number) => {
      if (positiveCount === 0 || negativeCount === 0) return 1;
      return label === 1
        ? samples.length / (2 * positiveCount)
        : samples.length / (2 * negativeCount);
    };
    const random = prng(42);
    const order = samples.map((_, index) => index);
    for (let epoch = 0; epoch < EPOCHS; epoch += 1) {
      for (let index = order.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(random() * (index + 1));
        [order[index], order[swap]] = [order[swap], order[index]];
      }
      for (const index of order) {
        const sample = samples[index];
        const predicted = score(weights, sample.features);
        const error = (predicted - sample.label) * classWeight(sample.label);
        for (let feature = 0; feature < sample.features.length; feature += 1) {
          weights[feature] -= LEARNING_RATE * (error * sample.features[feature] + L2 * weights[feature]);
        }
        weights[BIAS_INDEX] -= LEARNING_RATE * error;
      }
      // Afinidade de feedback é positiva por definição: avaliações sempre pesam na
      // recomendação, mesmo quando o L2 tenta reduzir esse peso.
      if (weights[FEEDBACK_INDEX] < 0.75) weights[FEEDBACK_INDEX] = 0.75;
    }
  }

  const scored = samples.map((sample) => ({
    label: sample.label,
    score: score(weights, sample.features),
  }));
  const correct = scored.filter(
    (sample) => (sample.score >= 0.5 ? 1 : 0) === sample.label,
  ).length;
  const accuracy = scored.length > 0 ? correct / scored.length : 0;
  const auc = aucScore(scored);
  const positives = samples.filter((sample) => sample.label === 1).length;

  return {
    version: 1,
    weights,
    trainedAt: new Date(),
    ordersUsed: context.orderCount,
    feedbackUsed: context.feedbackCount,
    samples: samples.length,
    positives,
    accuracy,
    auc,
  };
}

async function loadModel(): Promise<ModelData | null> {
  const row = await prisma.recommendationModel.findUnique({ where: { id: 'singleton' } });
  return row ? parseModel(row) : null;
}

async function saveModel(model: ModelData, version: number): Promise<ModelData> {
  const payload = {
    version,
    weights: JSON.stringify({ featureNames: [...FEATURE_NAMES, 'bias'], values: model.weights }),
    trainedAt: model.trainedAt,
    ordersUsed: model.ordersUsed,
    feedbackUsed: model.feedbackUsed,
    samples: model.samples,
    positives: model.positives,
    accuracy: model.accuracy,
    auc: model.auc,
  };
  await prisma.recommendationModel.upsert({
    where: { id: 'singleton' },
    create: { id: 'singleton', ...payload },
    update: payload,
  });
  return { ...model, version };
}

export async function ensureModel(force = false): Promise<ModelData> {
  if (queue) await queue;

  const run = async (): Promise<ModelData> => {
    const [existing, counts] = await Promise.all([loadModel(), currentCounts()]);
    if (
      !force &&
      existing &&
      existing.ordersUsed === counts.ordersUsed &&
      existing.feedbackUsed === counts.feedbackUsed
    ) {
      return existing;
    }
    const context = await loadContext();
    const trained = await train(context);
    return saveModel(trained, (existing?.version ?? 0) + 1);
  };

  const promise = run();
  queue = promise;
  try {
    return await promise;
  } finally {
    if (queue === promise) queue = null;
  }
}

function reasonFor(stats: UserStats, product: ProductRecord, context: TrainingContext): string {
  const topGenre = [...stats.genreCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topGenre && topGenre[0] === product.genre) {
    return `Você costuma jogar ${product.genre}`;
  }
  const platformCount = stats.platformCounts.get(product.platformId) ?? 0;
  if (stats.purchaseCount > 0 && platformCount / stats.purchaseCount >= 0.3) {
    return `Você compra bastante ${product.platformName}`;
  }
  if ((stats.feedbackProducts.get(product.id) ?? 0) > 0) {
    return 'Você avaliou esta sugestão como útil no chat';
  }
  if (
    stats.purchaseCount > 0 &&
    Math.abs(product.priceCents - stats.avgPriceCents) / Math.max(stats.avgPriceCents, 1) <= 0.25
  ) {
    return 'Dentro da faixa de preço que você costuma pagar';
  }
  if ((context.productUsers.get(product.id)?.size ?? 0) === 0) {
    return 'Novidade do catálogo alinhada ao seu perfil';
  }
  return 'Popular entre os clientes';
}

export async function recommendForUser(userId: string, limit = 5): Promise<{
  model: ModelData;
  profile: ProfileSummary;
  recommendations: Recommendation[];
}> {
  const model = await ensureModel();
  const context = await loadContext();
  const stats = buildStats(userId, context);

  const scored = context.products
    .filter((product) => product.stock > 0 && !stats.purchasedIds.has(product.id))
    .map((product) => ({
      product,
      raw: score(model.weights, featuresFor(stats, product, context)),
    }))
    .sort((left, right) => right.raw - left.raw);
  const ranked = scored.slice(0, limit);

  const maxRaw = scored[0]?.raw ?? 0;
  const minRaw = scored[scored.length - 1]?.raw ?? 0;
  const span = maxRaw - minRaw;
  const displayScore = (raw: number) =>
    span > 0.000001 ? Number((0.45 + (0.5 * (raw - minRaw)) / span).toFixed(4)) : 0.5;

  return {
    model,
    profile: profileFromStats(userId, stats, context),
    recommendations: ranked.map(({ product, raw }) => ({
      id: product.id,
      title: product.title,
      platformName: product.platformName,
      platformSlug: product.platformSlug,
      genre: product.genre,
      priceCents: product.priceCents,
      coverColor: product.coverColor,
      stock: product.stock,
      score: displayScore(raw),
      reason: reasonFor(stats, product, context),
    })),
  };
}

function profileFromStats(
  userId: string,
  stats: UserStats,
  context: TrainingContext,
): ProfileSummary {
  const platformNames = new Map(context.products.map((product) => [product.platformId, product.platformName]));
  const platforms = [...stats.platformCounts.entries()]
    .map(([platformId, count]) => ({ name: platformNames.get(platformId) ?? 'Plataforma', count }))
    .sort((left, right) => right.count - left.count);
  const genres = [...stats.genreCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((left, right) => right.count - left.count);

  const topTitles: string[] = [];
  for (const entry of [...stats.purchased].sort(
    (left, right) => right.createdAt.getTime() - left.createdAt.getTime(),
  )) {
    if (!topTitles.includes(entry.product.title)) topTitles.push(entry.product.title);
    if (topTitles.length === 5) break;
  }

  const feedbackRows = context.feedbackMessages.filter((entry) => entry.userId === userId);
  const useful = feedbackRows.filter((entry) => entry.positive).length;
  const notUseful = feedbackRows.length - useful;

  return {
    orders: new Set(stats.purchased.map((entry) => entry.orderId)).size,
    items: stats.purchaseCount,
    avgPriceCents: Math.round(stats.avgPriceCents),
    platforms,
    genres,
    topTitles,
    feedback: { useful, notUseful },
  };
}

export async function getProfile(userId: string): Promise<{
  profile: ProfileSummary;
  model: ModelData;
}> {
  const model = await ensureModel();
  const context = await loadContext();
  const stats = buildStats(userId, context);
  return { profile: profileFromStats(userId, stats, context), model };
}

export async function getModelInfo() {
  const model = await ensureModel();
  const counts = await currentCounts();
  return {
    version: model.version,
    trainedAt: model.trainedAt,
    ordersUsed: model.ordersUsed,
    feedbackUsed: model.feedbackUsed,
    samples: model.samples,
    positives: model.positives,
    accuracy: Number(model.accuracy.toFixed(4)),
    auc: Number(model.auc.toFixed(4)),
    featureNames: [...FEATURE_NAMES, 'bias'],
    weights: model.weights.map((value) => Number(value.toFixed(4))),
    pendingOrders: Math.max(0, counts.ordersUsed - model.ordersUsed),
    pendingFeedback: Math.max(0, counts.feedbackUsed - model.feedbackUsed),
  };
}
