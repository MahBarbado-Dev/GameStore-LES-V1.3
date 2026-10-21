import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, formatBRL, formatDate } from '../api';
import { StatusBadge } from '../components/StatusBadge';
import type { Order } from '../types';

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const created = searchParams.get('created') === '1';

  useEffect(() => {
    api<{ order: Order }>(`/orders/${id}`)
      .then((data) => setOrder(data.order))
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar pedido.'));
  }, [id]);

  if (error) {
    return (
      <div className="empty-state">
        <h2>Pedido não encontrado</h2>
        <p className="muted">{error}</p>
        <Link to="/orders" className="btn btn--ghost">
          Voltar aos pedidos
        </Link>
      </div>
    );
  }

  if (!order) return <p className="muted">Carregando pedido…</p>;

  return (
    <section>
      {created && (
        <p className="alert alert--success" data-testid="order-success">
          Pedido realizado com sucesso! Guarde o número {order.number}.
        </p>
      )}

      <div className="page-heading">
        <div>
          <p className="eyebrow">Pedido</p>
          <h1 data-testid="order-number">{order.number}</h1>
          <p className="muted">Realizado em {formatDate(order.createdAt)}</p>
        </div>
        <div className="order-heading-actions">
          <StatusBadge status={order.status} />
          <Link to="/orders" className="btn btn--ghost">
            Meus pedidos
          </Link>
        </div>
      </div>

      {order.generatedCoupon && (
        <div className="alert alert--success" data-testid="exchange-coupon">
          Cupom de troca gerado: <strong>{order.generatedCoupon.code}</strong> no valor de{' '}
          <strong>{formatBRL(order.generatedCoupon.valueCents)}</strong>. Ele já está disponível no seu perfil.
        </div>
      )}

      <div className="order-detail-layout">
        <div className="checkout-column">
          <section className="panel">
            <h2>Itens</h2>
            <div className="order-items">
              {order.items.map((item) => (
                <div className="order-item" key={item.id}>
                  <div>
                    <strong>{item.title}</strong>
                    <span className="muted small">
                      {item.platformName} · {formatBRL(item.unitPriceCents)} por unidade
                    </span>
                  </div>
                  <span>{item.quantity}×</span>
                  <strong>{formatBRL(item.totalCents)}</strong>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <h2>Entrega</h2>
            <p>
              {order.address.streetType} {order.address.street}, {order.address.number}
              <br />
              {order.address.neighborhood} — {order.address.city}/{order.address.state}
              <br />
              CEP {order.address.zipCode} — {order.address.country}
            </p>
            {order.address.notes && <p className="muted small">Observações: {order.address.notes}</p>}
          </section>

          <section className="panel">
            <h2>Pagamento</h2>
            {order.coupons.length > 0 && (
              <div className="payment-block">
                <h3>Cupons utilizados</h3>
                {order.coupons.map((coupon) => (
                  <div className="summary-row" key={coupon.id}>
                    <span>
                      {coupon.code}{' '}
                      <span className={`tag ${coupon.type === 'TROCA' ? 'tag--green' : 'tag--blue'}`}>
                        {coupon.type === 'TROCA' ? 'Troca' : 'Promocional'}
                      </span>
                    </span>
                    <span>− {formatBRL(coupon.valueCents)}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="payment-block">
              <h3>Cartões</h3>
              {order.cardPayments.length === 0 ? (
                <p className="muted">Compra paga integralmente com cupons.</p>
              ) : (
                order.cardPayments.map((card) => (
                  <div className="summary-row" key={card.id}>
                    <span>
                      {card.brandName} •••• {card.last4}
                    </span>
                    <strong>{formatBRL(card.amountCents)}</strong>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        <aside className="summary-card">
          <h2>Resumo</h2>
          <div className="summary-row">
            <span>Subtotal</span>
            <span>{formatBRL(order.subtotalCents)}</span>
          </div>
          <div className="summary-row">
            <span>Frete</span>
            <span>{formatBRL(order.shippingCents)}</span>
          </div>
          <div className="summary-row">
            <span>Cupons</span>
            <span>− {formatBRL(order.couponAppliedCents)}</span>
          </div>
          <div className="summary-row summary-row--total">
            <span>Total</span>
            <strong data-testid="order-total">
              {formatBRL(order.totalCents - order.couponAppliedCents)}
            </strong>
          </div>
          <div className="summary-row">
            <span>Status</span>
            <StatusBadge status={order.status} />
          </div>
          <p className="muted small">
            O pagamento será validado pela operadora antes do envio. Baixa de estoque e transporte
            entram nas próximas etapas.
          </p>
        </aside>
      </div>
    </section>
  );
}
