import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, formatBRL } from '../api';
import { useCart } from '../CartContext';
import { Cover } from '../components/Cover';
import { SearchIcon } from '../components/Icons';
import type { Platform, Product } from '../types';

type ToastState = { message: string; type: 'success' | 'error' } | null;

export function Catalog() {
  const { addItem } = useCart();
  const [products, setProducts] = useState<Product[]>([]);
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const platformSlug = searchParams.get('platform');
  const query = searchParams.get('q') ?? '';

  async function loadCatalog() {
    const [productData, platformData] = await Promise.all([
      api<{ products: Product[] }>('/catalog/products'),
      api<{ platforms: Platform[] }>('/catalog/platforms'),
    ]);
    setProducts(productData.products);
    setPlatforms(platformData.platforms);
  }

  useEffect(() => {
    loadCatalog()
      .catch(() => showToast('Não foi possível carregar o catálogo.', 'error'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setSearch(query);
  }, [query]);

  function showToast(message: string, type: 'success' | 'error') {
    window.clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams(searchParams);
    if (search.trim()) params.set('q', search.trim());
    else params.delete('q');
    setSearchParams(params);
  }

  function quantityOf(product: Product) {
    return Math.min(quantities[product.id] ?? 1, Math.max(product.stock, 1));
  }

  function changeQuantity(product: Product, delta: number) {
    setQuantities((current) => {
      const value = Math.min(product.stock, Math.max(1, (current[product.id] ?? 1) + delta));
      return { ...current, [product.id]: value };
    });
  }

  async function handleAdd(product: Product) {
    setBusyId(product.id);
    try {
      await addItem(product.id, quantityOf(product));
      setQuantities((current) => ({ ...current, [product.id]: 1 }));
      showToast(`"${product.title}" adicionado ao carrinho.`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível adicionar ao carrinho.', 'error');
    } finally {
      setBusyId(null);
      loadCatalog().catch(() => undefined);
    }
  }

  const filtered = products.filter((product) => {
    if (platformSlug && product.platformSlug !== platformSlug) return false;
    if (query && !product.title.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });

  const activePlatform = platforms.find((platform) => platform.slug === platformSlug);
  const heading = activePlatform ? activePlatform.name : 'Destaques da Semana';

  return (
    <section>
      <div className="page-heading">
        <div>
          <h1 data-testid="catalog-title">{heading}</h1>
          <p className="muted">
            {filtered.length} {filtered.length === 1 ? 'jogo encontrado' : 'jogos encontrados'}
            {query && ` para "${query}"`}
          </p>
        </div>
        <form className="search-box" onSubmit={handleSearch} role="search">
          <SearchIcon size={18} />
          <input
            type="search"
            placeholder="Buscar jogo…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Buscar jogo"
            data-testid="search-input"
          />
          <button type="submit" className="btn btn--ghost btn--sm">
            Buscar
          </button>
        </form>
      </div>

      {loading ? (
        <p className="muted">Carregando catálogo…</p>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <h2>Nenhum jogo encontrado</h2>
          <p className="muted">Tente outra plataforma ou ajuste a busca.</p>
        </div>
      ) : (
        <div className="product-grid">
          {filtered.map((product) => {
            const available = product.stock > 0;
            const quantity = quantityOf(product);
            return (
              <article className="product-card" key={product.id} data-testid={`product-${product.code}`}>
                <Cover
                  title={product.title}
                  platform={product.platformName}
                  color={product.coverColor}
                  image={product.coverImage}
                />
                <div className="product-card__body">
                  <span className="eyebrow">{product.platformName}</span>
                  <h3>{product.title}</h3>
                  <p className={available ? 'stock' : 'stock stock--off'}>
                    {available ? `Em estoque: ${product.stock}` : 'Sem estoque'}
                  </p>
                  <p className="price" data-testid="product-price">
                    {formatBRL(product.priceCents)}
                  </p>

                  {available ? (
                    <div className="product-card__actions">
                      <div className="stepper" aria-label={`Quantidade de ${product.title}`}>
                        <button
                          type="button"
                          onClick={() => changeQuantity(product, -1)}
                          disabled={quantity <= 1}
                          aria-label="Diminuir quantidade"
                          data-testid="qty-minus"
                        >
                          −
                        </button>
                        <span data-testid="qty-value">{quantity}</span>
                        <button
                          type="button"
                          onClick={() => changeQuantity(product, 1)}
                          disabled={quantity >= product.stock}
                          aria-label="Aumentar quantidade"
                          data-testid="qty-plus"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => handleAdd(product)}
                        disabled={busyId === product.id}
                        data-testid="add-to-cart"
                      >
                        {busyId === product.id ? 'Adicionando…' : 'Adicionar'}
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="btn btn--disabled btn--block" disabled>
                      Indisponível
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {toast && (
        <div className={`toast toast--${toast.type}`} role="status" data-testid="toast">
          {toast.message}
        </div>
      )}
    </section>
  );
}
