import {
  MembershipSnapshot,
  MembershipState,
  MembershipTransitionReason,
  MembershipTransitionResult,
} from "./membership.types";

const ALLOWED_TRANSITIONS: Record<MembershipState, ReadonlySet<MembershipState>> = {
  trialing: new Set(["active", "past_due", "canceled", "suspended", "deceased"]),
  active: new Set(["past_due", "suspended", "canceled", "employer_terminated", "deceased"]),
  past_due: new Set(["grace", "active", "suspended", "canceled", "deceased"]),
  grace: new Set(["active", "suspended", "canceled", "deceased"]),
  suspended: new Set(["active", "canceled", "deceased"]),
  canceled: new Set([]),
  employer_terminated: new Set(["active", "canceled"]),
  deceased: new Set([]),
};

export class MembershipService {
  transition(
    snapshot: MembershipSnapshot,
    next: MembershipState,
    reason: MembershipTransitionReason,
  ): MembershipTransitionResult {
    const current = snapshot.state;

    if (current === next) {
      return { previous: current, next, reason, changed: false };
    }

    if (!ALLOWED_TRANSITIONS[current].has(next)) {
      throw new Error(
        `Invalid membership transition for ${snapshot.membershipId}: ${current} -> ${next} (${reason})`,
      );
    }

    snapshot.state = next;
    snapshot.updatedAt = new Date();

    return { previous: current, next, reason, changed: true };
  }

  evaluateMessagingEligibility(state: MembershipState): {
    canMessageCareTeam: boolean;
    banner?: string;
  } {
    if (state === "active" || state === "trialing" || state === "grace") {
      return { canMessageCareTeam: true };
    }

    if (state === "past_due") {
      return {
        canMessageCareTeam: true,
        banner: "Payment is past due. Limited grace access is currently active.",
      };
    }

    return {
      canMessageCareTeam: false,
      banner: "Membership is inactive. Please update billing to restore full access.",
    };
  }
}
