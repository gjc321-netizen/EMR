# AI-Native DPC EMR + Communications Platform: Architecture and Build Plan

## 0) Assumptions and Tradeoffs

### Assumptions
- You are a U.S.-based DPC practice with HIPAA obligations and no fee-for-service claims complexity in Phase 1.
- Stripe is the billing system of record for payment execution, while your platform is the operational source of truth for membership entitlements and clinical access control.
- You need both patient-facing and internal clinician/ops interfaces in one product suite.
- You need near-real-time KPI visibility (< 1–5 minute latency), not overnight ETL.
- You want AI assistance embedded in workflows, but final clinical responsibility remains with licensed clinicians.

### Key Tradeoffs
- **Monolith-first, modular internals (Phase 1)** vs microservices: faster delivery, lower ops overhead, still future-proof with domain modules and event bus.
- **PostgreSQL-first data model** vs polyglot early: simplifies compliance/audit and operational reliability.
- **Event-driven internal architecture** with synchronous APIs for UX-critical paths: gives both responsiveness and reliable downstream processing.
- **Stripe-native subscription engine** vs custom billing: Stripe reduces PCI and billing edge-case burden; local domain still required for eligibility and operations.

---

## 1) Complete System Architecture

## 1.1 High-Level Architecture

```text
                        ┌────────────────────────────────────────────┐
                        │                Client Apps                 │
                        │  - Patient Web (Next.js)                  │
                        │  - Patient Mobile (React Native)          │
                        │  - Internal Web (Clinician + Ops)         │
                        └───────────────┬────────────────────────────┘
                                        │ HTTPS + JWT + RBAC
                              ┌─────────▼─────────┐
                              │   API Gateway /   │
                              │ Backend App (BFF) │
                              └───────┬───────────┘
                                      │
      ┌───────────────────────────────┼────────────────────────────────┐
      │                               │                                │
┌─────▼─────┐                  ┌──────▼──────┐                  ┌──────▼──────┐
│ Core EMR  │                  │ Membership & │                  │ Messaging &  │
│ Services  │                  │ Billing Svc  │                  │ Scheduling   │
└─────┬─────┘                  └──────┬──────┘                  └──────┬──────┘
      │                               │                                │
      └───────────────┬───────────────┴───────────────┬────────────────┘
                      │                               │
              ┌───────▼────────┐              ┌───────▼────────────────┐
              │ Event Bus/Queue │              │ AI Orchestration Layer │
              │ (SQS/RabbitMQ)  │              │ (policy + prompts +    │
              └───────┬────────┘              │ model routing + guard) │
                      │                       └────────┬─────────────────┘
      ┌───────────────┼───────────────────────────────┼────────────────────┐
      │               │                               │                    │
┌─────▼──────┐  ┌─────▼─────────┐              ┌──────▼──────┐      ┌──────▼──────┐
│ PostgreSQL │  │ Redis (cache, │              │ Object Store │      │ Analytics DB │
│ OLTP + RLS │  │ locks, rate)  │              │ (S3) docs/img │      │ (same PG or  │
└────────────┘  └───────────────┘              └──────────────┘      │ ClickHouse)  │
                                                                      └─────────────┘

External Integrations:
- Stripe API + Webhooks
- E-prescribing (e.g., DoseSpot/DrFirst)
- Labs (e.g., Labcorp/Quest APIs where available)
- Scheduling (internal + optional Google/Microsoft calendar sync)
- Messaging (in-app + SMS/email via Twilio/SendGrid with consent policies)
```

## 1.2 Frontend
- **Patient Web Portal**: Next.js (App Router), TypeScript, Tailwind, React Query.
- **Patient Mobile App**: React Native (Expo) for speed; shared API client/types.
- **Internal App (Clinician + Ops)**: Next.js with role-aware navigation and feature flags.
- Shared design system and component library for consistency.

## 1.3 Backend
- **Primary backend**: NestJS (TypeScript) modular monolith.
- Domain modules: Auth, Patient, Member, Subscription, Billing, Messaging, Scheduling, EMR, Tasks, Analytics, AI Copilot.
- **BFF approach**: Backend shapes responses for patient vs clinician UX (fewer round trips).

## 1.4 Data Layer
- **Primary**: PostgreSQL 15+.
- **Cache/session/locks**: Redis.
- **Documents/media**: S3-compatible object store with encrypted bucket policies.
- **Search**: PostgreSQL FTS in Phase 1; OpenSearch optional later.

## 1.5 Eventing + Webhook Processing
- Stripe webhooks enter a dedicated ingestion endpoint.
- Verified signature, then persisted to `webhook_events_raw` before processing.
- Internal events emitted (`membership.status_changed`, `invoice.failed`, etc.) to queue for async handlers (notifications, KPI updates, task creation).
- Workers use idempotency keys + distributed locks to avoid duplicate side effects.

## 1.6 AI Services Layer
- Separate AI orchestration module:
  - Prompt templates versioned.
  - PHI-aware policy checks.
  - Model routing (high-accuracy vs low-cost paths).
  - Output guardrails (structured JSON + confidence + citations to source chart notes).
- Use cases: intake summarization, triage suggestions, draft replies, chart drafting, follow-up plans, risk flags, panel outreach lists.

## 1.7 Security, Compliance, Auditing
- HIPAA controls:
  - BAAs with cloud/model/integration vendors.
  - Encryption at rest (KMS) and in transit (TLS 1.2+).
  - Least-privilege RBAC + organization/location scoping.
  - Immutable audit trails for PHI access and billing changes.
  - Break-glass workflows with mandatory reason capture.
  - Data retention and legal hold policies.
- Auth:
  - OIDC-compatible auth (Auth0/Clerk or self-hosted Keycloak).
  - MFA for staff; optional for patients.
  - Session risk controls + device/session logs.

## 1.8 Integration Strategy
- **Stripe**: subscription and invoice lifecycle via webhooks (authoritative for payment status).
- **Labs/eRx**: adapter pattern in integration module (vendor-agnostic internal interfaces).
- **Messaging**: in-app preferred; SMS/email as notification rails with consent and minimal PHI.
- **Scheduling**: internal scheduling engine with external calendar sync workers.

---

## 2) Core Product Modules

## 2.1 Patient Portal/App
- Secure messaging (threaded, attachments, SLA badge).
- Appointment scheduling and intake forms.
- Membership and billing center (plan, payment method, invoices, receipts).
- Care plans, tasks, refill requests, labs/results view.
- Family account switcher for guardians/dependents.

## 2.2 Clinician EMR
- Longitudinal chart + problem list + meds + allergies.
- SOAP/assessment-plan notes with AI draft assist.
- Orders/referrals/labs integration stubs.
- Task queue and protocol-driven follow-ups.
- Membership-aware workflow indicators (e.g., grace/past due flags).

## 2.3 Ops Console
- Membership lifecycle management dashboard.
- Billing exceptions: failed payments, dunning actions, credits/refunds.
- Family account administration and guardianship rules.
- Employer group administration (rosters, seats, renewals, minimums).
- CRM-lite timeline: signups, contacts, churn reason capture.

## 2.4 Analytics/KPIs Module
- Real-time KPI cards + trend charts + cohort tables.
- Filters: date range, plan, location, provider, employer group.
- Drill-down to underlying members/events.

## 2.5 AI Copilot Services
- Intake summarizer.
- Triage risk classifier + urgency suggestions.
- Clinician reply drafting with policy templates.
- Auto-generated follow-up tasks/care plans.
- Population outreach targeting (e.g., chronic disease protocol nudges).

---

## 3) Subscription Billing + Membership Domain Model

## 3.1 Canonical Entities and Relationships

```text
Person (patient demographic)
 ├── MemberProfile (DPC membership persona)
 │    ├── Membership (state machine)
 │    │    ├── Subscription (maps to Stripe subscription)
 │    │    │    ├── SubscriptionItem (plan/add-ons)
 │    │    │    ├── Invoice
 │    │    │    │    ├── InvoiceLine
 │    │    │    │    ├── Payment
 │    │    │    │    └── Refund / CreditNote
 │    │    │    └── Coupon/Discount
 │    │    └── EntitlementPolicy (feature gating)
 │    └── FamilyLink (guardian/dependent relationships)
 ├── EmployerGroup
 │    ├── EmployerContract
 │    ├── EmployerRosterMember
 │    └── EmployerInvoice
 ├── LedgerEntry (double-entry operational ledger)
 ├── EventLog (domain events)
 └── AuditLog (immutable actor/action/resource trail)
```

## 3.2 Authoritative Data Boundaries
- **Stripe authoritative**:
  - Payment method vaulting tokenization.
  - Charge/payment intent lifecycle.
  - Subscription billing cycle anchor and finalized invoice totals.
- **Local authoritative**:
  - Membership state machine used by clinical access controls.
  - Family/guardian relationships.
  - Entitlement rules and feature gating outcomes.
  - Employer roster eligibility and operational overrides.
  - Internal ledger projection and KPI aggregates.

## 3.3 Membership State Machine
States:
- `trialing`, `active`, `past_due`, `grace`, `suspended`, `canceled`, `employer_terminated`, `deceased`

Transitions driven by:
- Stripe events (invoice paid/failed, subscription canceled/paused).
- Admin actions (manual suspend/reactivate).
- Employer contract events (roster removal/termination).
- Clinical/legal events (deceased).

## 3.4 Webhook Flows (Core)
1. `customer.subscription.created|updated|deleted`
   - Upsert local subscription snapshot.
   - Recompute membership state and entitlements.
   - Emit `membership.status_changed` if changed.
2. `invoice.paid`
   - Mark invoice paid, clear dunning flags, restore full access if in grace.
   - Emit `billing.invoice_paid` + KPI increment events.
3. `invoice.payment_failed`
   - Increment failure count, start dunning timeline.
   - Transition to `past_due` then `grace` by policy.
   - Trigger patient notifications/tasks.
4. `charge.refunded` / `credit_note.created`
   - Post ledger adjustments and update KPIs.
5. `customer.subscription.trial_will_end`
   - Trigger proactive communication and renewal prompts.
6. `charge.dispute.created`
   - Flag account risk and create ops task.

## 3.5 Idempotency, Replay, Failure Handling
- Persist every inbound webhook by Stripe `event.id` with signature verification result.
- Unique constraint on provider + event_id prevents duplicate process.
- Processing table with statuses: `received`, `validated`, `processed`, `failed`, `dead_letter`.
- Handler idempotency keys for each side effect (e.g., notification send key).
- Replay API/CLI: requeue events by id/date range after bug fix.
- Dead-letter queue with alerting (PagerDuty/Slack).

---

## 4) Phased Build Roadmap

## Phase 1 (0–4 months): Single Clinic MVP in Production
- Patient portal + internal web.
- Core charting + secure messaging.
- Stripe subscriptions + membership state machine + dunning basics.
- Family memberships + guardians/dependents.
- KPI dashboard v1 (MRR/churn/failures/utilization basics).
- Audit logging + RBAC + HIPAA baseline controls.

## Phase 2 (4–8 months): Multi-Physician + Multi-Location
- Location/provider scoping and workload routing.
- Advanced scheduling templates and cross-coverage.
- Employer group billing automation and renewals.
- Stronger data partitioning and role matrices.
- Expanded KPI segmentation by provider/location/group.

## Phase 3 (8–14 months): Advanced Automation + AI Ops
- AI triage and protocol workflows with human-in-the-loop signoff.
- Proactive outreach campaigns based on risk/utilization patterns.
- AI-assisted inbox prioritization and SLA breach prediction.
- Advanced revenue leakage detection and dunning optimization.

## Phase 4 (14+ months): Commercial-Grade Platform
- Multi-tenant architecture and tenant isolation hardening.
- Configurable workflows/forms/plan templates per clinic tenant.
- Marketplace of integrations and partner APIs.
- SOC 2 Type II + optional HITRUST trajectory.

---

## 5) Phase 1 Implementation (Concrete)

## 5.1 Exact Tech Stack
- **Frontend**: Next.js 14, TypeScript, Tailwind, TanStack Query, Zustand.
- **Mobile**: React Native (Expo), TypeScript.
- **Backend**: NestJS, TypeScript, Prisma ORM.
- **DB**: PostgreSQL 15.
- **Queue/Eventing**: AWS SQS + SNS (or RabbitMQ if self-hosting preferred).
- **Cache/locks**: Redis.
- **Auth**: Auth0 (OIDC) + JWT + RBAC claims.
- **Infra**: AWS ECS/Fargate, RDS Postgres, ElastiCache Redis, S3, CloudWatch.
- **Observability**: OpenTelemetry + Datadog/Grafana.
- **CI/CD**: GitHub Actions + Terraform.

## 5.2 Database Schema (Phase 1 Core)

### Identity + Clinical Core
- `users` (id, org_id, role, email, mfa_enabled, status)
- `patients` (id, org_id, mrn, legal_name, dob, sex, contact_json, deceased_at)
- `encounters` (id, patient_id, provider_id, location_id, type, started_at, status)
- `clinical_notes` (id, encounter_id, author_id, note_type, content_json, signed_at)
- `medications` (id, patient_id, rxnorm_code, name, dose, status)
- `lab_orders` (id, patient_id, ordered_by, vendor, status, ordered_at)
- `lab_results` (id, lab_order_id, loinc_code, value, unit, ref_range, abnormal_flag)
- `tasks` (id, org_id, patient_id, assignee_id, source, priority, due_at, status)
- `message_threads` / `messages` (thread metadata + message bodies/attachments)

### Membership + Billing
- `members` (id, patient_id, member_since, primary_location_id)
- `plans` (id, stripe_price_id, name, interval, price_cents, active)
- `addons` (id, stripe_price_id, name, billing_type, active)
- `memberships` (id, member_id, state, start_at, end_at, grace_until, employer_group_id nullable)
- `family_links` (id, primary_member_id, dependent_member_id, relationship, guardian_user_id)
- `subscriptions` (id, membership_id, stripe_subscription_id, status, current_period_start, current_period_end, cancel_at_period_end)
- `subscription_items` (id, subscription_id, item_type[plan|addon], ref_id, stripe_subscription_item_id, quantity)
- `invoices` (id, subscription_id, stripe_invoice_id, amount_due_cents, amount_paid_cents, status, due_at, paid_at)
- `invoice_lines` (id, invoice_id, stripe_line_id, description, amount_cents, type)
- `payments` (id, invoice_id, stripe_payment_intent_id, stripe_charge_id, amount_cents, status, paid_at)
- `refunds` (id, payment_id, stripe_refund_id, amount_cents, reason, created_at)
- `coupons` (id, stripe_coupon_id, code, discount_type, discount_value, duration)
- `dunning_cases` (id, membership_id, failure_count, status, next_retry_at, last_notice_at)
- `employer_groups` (id, name, billing_mode[seat|roster], min_commitment, contract_start, contract_end)
- `employer_roster` (id, employer_group_id, member_id, effective_start, effective_end, status)

### Platform Reliability + Audit
- `webhook_events_raw` (id, provider, event_id, event_type, payload_json, received_at, signature_valid, process_status, error)
- `domain_events` (id, event_type, aggregate_type, aggregate_id, payload_json, occurred_at)
- `ledger_entries` (id, org_id, entry_type, reference_type, reference_id, debit_cents, credit_cents, currency, occurred_at)
- `audit_logs` (id, actor_id, action, resource_type, resource_id, before_json, after_json, ip, user_agent, at)

## 5.3 API Structure (Phase 1)

```text
/apps/api/src
  /modules
    /auth
    /patients
    /emr
    /messaging
    /scheduling
    /membership
    /billing
    /employer
    /analytics
    /ai
    /integrations
      /stripe
```

### Representative Routes
- `POST /v1/auth/login`
- `GET /v1/patients/:id`
- `POST /v1/encounters`
- `POST /v1/messages/threads/:id/messages`
- `GET /v1/memberships/:memberId`
- `POST /v1/memberships/:memberId/change-plan`
- `POST /v1/billing/checkout-session`
- `GET /v1/billing/invoices?memberId=`
- `POST /v1/stripe/webhooks`
- `GET /v1/analytics/kpis/overview`
- `GET /v1/analytics/cohorts/retention`

## 5.4 Initial Repo Scaffold (AI-agent friendly)

```text
/emr-platform
  /apps
    /web-patient        (Next.js)
    /web-internal       (Next.js)
    /mobile-patient     (Expo)
    /api                (NestJS)
    /worker             (NestJS/SQS consumers)
  /packages
    /ui                 (shared components)
    /types              (shared TypeScript models)
    /config             (eslint, tsconfig, env schema)
    /analytics-sql      (versioned SQL views)
  /infra
    /terraform
    /docker
  /docs
    /adr
    /runbooks
```

Key starter files:
- `apps/api/src/modules/integrations/stripe/stripe.webhook.controller.ts`
- `apps/api/src/modules/membership/membership.service.ts`
- `apps/api/src/modules/billing/dunning.service.ts`
- `apps/worker/src/consumers/webhook-events.consumer.ts`
- `packages/analytics-sql/kpi_views.sql`
- `docs/adr/0001-modular-monolith.md`

## 5.5 Minimal KPI Dashboard Spec (Phase 1)

### KPI Cards
- Total members
- Active members
- Trialing members
- Past due + grace count
- New signups (period)
- Cancellations (period)
- MRR
- Gross churn %
- Failed payments (period)
- Dunning recovery rate
- Messages/member
- Visits/member
- Median first-response time

### Core Queries (examples)
- **MRR**: sum active recurring subscription item monthly equivalents.
- **Gross churn**: canceled members during period / active members at period start.
- **Dunning recovery**: recovered past_due within N days / total past_due cases.
- **Utilization**: message/encounter counts normalized per active member.

### Refresh Cadence
- Event-driven increments on webhook/domain events.
- Materialized KPI views refreshed every 1–5 minutes.
- Dashboard API serves pre-aggregated views + drill-down queries.

---

## Recommended Immediate Next Steps (Execution)
1. Finalize Phase 1 data model and membership state transition rules in ADR docs.
2. Implement Stripe webhook ingestion + idempotent processor first (critical backbone).
3. Build membership eligibility middleware used by messaging/scheduling endpoints.
4. Ship KPI v1 on top of event-fed aggregates.
5. Add AI copilots only after observability + audit pipeline is stable.
