-- Apply before deploying learning-assistant. One slot reserves both Gemini calls.
begin;
create table if not exists public.la_ai_daily_usage (
  usage_day date primary key,
  calls integer not null default 0
);
alter table public.la_ai_daily_usage enable row level security;
revoke all on public.la_ai_daily_usage from public, anon, authenticated;

create table if not exists public.la_ai_window (
  id uuid primary key default gen_random_uuid(),
  expires_at timestamptz not null,
  input_tokens integer not null default 34000
);
alter table public.la_ai_window enable row level security;
revoke all on public.la_ai_window from public, anon, authenticated;

create or replace function public.la_ai_reserve() returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  ts timestamptz;
  today date;
  next_day timestamptz;
  slot_id uuid;
  retry_at timestamptz;
begin
  -- Serialize admission across Edge workers, including the first request of a day.
  perform pg_advisory_xact_lock(71624091);
  ts := clock_timestamp();
  today := (ts at time zone 'America/Los_Angeles')::date;
  next_day := (today + 1)::timestamp at time zone 'America/Los_Angeles';
  if exists (select 1 from public.la_ai_daily_usage where usage_day = today and calls >= 220) then
    return jsonb_build_object('limit', 'day', 'retryAfter', ceil(extract(epoch from next_day-ts)));
  end if;

  delete from public.la_ai_window where expires_at <= ts;
  select min(expires_at) into retry_at from public.la_ai_window
    having count(*) >= 6 or coalesce(sum(input_tokens), 0) + 34000 > 210000;
  if retry_at is not null then
    return jsonb_build_object('limit', 'minute', 'retryAfter', ceil(extract(epoch from retry_at-ts)));
  end if;

  insert into public.la_ai_daily_usage(usage_day,calls) values (today,1)
    on conflict (usage_day) do update set calls=public.la_ai_daily_usage.calls+1;
  -- Hold for the request deadline plus one minute even if the worker is interrupted.
  insert into public.la_ai_window(expires_at) values (ts + interval '150 seconds')
    returning id into slot_id;
  return jsonb_build_object('id',slot_id);
end;
$$;

create or replace function public.la_ai_finish(slot_id uuid, tokens integer) returns void
language sql security definer set search_path = pg_catalog, public as $$
  update public.la_ai_window
  set expires_at = clock_timestamp() + interval '60 seconds',
      input_tokens = coalesce(tokens, input_tokens)
  where id = slot_id;
$$;

-- Older deployed workers still need a boolean during rollout.
create or replace function public.la_ai_take_slot() returns boolean
language sql security definer set search_path = pg_catalog, public as $$
  select public.la_ai_reserve() ? 'id';
$$;
revoke all on function public.la_ai_take_slot(), public.la_ai_reserve(), public.la_ai_finish(uuid,integer)
  from public, anon, authenticated;
grant execute on function public.la_ai_take_slot(), public.la_ai_reserve(), public.la_ai_finish(uuid,integer)
  to service_role;
notify pgrst, 'reload schema';
commit;
