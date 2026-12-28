alter table public.membership_payments
  add column if not exists duration_months integer not null default 12,
  add column if not exists expires_at timestamptz;

update public.membership_payments
set expires_at = coalesce(paid_at, created_at, now())
  + make_interval(months => duration_months)
where status in ('paid', 'captured', 'completed')
  and expires_at is null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'membership_payments_duration_months_check'
      and conrelid = 'public.membership_payments'::regclass
  ) then
    alter table public.membership_payments
      add constraint membership_payments_duration_months_check
      check (duration_months > 0);
  end if;
end $$;

create index if not exists membership_payments_active_expiry_idx
  on public.membership_payments (user_id, expires_at desc)
  where status in ('paid', 'captured', 'completed');
