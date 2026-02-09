# ADR 0001: Modular Monolith for Phase 1

## Status
Accepted

## Context
Phase 1 must ship quickly for a single DPC clinic while handling HIPAA controls, Stripe webhook reliability, and membership-aware feature gating.

## Decision
Use a modular monolith backend with clear domain modules and event-driven processing.

## Consequences
- Faster end-to-end delivery and simpler operations than microservices.
- Strong internal boundaries preserve migration path to services later.
- Stripe webhook ingestion and idempotent processing can be implemented centrally.
