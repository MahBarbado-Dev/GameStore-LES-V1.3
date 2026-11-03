import type { Prisma, PrismaClient } from '@prisma/client';
import { ApiError } from '../errors';

type ClientDb = PrismaClient | Prisma.TransactionClient;

type UniqueClientDb = {
  user: {
    findFirst(args: Prisma.UserFindFirstArgs): Promise<{ email: string; cpf: string | null } | null>;
  };
};

export const CLIENT_CODE_PREFIX = 'CLI-';

export function normalizeCpf(value: string): string {
  return value.replace(/\D/g, '');
}

export function isValidCpf(value: string): boolean {
  const cpf = normalizeCpf(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;

  const checkDigit = (length: number) => {
    let sum = 0;
    for (let index = 0; index < length; index += 1) {
      sum += Number(cpf[index]) * (length + 1 - index);
    }
    const digit = (sum * 10) % 11;
    return digit === 10 ? 0 : digit;
  };

  return checkDigit(9) === Number(cpf[9]) && checkDigit(10) === Number(cpf[10]);
}

export function formatPhone(user: {
  phoneType: string | null;
  phoneArea: string | null;
  phoneNumber: string | null;
}): string | null {
  if (!user.phoneArea || !user.phoneNumber) return null;
  const number =
    user.phoneNumber.length === 9
      ? `${user.phoneNumber.slice(0, 5)}-${user.phoneNumber.slice(5)}`
      : `${user.phoneNumber.slice(0, 4)}-${user.phoneNumber.slice(4)}`;
  return `(${user.phoneArea}) ${number}`;
}

export async function ensureUniqueClientFields(
  db: UniqueClientDb,
  email: string,
  cpf: string,
  ignoreId?: string,
) {
  const clash = await db.user.findFirst({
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

export async function nextClientCode(db: ClientDb): Promise<string> {
  const rows = await db.user.findMany({
    where: { code: { startsWith: CLIENT_CODE_PREFIX } },
    select: { code: true },
  });

  const highest = rows.reduce((max, row) => {
    const value = Number(row.code.slice(CLIENT_CODE_PREFIX.length));
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 0);

  return `${CLIENT_CODE_PREFIX}${String(highest + 1).padStart(4, '0')}`;
}

export function clientSnapshot(user: {
  code: string;
  name: string;
  email: string;
  cpf: string | null;
  gender: string | null;
  birthDate: Date | null;
  phoneType: string | null;
  phoneArea: string | null;
  phoneNumber: string | null;
  ranking: number;
  active: boolean;
  inactivatedAt: Date | null;
  inactivatedReason: string | null;
}) {
  return {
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
    active: user.active,
    inactivatedAt: user.inactivatedAt,
    inactivatedReason: user.inactivatedReason,
  };
}
