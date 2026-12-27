create table if not exists public.profile_activation_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  request_message text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);

create unique index if not exists profile_activation_requests_one_pending_idx
  on public.profile_activation_requests (profile_id)
  where status = 'pending';

create index if not exists profile_activation_requests_status_created_idx
  on public.profile_activation_requests (status, created_at desc);

alter table public.profile_activation_requests enable row level security;
revoke all on public.profile_activation_requests from anon, authenticated;
grant select, insert, update on public.profile_activation_requests to service_role;
