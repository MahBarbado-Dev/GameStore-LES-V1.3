import { existsSync } from 'node:fs';
import path from 'node:path';

const LOCAL_PREFIX = '/covers/';
const EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.avif'];

let cachedDir: string | null = null;

function coversDir(): string {
  if (cachedDir) return cachedDir;

  let dir = process.cwd();
  for (let depth = 0; depth < 5; depth += 1) {
    const candidate = path.join(dir, 'web', 'public', 'covers');
    if (existsSync(candidate)) {
      cachedDir = candidate;
      return candidate;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  cachedDir = path.join(process.cwd(), 'web', 'public', 'covers');
  return cachedDir;
}

/**
 * Resolve a capa do produto.
 * - URLs externas e data URLs passam direto (o fallback visual cuida de erros).
 * - Caminhos em /covers procuram o arquivo com qualquer extensão suportada.
 * - Se o arquivo local não existir, devolve null para a capa colorida aparecer.
 */
export function resolveCoverImage(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/^(https?:\/\/|data:|blob:)/i.test(value)) return value;
  if (!value.startsWith(LOCAL_PREFIX)) return value;

  const parsed = path.parse(value);
  const extensions = [parsed.ext.toLowerCase(), ...EXTENSIONS].filter(
    (extension, index, list) => extension && list.indexOf(extension) === index,
  );

  for (const extension of extensions) {
    if (existsSync(path.join(coversDir(), `${parsed.name}${extension}`))) {
      return `${LOCAL_PREFIX}${parsed.name}${extension}`;
    }
  }

  return null;
}
