import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatBRL } from '../api';
import { useCart } from '../CartContext';
import { CART_EXPIRED_NOTICE } from '../cartReservation';
import { Cover } from '../components/Cover';
import { TrashIcon } from '../components/Icons';
import { ReservationNotice } from '../components/ReservationNotice';

export function CartPage() {
  const { cart, refresh, updateItem, removeItem } = useCart();
  const navigate = useNavigate();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expiredNotice, setExpiredNotice] = useState(false);

  useEffect(() => {
    refresh()
      .then((data) => {
        if (data.expired) setExpiredNotice(true);
      })
      .catch(() => setError('Não foi possível carregar o carrinho.'));
  }, []);

  async function handleExpire() {
    setExpiredNotice(true);
    setError(null);
    await refresh().catch(() => undefined);
  }

  async function handleQuantity(productId: string, quantity: number) {
    setBusyKey(productId);
    setError(null);
    try {
      await updateItem(productId, quantity);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar a quantidade.');
      await refresh().catch(() => undefined);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRemove(productId: string) {
    setBusyKey(productId);
    setError(null);
    try {
      await removeItem(productId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível remover o item.');
      await refresh().catch(() => undefined);
    } finally {
      setBusyKey(null);
    }
  }

  if (!cart) {
    return <p className="muted">Carregando carrinho…</p>;
  }

  if (cart.items.length === 0) {
    return (
      <section>
        <div className="page-heading">
          <h1>Carrinho</h1>
        </div>
        <div className="empty-state" data-testid="cart-empty">
          {expiredNotice ? (
            <>
              <h2>Reserva expirada</h2>
              <p className="alert alert--warning" data-testid="cart-expired">
                {CART_EXPIRED_NOTICE}
              </p>
            </>
          ) : (
            <h2>Seu carrinho está vazio</h2>
          )}
          <p className="muted">Explore os destaques da semana e adicione seus jogos favoritos.</p>
          <Link className="btn btn--primary" to="/">
            Ver catálogo
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <h1>Carrinho</h1>
          <p className="muted">{cart.itemCount} item(ns) selecionado(s)</p>
        </div>
        <Link to="/" className="btn btn--ghost">
          Continuar comprando
        </Link>
      </div>

      {error && (
        <p className="alert alert--error" data-testid="cart-error">
          {error}
        </p>
      )}
      {cart.hasIssues && (
        <p className="alert alert--warning">
          Há itens com estoque insuficiente. Ajuste as quantidades antes de finalizar.
        </p>
      )}

      <div className="cart-layout">
        <div className="cart-list">
          {cart.items.map((item) => (
            <article className="cart-item" key={item.id} data-testid="cart-item">
              <Cover
                title={item.title}
                platform={item.platformName}
                color={item.coverColor}
                image={item.coverImage}
                size="thumb"
              />
              <div className="cart-item__info">
                <span className="eyebrow">{item.platformName}</span>
                <h3>{item.title}</h3>
                <p className="muted">{formatBRL(item.priceCents)} por unidade</p>
                {item.exceedsStock && <p className="text-danger">Estoque disponível: {item.stock}</p>}
              </div>
              <div className="stepper" aria-label={`Quantidade de ${item.title}`}>
                <button
                  type="button"
                  onClick={() => handleQuantity(item.productId, item.quantity - 1)}
                  disabled={item.quantity <= 1 || busyKey === item.productId}
                  aria-label="Diminuir quantidade"
                  data-testid="cart-qty-minus"
                >
                  −
                </button>
                <span data-testid="cart-qty">{item.quantity}</span>
                <button
                  type="button"
                  onClick={() => handleQuantity(item.productId, item.quantity + 1)}
                  disabled={item.quantity >= item.stock || busyKey === item.productId}
                  aria-label="Aumentar quantidade"
                  data-testid="cart-qty-plus"
                >
                  +
                </button>
              </div>
              <strong className="cart-item__total" data-testid="cart-line-total">
                {formatBRL(item.lineTotalCents)}
              </strong>
              <button
                type="button"
                className="icon-button icon-button--danger"
                onClick={() => handleRemove(item.productId)}
                disabled={busyKey === item.productId}
                aria-label={`Remover ${item.title}`}
                data-testid="remove-item"
              >
                <TrashIcon />
              </button>
            </article>
          ))}
        </div>

        <aside className="summary-card">
          <h2>Resumo</h2>
          <ReservationNotice expiresAt={cart.expiresAt} onExpire={handleExpire} />
          <div className="summary-row">
            <span>Subtotal</span>
            <strong data-testid="cart-subtotal">{formatBRL(cart.subtotalCents)}</strong>
          </div>
          <div className="summary-row">
            <span>Frete</span>
            <span className="muted">Calculado no checkout</span>
          </div>
          <div className="summary-row summary-row--total">
            <span>Total parcial</span>
            <strong>{formatBRL(cart.subtotalCents)}</strong>
          </div>
          <button
            type="button"
            className="btn btn--primary btn--block"
            onClick={() => navigate('/checkout')}
            disabled={cart.hasIssues}
            data-testid="go-checkout"
          >
            Ir para o checkout
          </button>
          <p className="muted small">Você escolhe o endereço e a forma de pagamento na próxima etapa.</p>
        </aside>
      </div>
    </section>
  );
}
