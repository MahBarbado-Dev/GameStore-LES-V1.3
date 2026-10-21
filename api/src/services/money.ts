// Critério de frete adotado (o DRS não define fórmula):
// taxa fixa por região do estado de entrega + R$ 2,50 por item.
const REGION_BASE_CENTS: Record<string, number> = {
  SP: 990,
  RJ: 990,
  MG: 990,
  ES: 990,
  PR: 1290,
  SC: 1290,
  RS: 1290,
  DF: 1590,
  GO: 1590,
  MT: 1590,
  MS: 1590,
  BA: 1890,
  SE: 1890,
  AL: 1890,
  PE: 1890,
  PB: 1890,
  RN: 1890,
  CE: 1890,
  PI: 1890,
  MA: 1890,
  AM: 2290,
  PA: 2290,
  AC: 2290,
  AP: 2290,
  RO: 2290,
  RR: 2290,
  TO: 2290,
};

export const PER_ITEM_CENTS = 250;

export function isValidState(state: string): boolean {
  return Object.prototype.hasOwnProperty.call(REGION_BASE_CENTS, state);
}

export function shippingCentsFor(state: string, itemCount: number): number {
  const base = REGION_BASE_CENTS[state];
  if (base === undefined) throw new Error(`UF inválida: ${state}`);
  return base + PER_ITEM_CENTS * itemCount;
}

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
