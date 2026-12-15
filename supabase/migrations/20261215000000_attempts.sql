-- Hourly limits for the Edge Function (creating museums, trying recovery codes). Edge Functions keep no
-- memory between requests, so tries are counted here. Only a hash of "what | who" is stored, never an
-- address, and counts older than an hour are deleted. Safe to run again.

create table if not exists public.attempts (
  bucket     text primary key,
  tries      integer not null default 1,
  started_at timestamptz not null default now()
);
alter table public.attempts enable row level security; -- no policy: closed to the public roles
revoke all on table public.attempts from public, anon, authenticated;
grant all on table public.attempts to service_role;

-- Counts one try; false once `max` tries were used within the hour.
create or replace function public.take_attempt(payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.attempts where started_at < now() - interval '1 hour';
  insert into public.attempts as a (bucket) values (payload->>'bucket')
  on conflict (bucket) do update set tries = a.tries + 1
  returning tries into n;
  return to_jsonb(n <= (payload->>'max')::integer);
end $$;

revoke execute on function public.take_attempt(jsonb) from public, anon, authenticated;
grant execute on function public.take_attempt(jsonb) to service_role;
