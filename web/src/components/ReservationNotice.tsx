import { useEffect, useRef } from 'react';
import { CART_RESERVATION_MINUTES } from '../cartReservation';

type Props = {
  expiresAt: string | null;
  onExpire?: () => void;
};

export function ReservationNotice({ expiresAt, onExpire }: Props) {
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (!expiresAt) return;

    const remaining = new Date(expiresAt).getTime() - Date.now();
    if (remaining <= 0) {
      onExpireRef.current?.();
      return;
    }

    const timer = window.setTimeout(() => onExpireRef.current?.(), remaining);
    return () => window.clearTimeout(timer);
  }, [expiresAt]);

  if (!expiresAt) return null;

  return (
    <div className="reservation-notice" data-testid="reservation-notice">
      <strong>Conclua a compra em até {CART_RESERVATION_MINUTES} minutos</strong>
      <span className="muted small">Depois desse prazo, os itens reservados voltam ao estoque da loja.</span>
    </div>
  );
}
