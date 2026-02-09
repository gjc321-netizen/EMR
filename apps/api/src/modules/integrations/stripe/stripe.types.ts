export interface StripeWebhookEnvelope {
  id: string;
  type: string;
  created: number;
  data: {
    object: Record<string, unknown>;
  };
}

export interface WebhookEventRecord {
  provider: "stripe";
  eventId: string;
  eventType: string;
  payloadJson: string;
  receivedAt: Date;
  signatureValid: boolean;
  processStatus: "received" | "processed" | "failed";
  error?: string;
}

export interface ProcessedWebhookResult {
  eventId: string;
  eventType: string;
  alreadyProcessed: boolean;
}
