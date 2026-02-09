#!/usr/bin/env node

const crypto = require('node:crypto');

class MembershipService {
  constructor() {
    this.allowed = {
      trialing: new Set(['active', 'past_due', 'canceled', 'suspended', 'deceased']),
      active: new Set(['past_due', 'suspended', 'canceled', 'employer_terminated', 'deceased']),
      past_due: new Set(['grace', 'active', 'suspended', 'canceled', 'deceased']),
      grace: new Set(['active', 'suspended', 'canceled', 'deceased']),
      suspended: new Set(['active', 'canceled', 'deceased']),
      canceled: new Set([]),
      employer_terminated: new Set(['active', 'canceled']),
      deceased: new Set([]),
    };
  }

  transition(snapshot, next, reason) {
    const current = snapshot.state;
    if (current === next) return { previous: current, next, reason, changed: false };
    if (!this.allowed[current].has(next)) {
      throw new Error(`Invalid transition: ${current} -> ${next}`);
    }
    snapshot.state = next;
    snapshot.updatedAt = new Date();
    return { previous: current, next, reason, changed: true };
  }
}

class DunningService {
  constructor(retryDays = [1, 3, 5], graceWindowDays = 7) {
    this.retryDays = retryDays;
    this.graceWindowDays = graceWindowDays;
  }

  recordFailure(input, now = new Date()) {
    const failureCount = input.failureCount + 1;
    const retryOffset = this.retryDays[Math.min(failureCount - 1, this.retryDays.length - 1)];
    const nextRetryAt = new Date(now.getTime() + retryOffset * 86400000);
    const graceUntil =
      failureCount >= this.retryDays.length
        ? new Date(now.getTime() + this.graceWindowDays * 86400000)
        : input.graceUntil;

    return {
      ...input,
      failureCount,
      status: failureCount >= this.retryDays.length ? 'grace' : 'past_due',
      nextRetryAt,
      graceUntil,
    };
  }
}

class InMemoryRepo {
  constructor() {
    this.records = new Map();
  }

  findByEventId(eventId) { return this.records.get(eventId) || null; }

  insert(record) {
    if (this.records.has(record.eventId)) throw new Error(`Duplicate ${record.eventId}`);
    this.records.set(record.eventId, record);
  }

  markProcessed(eventId) {
    const r = this.records.get(eventId);
    this.records.set(eventId, { ...r, processStatus: 'processed' });
  }
}

class StripeWebhookProcessor {
  constructor(repo, dunningService) {
    this.repo = repo;
    this.dunning = dunningService;
  }

  process(rawBody, signature, secret) {
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const supplied = signature.replace('sha256=', '');
    if (expected !== supplied) throw new Error('Invalid signature');

    const event = JSON.parse(rawBody);
    const existing = this.repo.findByEventId(event.id);
    if (existing) return { ...existing, alreadyProcessed: true };

    this.repo.insert({ eventId: event.id, eventType: event.type, processStatus: 'received' });

    if (event.type === 'invoice.payment_failed') {
      const state = this.dunning.recordFailure({
        membershipId: event.data.object.membershipId,
        failureCount: Number(event.data.object.attempt_count || 0),
        status: 'past_due',
      });
      this.repo.markProcessed(event.id);
      return { eventId: event.id, eventType: event.type, dunningState: state, alreadyProcessed: false };
    }

    this.repo.markProcessed(event.id);
    return { eventId: event.id, eventType: event.type, alreadyProcessed: false };
  }
}

function runDemo() {
  const secret = 'whsec_demo';
  const repo = new InMemoryRepo();
  const dunning = new DunningService();
  const processor = new StripeWebhookProcessor(repo, dunning);
  const membership = new MembershipService();

  const snapshot = {
    membershipId: 'mem_123',
    state: 'active',
    updatedAt: new Date('2026-01-01T00:00:00Z'),
  };

  console.log('\n--- Membership transition demo ---');
  console.log(membership.transition(snapshot, 'past_due', 'stripe_invoice_failed'));

  console.log('\n--- Stripe webhook processing demo ---');
  const event = {
    id: 'evt_1',
    type: 'invoice.payment_failed',
    data: { object: { membershipId: 'mem_123', attempt_count: 1 } },
  };
  const raw = JSON.stringify(event);
  const signature = `sha256=${crypto.createHmac('sha256', secret).update(raw).digest('hex')}`;
  console.log(processor.process(raw, signature, secret));

  console.log('\n--- Idempotency demo (same event again) ---');
  console.log(processor.process(raw, signature, secret));

  console.log('\nDone.');
}

runDemo();
