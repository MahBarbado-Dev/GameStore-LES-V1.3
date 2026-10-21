import { useEffect, useState } from 'react';
import { api, formatBRL } from '../api';
import type { ProfileData } from '../types';

export function ProfilePage() {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<ProfileData>('/profile')
      .then(setProfile)
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar perfil.'));
  }, []);

  if (error) return <p className="alert alert--error">{error}</p>;
  if (!profile) return <p className="muted">Carregando perfil…</p>;

  return (
    <section>
      <div className="page-heading">
        <div>
          <h1>Meu perfil</h1>
          <p className="muted">Endereços, cartões e cupons vinculados à sua conta.</p>
        </div>
      </div>

      <div className="profile-grid">
        <section className="panel">
          <h2>Endereços de entrega</h2>
          {profile.addresses.length === 0 ? (
            <p className="muted">Nenhum endereço cadastrado.</p>
          ) : (
            <ul className="plain-list">
              {profile.addresses.map((address) => (
                <li className="profile-address" key={address.id} data-testid="profile-address">
                  <strong>{address.label}</strong>
                  <span className="muted small">
                    {address.streetType} {address.street}, {address.number} — {address.neighborhood},{' '}
                    {address.city}/{address.state} — CEP {address.zipCode}
                  </span>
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
                  <strong>
                    {card.brandName} •••• {card.last4}
                  </strong>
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
      </div>
    </section>
  );
}
