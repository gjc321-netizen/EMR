import { WebhookEventRecord } from "./stripe.types";

export interface StripeWebhookRepository {
  findByEventId(eventId: string): Promise<WebhookEventRecord | null>;
  insert(record: WebhookEventRecord): Promise<void>;
  markProcessed(eventId: string): Promise<void>;
  markFailed(eventId: string, error: string): Promise<void>;
}

export class InMemoryStripeWebhookRepository implements StripeWebhookRepository {
  private readonly records = new Map<string, WebhookEventRecord>();

  async findByEventId(eventId: string): Promise<WebhookEventRecord | null> {
    return this.records.get(eventId) ?? null;
  }

  async insert(record: WebhookEventRecord): Promise<void> {
    if (this.records.has(record.eventId)) {
      throw new Error(`Duplicate webhook event ${record.eventId}`);
    }
    this.records.set(record.eventId, record);
  }

  async markProcessed(eventId: string): Promise<void> {
    const record = this.records.get(eventId);
    if (!record) throw new Error(`Unknown webhook event ${eventId}`);

    this.records.set(eventId, { ...record, processStatus: "processed", error: undefined });
  }

  async markFailed(eventId: string, error: string): Promise<void> {
    const record = this.records.get(eventId);
    if (!record) throw new Error(`Unknown webhook event ${eventId}`);

    this.records.set(eventId, { ...record, processStatus: "failed", error });
  }
}
