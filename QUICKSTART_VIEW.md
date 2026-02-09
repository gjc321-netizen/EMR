# Quickstart: How to See What This Looks Like

This repo currently contains backend/domain scaffolding (no full web UI wiring yet).

## 1) Inspect what was scaffolded

```bash
find apps -type f | sort
find packages -type f | sort
find docs -type f | sort
```

## 2) Run the local flow demo

```bash
node scripts_demo_phase1.js
```

What this demonstrates:
- Membership state transition (`active -> past_due`)
- Stripe-style webhook signature validation
- Webhook idempotency handling (duplicate event ignored as already processed)
- Dunning state evolution on failed payment event

## 3) Review KPI SQL views

```bash
cat packages/analytics-sql/kpi_views.sql
```

## 4) What’s missing before “real app preview”
- NestJS app bootstrap (`main.ts`, module wiring, DI setup)
- DB migrations / Prisma schema
- Next.js patient/internal frontends
- Auth provider integration and route guards
- Queue workers wired to real SQS/Rabbit

If you want, next step can be: generate a runnable `apps/api` NestJS app with `/v1/stripe/webhooks` live endpoint and a simple `/v1/analytics/kpis/overview` route.
