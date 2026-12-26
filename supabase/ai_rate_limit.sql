-- Run once in oop-learning-db SQL Editor. Public requests have a global daily budget.
create table if not exists public.la_ai_daily_usage (
  usage_day date primary key,
  calls integer not null default 0
);
alter table public.la_ai_daily_usage enable row level security;
revoke all on public.la_ai_daily_usage from public, anon, authenticated;
create or replace function public.la_ai_take_slot() returns boolean
language plpgsql security definer set search_path = pg_catalog, public as $$
declare accepted integer;
begin
  insert into public.la_ai_daily_usage(usage_day,calls)
  values ((now() at time zone 'UTC')::date,1)
  on conflict (usage_day) do update set calls=public.la_ai_daily_usage.calls+1
  where public.la_ai_daily_usage.calls<50
  returning calls into accepted;
  return accepted is not null;
end;
$$;
revoke all on function public.la_ai_take_slot() from public, anon, authenticated;
grant execute on function public.la_ai_take_slot() to service_role;
