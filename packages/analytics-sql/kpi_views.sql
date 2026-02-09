-- Phase 1 KPI materialized views

create materialized view if not exists kpi_member_counts as
select
  count(*) as total_members,
  count(*) filter (where state = 'active') as active_members,
  count(*) filter (where state = 'trialing') as trialing_members,
  count(*) filter (where state in ('past_due', 'grace')) as at_risk_members
from memberships;

create materialized view if not exists kpi_revenue as
select
  date_trunc('month', now()) as period_month,
  coalesce(sum(case when status in ('open', 'paid') then amount_due_cents else 0 end), 0) as mrr_cents,
  coalesce(sum(case when status = 'paid' then amount_paid_cents else 0 end), 0) as cash_collected_cents
from invoices
where due_at >= date_trunc('month', now())
  and due_at < (date_trunc('month', now()) + interval '1 month');

create materialized view if not exists kpi_churn as
with windowed as (
  select *
  from memberships
  where end_at is not null
    and end_at >= (current_date - interval '30 days')
)
select
  count(*) as cancellations_30d,
  count(*) filter (where state = 'canceled') as explicit_churn_30d
from windowed;

create materialized view if not exists kpi_dunning as
select
  count(*) as dunning_cases,
  count(*) filter (where status = 'past_due') as past_due_cases,
  count(*) filter (where status = 'grace') as grace_cases,
  count(*) filter (where status = 'none') as recovered_cases
from dunning_cases;
