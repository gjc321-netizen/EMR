export type MembershipState =
  | "trialing"
  | "active"
  | "past_due"
  | "grace"
  | "suspended"
  | "canceled"
  | "employer_terminated"
  | "deceased";

export type MembershipTransitionReason =
  | "stripe_invoice_paid"
  | "stripe_invoice_failed"
  | "stripe_subscription_canceled"
  | "admin_suspend"
  | "admin_reactivate"
  | "employer_termination"
  | "patient_deceased";

export interface MembershipSnapshot {
  membershipId: string;
  state: MembershipState;
  graceUntil?: Date;
  updatedAt: Date;
}

export interface MembershipTransitionResult {
  previous: MembershipState;
  next: MembershipState;
  reason: MembershipTransitionReason;
  changed: boolean;
}
