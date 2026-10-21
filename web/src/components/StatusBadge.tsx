const LABELS: Record<string, string> = {
  EM_PROCESSAMENTO: 'EM PROCESSAMENTO',
  PAGAMENTO_REALIZADO: 'PAGAMENTO REALIZADO',
  EM_TRANSITO: 'EM TRÂNSITO',
  ENTREGUE: 'ENTREGUE',
  CANCELADO: 'CANCELADO',
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className="status-badge" data-testid="order-status" data-status={status}>
      {LABELS[status] ?? status.replaceAll('_', ' ')}
    </span>
  );
}
