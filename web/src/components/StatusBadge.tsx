const LABELS: Record<string, string> = {
  EM_ABERTO: 'EM ABERTO',
  EM_PROCESSAMENTO: 'EM PROCESSAMENTO',
  PAGAMENTO_REALIZADO: 'PAGAMENTO REALIZADO',
  EM_TRANSITO: 'EM TRÂNSITO',
  ENTREGUE: 'ENTREGUE',
  CANCELADO: 'CANCELADO',
  TROCA_SOLICITADA: 'TROCA SOLICITADA',
  TROCA_AUTORIZADA: 'TROCA AUTORIZADA',
  TROCA_NEGADA: 'TROCA NEGADA',
  ITEM_ENVIADO: 'ITEM ENVIADO',
  ITEM_RECEBIDO: 'ITEM RECEBIDO',
  TROCA_PROCESSADA: 'TROCA PROCESSADA',
  NENHUMA: 'SEM TROCA',
};

export function StatusBadge({
  status,
  testId = 'order-status',
}: {
  status: string;
  testId?: string;
}) {
  return (
    <span className="status-badge" data-testid={testId} data-status={status}>
      {LABELS[status] ?? status.replaceAll('_', ' ')}
    </span>
  );
}
