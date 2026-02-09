import { StripeWebhookProcessor } from "./stripe.webhook.processor";

export interface StripeWebhookHttpRequest {
  rawBody: string;
  headers: Record<string, string | undefined>;
}

export interface StripeWebhookHttpResponse {
  status: number;
  body: Record<string, unknown>;
}

export class StripeWebhookController {
  constructor(
    private readonly processor: StripeWebhookProcessor,
    private readonly webhookSecret: string,
  ) {}

  async handle(request: StripeWebhookHttpRequest): Promise<StripeWebhookHttpResponse> {
    const signature = request.headers["stripe-signature"];
    if (!signature) {
      return {
        status: 400,
        body: { error: "Missing stripe-signature header" },
      };
    }

    const result = await this.processor.process({
      rawBody: request.rawBody,
      stripeSignature: signature,
      webhookSecret: this.webhookSecret,
    });

    return {
      status: 200,
      body: {
        ok: true,
        eventId: result.eventId,
        eventType: result.eventType,
        alreadyProcessed: result.alreadyProcessed,
      },
    };
  }
}
