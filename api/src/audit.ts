export interface AuditClient {
  auditLog: {
    create(args: {
      data: {
        userId?: string | null;
        action: string;
        entity: string;
        entityId?: string | null;
        before?: string | null;
        after?: string | null;
      };
    }): Promise<unknown>;
  };
}

export async function audit(
  db: AuditClient,
  entry: {
    userId?: string | null;
    action: string;
    entity: string;
    entityId?: string | null;
    before?: unknown;
    after?: unknown;
  },
) {
  await db.auditLog.create({
    data: {
      userId: entry.userId ?? null,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      before: entry.before === undefined ? null : JSON.stringify(entry.before),
      after: entry.after === undefined ? null : JSON.stringify(entry.after),
    },
  });
}
