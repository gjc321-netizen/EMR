import { createHmac, timingSafeEqual } from "node:crypto";
import { MembershipService } from "../../membership/membership.service";
import { DunningService } from "../../billing/dunning.service";
import { StripeWebhookRepository } from "./stripe.webhook.repository";
import { ProcessedWebhookResult, StripeWebhookEnvelope } from "./stripe.types";

interface ProcessWebhookInput {
  rawBody: string;
  stripeSignature: string;
  webhookSecret: string;
}

export class StripeWebhookProcessor {
  constructor(
    private readonly repo: StripeWebhookRepository,
    private readonly membershipService: MembershipService,
    private readonly dunningService: DunningService,
  ) {}

  async process(input: ProcessWebhookInput): Promise<ProcessedWebhookResult> {
    const event = this.parseAndVerify(input.rawBody, input.stripeSignature, input.webhookSecret);
    const existing = await this.repo.findByEventId(event.id);

    if (existing) {
      return { eventId: existing.eventId, eventType: existing.eventType, alreadyProcessed: true };
    }

    await this.repo.insert({
      provider: "stripe",
      eventId: event.id,
      eventType: event.type,
      payloadJson: input.rawBody,
      receivedAt: new Date(),
      signatureValid: true,
      processStatus: "received",
    });

    try {
      await this.routeEvent(event);
      await this.repo.markProcessed(event.id);
      return { eventId: event.id, eventType: event.type, alreadyProcessed: false };
    } catch (error) {
      await this.repo.markFailed(event.id, error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  private parseAndVerify(
    rawBody: string,
    signatureHeader: string,
    webhookSecret: string,
  ): StripeWebhookEnvelope {
    const expected = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
    const supplied = signatureHeader.replace("sha256=", "");

    if (!this.safeCompare(expected, supplied)) {
      throw new Error("Invalid Stripe signature.");
    }

    return JSON.parse(rawBody) as StripeWebhookEnvelope;
  }

  private safeCompare(left: string, right: string): boolean {
    const l = Buffer.from(left);
    const r = Buffer.from(right);
    return l.length === r.length && timingSafeEqual(l, r);
  }

  private async routeEvent(event: StripeWebhookEnvelope): Promise<void> {
    switch (event.type) {
      case "invoice.paid":
        this.dunningService.recordSuccess({
          membershipId: String(event.data.object["metadata.membershipId"] ?? "unknown"),
          failureCount: 0,
          status: "none",
        });
        return;
      case "invoice.payment_failed":
        this.dunningService.recordFailure({
          membershipId: String(event.data.object["metadata.membershipId"] ?? "unknown"),
          failureCount: Number(event.data.object["attempt_count"] ?? 0),
          status: "past_due",
        });
        return;
      case "customer.subscription.deleted":
        this.membershipService.evaluateMessagingEligibility("canceled");
        return;
      default:
        return;
    }
  }
}
