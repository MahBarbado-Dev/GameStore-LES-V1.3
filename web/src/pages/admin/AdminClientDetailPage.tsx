import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api, ApiClientError, formatBRL, formatDate } from '../../api';
import {
  ADDRESS_TYPE_LABELS,
  ADDRESS_TYPE_TAG_CLASS,
  AUDIT_ACTION_LABELS,
  formatAddressLine,
  formatCpf,
  formatDateOnly,
  formatPhone,
} from '../../adminUtils';
import { StatusBadge } from '../../components/StatusBadge';
import type { AddressType, AdminClientDetail } from '../../types';

function describeError(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    if (error.details && error.details.length > 0) {
      return `${error.message} ${error.details.map((detail) => detail.message).join(' ')}`;
    }
    return error.message;
  }
  return error instanceof Error ? error.message : fallback;
}

export function AdminClientDetailPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const createdState = location.state as { created?: boolean; code?: string } | null;

  const [client, setClient] = useState<AdminClientDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    createdState?.created ? `Cliente ${createdState.code ?? ''} cadastrado com sucesso.` : null,
  );
  const [actionError, setActionError] = useState<string | null>(null);

  const [showInactivate, setShowInactivate] = useState(false);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api<{ client: AdminClientDetail }>(`/admin/clients/${id}`);
      setClient(data.client);
      setLoadError(null);
    } catch (error) {
      setLoadError(describeError(error, 'Não foi possível carregar o cliente.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  async function inactivateClient(event: FormEvent) {
    event.preventDefault();
    setActionError(null);
    setNotice(null);
    try {
      await api(`/admin/clients/${id}/inactivate`, {
        method: 'PATCH',
        body: reason.trim() ? { reason: reason.trim() } : {},
      });
      setShowInactivate(false);
      setReason('');
      setNotice('Cliente inativado. O acesso ao sistema está bloqueado e o histórico foi preservado.');
      await load();
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível inativar o cliente.'));
    }
  }

  async function reactivateClient() {
    setActionError(null);
    setNotice(null);
    try {
      await api(`/admin/clients/${id}/reactivate`, { method: 'PATCH' });
      setNotice('Cliente reativado. O acesso ao sistema foi restabelecido.');
      await load();
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível reativar o cliente.'));
    }
  }

  if (loading) return <p className="muted">Carregando cliente…</p>;
  if (loadError) return <p className="alert alert--error">{loadError}</p>;
  if (!client) return <p className="alert alert--error">Cliente não encontrado.</p>;

  const orderedAddresses = [...client.addresses].sort((a, b) => {
    const order: Record<AddressType, number> = { RESIDENCIAL: 0, COBRANCA: 1, ENTREGA: 2 };
    return order[a.type] - order[b.type];
  });

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Administração · Clientes</p>
          <h1 data-testid="client-detail-name">
            {client.name}{' '}
            <span className={`tag ${client.active ? 'tag--green' : 'tag--red'}`}>
              {client.active ? 'Ativo' : 'Inativo'}
            </span>
          </h1>
          <p className="muted">
            {client.code} · Cadastrado em {formatDate(client.createdAt)}
          </p>
        </div>
        <div className="admin-heading-actions">
          <Link to="/admin/clientes" className="btn btn--ghost">
            Voltar à lista
          </Link>
          {client.active ? (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setShowInactivate((current) => !current);
                setActionError(null);
              }}
              data-testid="client-inactivate"
            >
              Inativar cliente
            </button>
          ) : (
            <button
              type="button"
              className="btn btn--primary"
              onClick={reactivateClient}
              data-testid="client-reactivate"
            >
              Reativar cliente
            </button>
          )}
        </div>
      </div>

      {notice && (
        <p className="alert alert--success" data-testid="client-notice">
          {notice}
        </p>
      )}
      {actionError && (
        <p className="alert alert--error" data-testid="client-action-error">
          {actionError}
        </p>
      )}

      {!client.active && (
        <p className="alert alert--warning" data-testid="client-inactive-alert">
          Cliente inativo desde {formatDate(client.inactivatedAt ?? client.createdAt)}.
          {client.inactivatedReason ? ` Motivo: ${client.inactivatedReason}` : ' Nenhum motivo informado.'} O
          histórico de pedidos foi preservado.
        </p>
      )}

      {showInactivate && client.active && (
        <form className="panel admin-inline-form" onSubmit={inactivateClient} data-testid="client-inactivate-form">
          <h2>Inativar cliente</h2>
          <p className="muted small">
            A inativação bloqueia o login e preserva todo o histórico. Não existe exclusão de
            clientes; use a inativação para encerrar o acesso.
          </p>
          <label className="field">
            <span>Motivo (opcional)</span>
            <input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={200}
              placeholder="Ex.: solicitação do cliente"
              data-testid="client-inactivate-reason"
            />
          </label>
          <div className="admin-form__actions">
            <button type="button" className="btn btn--ghost" onClick={() => setShowInactivate(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn--danger" data-testid="client-inactivate-confirm">
              Confirmar inativação
            </button>
          </div>
        </form>
      )}

      <div className="admin-stats">
        <div className="admin-stat">
          <span className="muted small">Pedidos</span>
          <strong>{client.stats.orderCount}</strong>
        </div>
        <div className="admin-stat">
          <span className="muted small">Total gasto</span>
          <strong>{formatBRL(client.stats.totalSpentCents)}</strong>
        </div>
        <div className="admin-stat">
          <span className="muted small">Cupons disponíveis</span>
          <strong>{client.stats.availableCoupons}</strong>
        </div>
        <div className="admin-stat">
          <span className="muted small">Ranking</span>
          <strong>{client.ranking}</strong>
        </div>
      </div>

      <section className="panel admin-section">
        <header className="panel__header">
          <div>
            <h2>Dados pessoais</h2>
            <p className="muted small">
              Consulta administrativa. Alterações de dados, endereços e cartões são feitas pelo
              próprio cliente em “Meu perfil”.
            </p>
          </div>
        </header>
        <dl className="admin-definition-list">
          <div>
            <dt>Código</dt>
            <dd>{client.code}</dd>
          </div>
          <div>
            <dt>E-mail</dt>
            <dd>{client.email}</dd>
          </div>
          <div>
            <dt>CPF</dt>
            <dd>{formatCpf(client.cpf)}</dd>
          </div>
          <div>
            <dt>Gênero</dt>
            <dd>{client.gender ?? '—'}</dd>
          </div>
          <div>
            <dt>Data de nascimento</dt>
            <dd>{formatDateOnly(client.birthDate)}</dd>
          </div>
          <div>
            <dt>Telefone</dt>
            <dd>
              {formatPhone(client.phoneArea, client.phoneNumber)}
              {client.phoneType ? ` (${client.phoneType})` : ''}
            </dd>
          </div>
          <div>
            <dt>Ranking</dt>
            <dd>{client.ranking}</dd>
          </div>
        </dl>
      </section>

      <section className="panel admin-section">
        <header className="panel__header">
          <div>
            <h2>Endereços</h2>
            <p className="muted small">
              O cliente mantém ao menos um endereço residencial, de cobrança e de entrega.
            </p>
          </div>
        </header>

        {orderedAddresses.length === 0 ? (
          <p className="muted">Nenhum endereço cadastrado.</p>
        ) : (
          <ul className="plain-list">
            {orderedAddresses.map((address) => (
              <li className="admin-item" key={address.id} data-testid="admin-address">
                <div className="admin-item__body">
                  <div className="admin-item__title">
                    <strong>{address.label}</strong>
                    <span className={`tag ${ADDRESS_TYPE_TAG_CLASS[address.type]}`}>
                      {ADDRESS_TYPE_LABELS[address.type]}
                    </span>
                  </div>
                  <span className="muted small">{formatAddressLine(address)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel admin-section">
        <header className="panel__header">
          <div>
            <h2>Cartões de crédito</h2>
            <p className="muted small">Somente bandeira, nome impresso, identificação e últimos 4 dígitos.</p>
          </div>
        </header>

        {client.cards.length === 0 ? (
          <p className="muted">Nenhum cartão cadastrado.</p>
        ) : (
          <ul className="plain-list">
            {client.cards.map((card) => (
              <li className="admin-item" key={card.id} data-testid="admin-card">
                <div className="admin-item__body">
                  <div className="admin-item__title">
                    <strong>
                      {card.brandName} •••• {card.last4}
                    </strong>
                    {card.preferred && <span className="tag tag--green">Preferido</span>}
                  </div>
                  <span className="muted small">
                    {card.label} · {card.printedName}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel admin-section">
        <header className="panel__header">
          <div>
            <h2>Histórico de compras</h2>
            <p className="muted small">Pedidos vinculados ao cliente, preservados na inativação.</p>
          </div>
        </header>
        {client.orders.length === 0 ? (
          <p className="muted">Nenhum pedido realizado.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Data</th>
                  <th>Itens</th>
                  <th>Situação</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {client.orders.map((order) => (
                  <tr key={order.id} data-testid="admin-order">
                    <td>
                      <strong>{order.number}</strong>
                    </td>
                    <td>{formatDate(order.createdAt)}</td>
                    <td>
                      <span className="muted small">
                        {order.itemCount} item(ns) · {order.titles.join(', ')}
                      </span>
                    </td>
                    <td>
                      <StatusBadge status={order.status} />
                    </td>
                    <td>{formatBRL(order.totalCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel admin-section">
        <header className="panel__header">
          <div>
            <h2>Cupons</h2>
            <p className="muted small">Cupons de troca e promoções geradas para o cliente.</p>
          </div>
        </header>
        {client.coupons.length === 0 ? (
          <p className="muted">Nenhum cupom vinculado.</p>
        ) : (
          <ul className="plain-list">
            {client.coupons.map((coupon) => (
              <li className="admin-item" key={coupon.id} data-testid="admin-coupon">
                <div className="admin-item__body">
                  <div className="admin-item__title">
                    <strong>{coupon.code}</strong>
                    <span className={`tag ${coupon.type === 'TROCA' ? 'tag--green' : 'tag--blue'}`}>
                      {coupon.type === 'TROCA' ? 'Troca' : 'Promocional'}
                    </span>
                    <span className={`tag ${coupon.status === 'DISPONIVEL' ? 'tag--green' : 'tag--red'}`}>
                      {coupon.status}
                    </span>
                  </div>
                  <span className="muted small">
                    {formatBRL(coupon.valueCents)} · emitido em {formatDate(coupon.createdAt)}
                    {coupon.expiresAt ? ` · expira em ${formatDateOnly(coupon.expiresAt)}` : ''}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel admin-section">
        <header className="panel__header">
          <div>
            <h2>Histórico de auditoria</h2>
            <p className="muted small">Últimas 20 operações registradas para este cliente.</p>
          </div>
        </header>
        {client.auditLogs.length === 0 ? (
          <p className="muted">Nenhuma operação registrada.</p>
        ) : (
          <ul className="admin-timeline">
            {client.auditLogs.map((log) => (
              <li key={log.id} data-testid="admin-audit">
                <div className="admin-timeline__head">
                  <strong>{AUDIT_ACTION_LABELS[log.action] ?? log.action}</strong>
                  <span className="muted small">{formatDate(log.createdAt)}</span>
                </div>
                <span className="muted small">Por {log.actorName}</span>
                {(log.before !== null || log.after !== null) && (
                  <details className="admin-audit-details">
                    <summary>Ver antes/depois</summary>
                    {log.before !== null && (
                      <pre>Antes: {JSON.stringify(log.before, null, 2)}</pre>
                    )}
                    {log.after !== null && (
                      <pre>Depois: {JSON.stringify(log.after, null, 2)}</pre>
                    )}
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
