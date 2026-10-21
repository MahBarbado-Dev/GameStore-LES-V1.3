import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiClientError, formatBRL } from '../api';
import {
  ADDRESS_TYPE_LABELS,
  ADDRESS_TYPE_TAG_CLASS,
  formatAddressLine,
  formatCpf,
  formatDateOnly,
  formatPhone,
} from '../adminUtils';
import type { ProfileData } from '../types';

export function ProfilePage() {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    password: '',
    confirmPassword: '',
  });
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    api<ProfileData>('/profile')
      .then(setProfile)
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar perfil.'));
  }, []);

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordNotice(null);

    if (passwordForm.password !== passwordForm.confirmPassword) {
      setPasswordError('A confirmação da nova senha não confere.');
      return;
    }

    setChangingPassword(true);
    try {
      await api('/profile/password', { method: 'POST', body: passwordForm });
      setPasswordForm({ currentPassword: '', password: '', confirmPassword: '' });
      setPasswordNotice('Senha alterada com sucesso.');
    } catch (err) {
      setPasswordError(
        err instanceof ApiClientError
          ? err.details?.map((detail) => detail.message).join(' ') || err.message
          : 'Não foi possível alterar a senha.',
      );
    } finally {
      setChangingPassword(false);
    }
  }

  if (error) return <p className="alert alert--error">{error}</p>;
  if (!profile) return <p className="muted">Carregando perfil…</p>;

  const { client } = profile;

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Minha conta</p>
          <h1>Meu perfil</h1>
          <p className="muted">Dados cadastrais, endereços, cartões e cupons vinculados à sua conta.</p>
        </div>
        <span className="tag tag--blue">{client.code}</span>
      </div>

      <div className="profile-grid">
        <section className="panel">
          <h2>Meus dados</h2>
          <dl className="admin-definition-list admin-definition-list--single">
            <div>
              <dt>Nome</dt>
              <dd>{client.name}</dd>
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

        <section className="panel">
          <h2>Endereços</h2>
          {profile.addresses.length === 0 ? (
            <p className="muted">Nenhum endereço cadastrado.</p>
          ) : (
            <ul className="plain-list">
              {profile.addresses.map((address) => (
                <li className="profile-address" key={address.id} data-testid="profile-address">
                  <div className="admin-item__title">
                    <strong>{address.label}</strong>
                    <span className={`tag ${ADDRESS_TYPE_TAG_CLASS[address.type]}`}>
                      {ADDRESS_TYPE_LABELS[address.type]}
                    </span>
                  </div>
                  <span className="muted small">{formatAddressLine(address)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <h2>Cartões de crédito</h2>
          {profile.cards.length === 0 ? (
            <p className="muted">Nenhum cartão cadastrado.</p>
          ) : (
            <ul className="plain-list">
              {profile.cards.map((card) => (
                <li className="profile-card" key={card.id} data-testid="profile-card">
                  <div className="admin-item__title">
                    <strong>
                      {card.brandName} •••• {card.last4}
                    </strong>
                    {card.preferred && <span className="tag tag--green">Preferido</span>}
                  </div>
                  <span className="muted small">
                    {card.label} · {card.printedName}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <h2>Cupons disponíveis</h2>
          {profile.coupons.length === 0 ? (
            <p className="muted">Você não possui cupons disponíveis.</p>
          ) : (
            <ul className="plain-list">
              {profile.coupons.map((coupon) => (
                <li className="profile-coupon" key={coupon.id} data-testid="profile-coupon">
                  <span>
                    <strong>{coupon.code}</strong>{' '}
                    <span className={`tag ${coupon.type === 'TROCA' ? 'tag--green' : 'tag--blue'}`}>
                      {coupon.type === 'TROCA' ? 'Troca' : 'Promocional'}
                    </span>
                  </span>
                  <strong>{formatBRL(coupon.valueCents)}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <h2>Alterar senha</h2>
          <p className="muted small" style={{ marginTop: 0 }}>
            Mínimo de 8 caracteres, com maiúscula, minúscula e símbolo.
          </p>
          <form onSubmit={changePassword} className="form-stack" style={{ marginTop: 12 }}>
            <label className="field">
              <span>Senha atual *</span>
              <input
                type="password"
                value={passwordForm.currentPassword}
                onChange={(event) =>
                  setPasswordForm({ ...passwordForm, currentPassword: event.target.value })
                }
                autoComplete="current-password"
                required
                data-testid="profile-current-password"
              />
            </label>
            <label className="field">
              <span>Nova senha *</span>
              <input
                type="password"
                value={passwordForm.password}
                onChange={(event) => setPasswordForm({ ...passwordForm, password: event.target.value })}
                autoComplete="new-password"
                required
                minLength={8}
                data-testid="profile-new-password"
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
                data-testid="profile-confirm-password"
              />
            </label>

            {passwordError && (
              <p className="alert alert--error" data-testid="profile-password-error">
                {passwordError}
              </p>
            )}
            {passwordNotice && (
              <p className="alert alert--success" data-testid="profile-password-success">
                {passwordNotice}
              </p>
            )}

            <button
              type="submit"
              className="btn btn--primary"
              disabled={changingPassword}
              data-testid="profile-password-submit"
            >
              {changingPassword ? 'Alterando…' : 'Alterar senha'}
            </button>
          </form>
        </section>
      </div>
    </section>
  );
}
