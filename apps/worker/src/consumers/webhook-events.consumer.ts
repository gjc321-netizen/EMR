export interface QueueMessage {
  provider: "stripe";
  eventId: string;
  eventType: string;
  payloadJson: string;
}

export interface WebhookReplayService {
  replay(eventId: string): Promise<void>;
}

export class WebhookEventsConsumer {
  constructor(private readonly replayService: WebhookReplayService) {}

  async consume(message: QueueMessage): Promise<void> {
    if (message.provider !== "stripe") {
      throw new Error(`Unsupported provider ${message.provider}`);
    }

    // In Phase 1, failed events are replayed using eventId.
    // Later phases can enrich this with dead-letter queue metadata and attempt counters.
    await this.replayService.replay(message.eventId);
  }
}
