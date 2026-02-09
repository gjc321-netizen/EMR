export interface DunningCase {
  membershipId: string;
  failureCount: number;
  status: "none" | "past_due" | "grace" | "final_hold";
  nextRetryAt?: Date;
  graceUntil?: Date;
}

export class DunningService {
  constructor(
    private readonly retryDays: number[] = [1, 3, 5],
    private readonly graceWindowDays = 7,
  ) {}

  recordFailure(input: DunningCase, now = new Date()): DunningCase {
    const failureCount = input.failureCount + 1;
    const retryOffset = this.retryDays[Math.min(failureCount - 1, this.retryDays.length - 1)];
    const nextRetryAt = new Date(now.getTime() + retryOffset * 24 * 60 * 60 * 1000);

    const graceUntil =
      failureCount >= this.retryDays.length
        ? new Date(now.getTime() + this.graceWindowDays * 24 * 60 * 60 * 1000)
        : input.graceUntil;

    return {
      ...input,
      failureCount,
      status: failureCount >= this.retryDays.length ? "grace" : "past_due",
      nextRetryAt,
      graceUntil,
    };
  }

  recordSuccess(input: DunningCase): DunningCase {
    return {
      ...input,
      failureCount: 0,
      status: "none",
      nextRetryAt: undefined,
      graceUntil: undefined,
    };
  }
}
