import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import { formatCpf, formatPhone } from '../../adminUtils';
import { SearchIcon } from '../../components/Icons';
import type { AdminClientSummary } from '../../types';

type StatusFilter = 'TODOS' | 'ATIVOS' | 'INATIVOS';
type SortOption = 'nome' | 'recentes' | 'ranking';

export function AdminClientsPage() {
  const [clients, setClients] = useState<AdminClientSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<StatusFilter>('TODOS');
  const [sort, setSort] = useState<SortOption>('nome');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(
      () => {
        setLoading(true);
        setError(null);
        const params = new URLSearchParams({ q, status, sort });
        api<{ total: number; clients: AdminClientSummary[] }>(`/admin/clients?${params.toString()}`)
          .then((data) => {
            if (cancelled) return;
            setClients(data.clients);
            setTotal(data.total);
          })
          .catch((err) => {
            if (!cancelled) {
              setError(err instanceof Error ? err.message : 'Erro ao carregar clientes.');
            }
          })
          .finally(() => {
            if (!cancelled) setLoading(false);
          });
      },
      q ? 250 : 0,
    );

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [q, status, sort]);

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Administração</p>
          <h1>Clientes</h1>
          <p className="muted">Cadastre, consulte e ative ou inative os clientes da GameStore.</p>
        </div>
        <Link to="/admin/clientes/novo" className="btn btn--primary" data-testid="new-client-link">
          Novo cliente
        </Link>
      </div>

      <section className="panel">
        <div className="admin-filters">
          <div className="search-box">
            <SearchIcon size={17} />
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Buscar por nome, código, e-mail, CPF ou telefone"
              aria-label="Buscar clientes"
              data-testid="client-search"
            />
          </div>

          <label className="field field--compact">
            <span>Situação</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as StatusFilter)}
              data-testid="client-status-filter"
            >
              <option value="TODOS">Todos</option>
              <option value="ATIVOS">Ativos</option>
              <option value="INATIVOS">Inativos</option>
            </select>
          </label>

          <label className="field field--compact">
            <span>Ordenar por</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortOption)}
              data-testid="client-sort"
            >
              <option value="nome">Nome (A-Z)</option>
              <option value="recentes">Mais recentes</option>
              <option value="ranking">Maior ranking</option>
            </select>
          </label>
        </div>

        <p className="muted small admin-results" data-testid="admin-clients-count">
          {loading ? 'Carregando…' : `${total} cliente(s) encontrado(s)`}
        </p>

        {error && <p className="alert alert--error">{error}</p>}

        {!loading && !error && clients.length === 0 && (
          <div className="empty-state" data-testid="admin-clients-empty">
            <h2>Nenhum cliente encontrado</h2>
            <p className="muted">Ajuste a busca ou os filtros, ou cadastre um novo cliente.</p>
          </div>
        )}

        {clients.length > 0 && (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>CPF</th>
                  <th>Contato</th>
                  <th>Entrega</th>
                  <th>Pedidos</th>
                  <th>Ranking</th>
                  <th>Situação</th>
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {clients.map((client) => (
                  <tr key={client.id} data-testid="admin-client-row">
                    <td>
                      <Link to={`/admin/clientes/${client.id}`} className="admin-client-link">
                        <strong>{client.name}</strong>
                        <span className="muted small">
                          {client.code} · {client.email}
                        </span>
                      </Link>
                    </td>
                    <td>{formatCpf(client.cpf)}</td>
                    <td>{formatPhone(client.phoneArea, client.phoneNumber)}</td>
                    <td>{client.city ? `${client.city}/${client.state}` : <span className="muted">—</span>}</td>
                    <td>{client.orderCount}</td>
                    <td>{client.ranking}</td>
                    <td>
                      <span
                        className={`tag ${client.active ? 'tag--green' : 'tag--red'}`}
                        title={!client.active ? client.inactivatedReason ?? undefined : undefined}
                      >
                        {client.active ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="admin-table__actions">
                      <Link
                        to={`/admin/clientes/${client.id}`}
                        className="btn btn--ghost btn--sm"
                        data-testid="admin-client-open"
                      >
                        Detalhes
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}
