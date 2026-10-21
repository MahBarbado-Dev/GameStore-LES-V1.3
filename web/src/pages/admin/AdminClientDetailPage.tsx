import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, ApiClientError, formatBRL, formatDate } from '../../api';
import {
  ADDRESS_TYPE_LABELS,
  ADDRESS_TYPE_OPTIONS,
  ADDRESS_TYPE_TAG_CLASS,
  AUDIT_ACTION_LABELS,
  digitsOnly,
  formatAddressLine,
  formatCpf,
  formatDateOnly,
  formatPhone,
  GENDERS,
  PHONE_TYPES,
} from '../../adminUtils';
import { AddressFields, emptyAddressForm, type AddressFormValue } from '../../components/AddressFields';
import { StatusBadge } from '../../components/StatusBadge';
import type { AddressType, AdminClientDetail } from '../../types';

type Brand = { id: string; name: string };

type PersonalForm = {
  name: string;
  email: string;
  cpf: string;
  gender: string;
  birthDate: string;
  phoneType: string;
  phoneArea: string;
  phoneNumber: string;
  ranking: string;
};

type AddressEditor = {
  id: string | null;
  label: string;
  type: AddressType;
  value: AddressFormValue;
};

type CardDraft = {
  brandId: string;
  number: string;
  printedName: string;
  securityCode: string;
  label: string;
  preferred: boolean;
};

const emptyCard: CardDraft = {
  brandId: '',
  number: '',
  printedName: '',
  securityCode: '',
  label: '',
  preferred: false,
};

function personalFromClient(client: AdminClientDetail): PersonalForm {
  return {
    name: client.name,
    email: client.email,
    cpf: client.cpf ?? '',
    gender: client.gender ?? '',
    birthDate: client.birthDate ? client.birthDate.slice(0, 10) : '',
    phoneType: client.phoneType ?? 'Celular',
    phoneArea: client.phoneArea ?? '',
    phoneNumber: client.phoneNumber ?? '',
    ranking: String(client.ranking),
  };
}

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
  const navigate = useNavigate();
  const location = useLocation();
  const createdState = location.state as { created?: boolean; code?: string } | null;

  const [client, setClient] = useState<AdminClientDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    createdState?.created ? `Cliente ${createdState.code ?? ''} cadastrado com sucesso.` : null,
  );
  const [actionError, setActionError] = useState<string | null>(null);

  const [personal, setPersonal] = useState<PersonalForm | null>(null);
  const [editingPersonal, setEditingPersonal] = useState(false);

  const [addressEditor, setAddressEditor] = useState<AddressEditor | null>(null);
  const [cardFormOpen, setCardFormOpen] = useState(false);
  const [cardDraft, setCardDraft] = useState<CardDraft>(emptyCard);
  const [brands, setBrands] = useState<Brand[]>([]);

  const [passwordForm, setPasswordForm] = useState({ password: '', confirmPassword: '' });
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

  useEffect(() => {
    api<{ brands: Brand[] }>('/admin/clients/options')
      .then((data) => setBrands(data.brands))
      .catch(() => setBrands([]));
  }, []);

  function startEditingPersonal() {
    if (!client) return;
    setPersonal(personalFromClient(client));
    setEditingPersonal(true);
    setActionError(null);
  }

  async function savePersonal(event: FormEvent) {
    event.preventDefault();
    if (!personal) return;
    setActionError(null);
    setNotice(null);

    const ranking = Number.parseInt(personal.ranking, 10);
    if (!Number.isInteger(ranking) || ranking < 0) {
      setActionError('Ranking deve ser um número inteiro maior ou igual a zero.');
      return;
    }

    try {
      await api(`/admin/clients/${id}`, {
        method: 'PUT',
        body: {
          ...personal,
          cpf: digitsOnly(personal.cpf),
          phoneArea: digitsOnly(personal.phoneArea),
          phoneNumber: digitsOnly(personal.phoneNumber),
          ranking,
        },
      });
      setEditingPersonal(false);
      setNotice('Dados cadastrais atualizados com sucesso.');
      await load();
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível atualizar o cliente.'));
    }
  }

  async function resetPassword(event: FormEvent) {
    event.preventDefault();
    setActionError(null);
    setNotice(null);
    if (passwordForm.password !== passwordForm.confirmPassword) {
      setActionError('A confirmação da nova senha não confere.');
      return;
    }
    try {
      await api(`/admin/clients/${id}/password`, {
        method: 'POST',
        body: passwordForm,
      });
      setPasswordForm({ password: '', confirmPassword: '' });
      setNotice('Senha redefinida. O cliente já pode entrar com a nova senha.');
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível redefinir a senha.'));
    }
  }

  function openNewAddress() {
    setAddressEditor({
      id: null,
      label: '',
      type: 'ENTREGA',
      value: emptyAddressForm(),
    });
    setActionError(null);
  }

  function openAddressEdit(addressId: string) {
    if (!client) return;
    const address = client.addresses.find((item) => item.id === addressId);
    if (!address) return;
    setAddressEditor({
      id: address.id,
      label: address.label,
      type: address.type,
      value: {
        residenceType: address.residenceType,
        streetType: address.streetType,
        street: address.street,
        number: address.number,
        neighborhood: address.neighborhood,
        zipCode: address.zipCode,
        city: address.city,
        state: address.state,
        country: address.country,
        notes: address.notes ?? '',
      },
    });
    setActionError(null);
  }

  async function saveAddress(event: FormEvent) {
    event.preventDefault();
    if (!addressEditor) return;
    setActionError(null);
    setNotice(null);

    const body = {
      label: addressEditor.label.trim(),
      type: addressEditor.type,
      ...addressEditor.value,
    };

    try {
      if (addressEditor.id) {
        await api(`/admin/clients/${id}/addresses/${addressEditor.id}`, { method: 'PUT', body });
        setNotice('Endereço atualizado com sucesso.');
      } else {
        await api(`/admin/clients/${id}/addresses`, { method: 'POST', body });
        setNotice('Endereço adicionado com sucesso.');
      }
      setAddressEditor(null);
      await load();
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível salvar o endereço.'));
    }
  }

  async function removeAddress(addressId: string, label: string) {
    if (!window.confirm(`Remover o endereço "${label}" deste cliente?`)) return;
    setActionError(null);
    setNotice(null);
    try {
      await api(`/admin/clients/${id}/addresses/${addressId}`, { method: 'DELETE' });
      setNotice('Endereço removido.');
      await load();
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível remover o endereço.'));
    }
  }

  function openCardForm() {
    setCardDraft({ ...emptyCard, preferred: (client?.cards.length ?? 0) === 0 });
    setCardFormOpen(true);
    setActionError(null);
  }

  async function saveCard(event: FormEvent) {
    event.preventDefault();
    setActionError(null);
    setNotice(null);
    try {
      await api(`/admin/clients/${id}/cards`, {
        method: 'POST',
        body: {
          ...cardDraft,
          number: digitsOnly(cardDraft.number),
          label: cardDraft.label.trim() || undefined,
        },
      });
      setCardFormOpen(false);
      setCardDraft(emptyCard);
      setNotice('Cartão adicionado com sucesso.');
      await load();
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível adicionar o cartão.'));
    }
  }

  async function setPreferredCard(cardId: string) {
    setActionError(null);
    setNotice(null);
    try {
      await api(`/admin/clients/${id}/cards/${cardId}`, {
        method: 'PATCH',
        body: { preferred: true },
      });
      setNotice('Cartão preferido atualizado.');
      await load();
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível atualizar o cartão.'));
    }
  }

  async function removeCard(cardId: string, label: string) {
    if (!window.confirm(`Remover o cartão "${label}" deste cliente?`)) return;
    setActionError(null);
    setNotice(null);
    try {
      await api(`/admin/clients/${id}/cards/${cardId}`, { method: 'DELETE' });
      setNotice('Cartão removido.');
      await load();
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível remover o cartão.'));
    }
  }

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

  async function deleteClient() {
    if (!client) return;
    if (
      !window.confirm(
        `Excluir definitivamente o cliente ${client.name} (${client.code})?\n\nEsta ação é irreversível e só é permitida para clientes sem pedidos.`,
      )
    ) {
      return;
    }
    setActionError(null);
    setNotice(null);
    try {
      await api(`/admin/clients/${id}`, { method: 'DELETE' });
      navigate('/admin/clientes');
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível excluir o cliente.'));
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
          <button type="button" className="btn btn--danger" onClick={deleteClient} data-testid="client-delete">
            Excluir cliente
          </button>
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
            A inativação bloqueia o login e preserva todo o histórico. A exclusão definitiva só é
            permitida para clientes sem pedidos.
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

      <div className="admin-detail-grid">
        <section className="panel admin-detail-main">
          <header className="panel__header admin-panel-header">
            <div>
              <h2>Dados pessoais</h2>
              <p className="muted small">Informações cadastrais do cliente.</p>
            </div>
            {!editingPersonal && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={startEditingPersonal} data-testid="client-edit">
                Editar dados
              </button>
            )}
          </header>

          {editingPersonal && personal ? (
            <form onSubmit={savePersonal} className="admin-form">
              <div className="form-grid">
                <label className="field field--span-2">
                  <span>Nome completo *</span>
                  <input
                    value={personal.name}
                    onChange={(event) => setPersonal({ ...personal, name: event.target.value })}
                    required
                    minLength={3}
                    data-testid="edit-name"
                  />
                </label>
                <label className="field">
                  <span>E-mail *</span>
                  <input
                    type="email"
                    value={personal.email}
                    onChange={(event) => setPersonal({ ...personal, email: event.target.value })}
                    required
                    data-testid="edit-email"
                  />
                </label>
                <label className="field">
                  <span>CPF *</span>
                  <input
                    value={personal.cpf}
                    onChange={(event) => setPersonal({ ...personal, cpf: event.target.value })}
                    required
                    data-testid="edit-cpf"
                  />
                </label>
                <label className="field">
                  <span>Gênero *</span>
                  <select
                    value={personal.gender}
                    onChange={(event) => setPersonal({ ...personal, gender: event.target.value })}
                    required
                    data-testid="edit-gender"
                  >
                    <option value="">Selecione…</option>
                    {GENDERS.map((gender) => (
                      <option key={gender}>{gender}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Data de nascimento *</span>
                  <input
                    type="date"
                    value={personal.birthDate}
                    onChange={(event) => setPersonal({ ...personal, birthDate: event.target.value })}
                    required
                    data-testid="edit-birthdate"
                  />
                </label>
                <label className="field">
                  <span>Tipo de telefone *</span>
                  <select
                    value={personal.phoneType}
                    onChange={(event) => setPersonal({ ...personal, phoneType: event.target.value })}
                    data-testid="edit-phonetype"
                  >
                    {PHONE_TYPES.map((type) => (
                      <option key={type}>{type}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>DDD *</span>
                  <input
                    value={personal.phoneArea}
                    onChange={(event) => setPersonal({ ...personal, phoneArea: event.target.value })}
                    maxLength={2}
                    required
                    data-testid="edit-phonearea"
                  />
                </label>
                <label className="field">
                  <span>Telefone *</span>
                  <input
                    value={personal.phoneNumber}
                    onChange={(event) => setPersonal({ ...personal, phoneNumber: event.target.value })}
                    required
                    data-testid="edit-phonenumber"
                  />
                </label>
                <label className="field">
                  <span>Ranking</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={personal.ranking}
                    onChange={(event) => setPersonal({ ...personal, ranking: event.target.value })}
                    data-testid="edit-ranking"
                  />
                </label>
              </div>
              <div className="admin-form__actions">
                <button type="button" className="btn btn--ghost" onClick={() => setEditingPersonal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn--primary" data-testid="client-save">
                  Salvar alterações
                </button>
              </div>
            </form>
          ) : (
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
          )}
        </section>

        <section className="panel">
          <header className="panel__header admin-panel-header">
            <div>
              <h2>Redefinir senha</h2>
              <p className="muted small">A senha atual não é exibida por segurança.</p>
            </div>
          </header>
          <form onSubmit={resetPassword} className="admin-form">
            <div className="form-stack">
              <label className="field">
                <span>Nova senha *</span>
                <input
                  type="password"
                  value={passwordForm.password}
                  onChange={(event) => setPasswordForm({ ...passwordForm, password: event.target.value })}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  data-testid="admin-password"
                />
              </label>
              <label className="field">
                <span>Confirmar nova senha *</span>
                <input
                  type="password"
                  value={passwordForm.confirmPassword}
                  onChange={(event) =>
                    setPasswordForm({ ...passwordForm, confirmPassword: event.target.value })
                  }
                  autoComplete="new-password"
                  required
                  data-testid="admin-password-confirm"
                />
              </label>
            </div>
            <button type="submit" className="btn btn--ghost btn--sm admin-margin-top" data-testid="admin-password-submit">
              Redefinir senha
            </button>
          </form>
        </section>
      </div>

      <section className="panel admin-section">
        <header className="panel__header admin-panel-header">
          <div>
            <h2>Endereços</h2>
            <p className="muted small">
              O cliente deve manter ao menos um endereço residencial, de cobrança e de entrega.
            </p>
          </div>
          {!addressEditor && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={openNewAddress} data-testid="address-add">
              Adicionar endereço
            </button>
          )}
        </header>

        {addressEditor && (
          <form className="admin-inline-form" onSubmit={saveAddress} data-testid="address-form">
            <h3>{addressEditor.id ? 'Editar endereço' : 'Novo endereço'}</h3>
            <div className="form-grid">
              <label className="field">
                <span>Identificação *</span>
                <input
                  value={addressEditor.label}
                  onChange={(event) =>
                    setAddressEditor({ ...addressEditor, label: event.target.value })
                  }
                  placeholder="Ex.: Casa"
                  required
                  minLength={2}
                  data-testid="address-label"
                />
              </label>
              <label className="field">
                <span>Tipo de endereço *</span>
                <select
                  value={addressEditor.type}
                  onChange={(event) =>
                    setAddressEditor({ ...addressEditor, type: event.target.value as AddressType })
                  }
                  data-testid="address-type"
                >
                  {ADDRESS_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <AddressFields
                value={addressEditor.value}
                onChange={(field, value) =>
                  setAddressEditor({
                    ...addressEditor,
                    value: { ...addressEditor.value, [field]: value },
                  })
                }
                idPrefix="address"
              />
            </div>
            <div className="admin-form__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setAddressEditor(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn--primary" data-testid="address-save">
                Salvar endereço
              </button>
            </div>
          </form>
        )}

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
                <div className="admin-item__actions">
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => openAddressEdit(address.id)}
                    data-testid="address-edit"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm btn--danger-text"
                    onClick={() => removeAddress(address.id, address.label)}
                    data-testid="address-delete"
                  >
                    Remover
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel admin-section">
        <header className="panel__header admin-panel-header">
          <div>
            <h2>Cartões de crédito</h2>
            <p className="muted small">Somente bandeira, nome impresso, identificação e últimos 4 dígitos.</p>
          </div>
          {!cardFormOpen && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={openCardForm} data-testid="card-add">
              Adicionar cartão
            </button>
          )}
        </header>

        {cardFormOpen && (
          <form className="admin-inline-form" onSubmit={saveCard} data-testid="card-form">
            <h3>Novo cartão</h3>
            <div className="form-grid">
              <label className="field">
                <span>Bandeira *</span>
                <select
                  value={cardDraft.brandId}
                  onChange={(event) => setCardDraft({ ...cardDraft, brandId: event.target.value })}
                  required
                  data-testid="admin-card-brand"
                >
                  <option value="">Selecione…</option>
                  {brands.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Número do cartão *</span>
                <input
                  value={cardDraft.number}
                  onChange={(event) => setCardDraft({ ...cardDraft, number: event.target.value })}
                  placeholder="0000 0000 0000 0000"
                  inputMode="numeric"
                  required
                  data-testid="admin-card-number"
                />
              </label>
              <label className="field">
                <span>Nome impresso *</span>
                <input
                  value={cardDraft.printedName}
                  onChange={(event) => setCardDraft({ ...cardDraft, printedName: event.target.value })}
                  required
                  data-testid="admin-card-printed-name"
                />
              </label>
              <label className="field">
                <span>Código de segurança *</span>
                <input
                  value={cardDraft.securityCode}
                  onChange={(event) => setCardDraft({ ...cardDraft, securityCode: event.target.value })}
                  maxLength={4}
                  inputMode="numeric"
                  required
                  data-testid="admin-card-cvv"
                />
              </label>
              <label className="field">
                <span>Identificação</span>
                <input
                  value={cardDraft.label}
                  onChange={(event) => setCardDraft({ ...cardDraft, label: event.target.value })}
                  placeholder="Ex.: Cartão principal"
                  data-testid="admin-card-label"
                />
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={cardDraft.preferred}
                  onChange={(event) => setCardDraft({ ...cardDraft, preferred: event.target.checked })}
                  data-testid="admin-card-preferred"
                />
                Definir como preferido
              </label>
            </div>
            <div className="admin-form__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setCardFormOpen(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn--primary" data-testid="admin-card-save">
                Salvar cartão
              </button>
            </div>
          </form>
        )}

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
                <div className="admin-item__actions">
                  {!card.preferred && (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => setPreferredCard(card.id)}
                      data-testid="card-preferred"
                    >
                      Tornar preferido
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm btn--danger-text"
                    onClick={() => removeCard(card.id, card.label)}
                    data-testid="card-delete"
                  >
                    Remover
                  </button>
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
            <p className="muted small">Últimas 20 operações administrativas registradas para este cliente.</p>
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
