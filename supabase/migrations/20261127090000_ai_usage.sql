alter table private.plans add column ai_message_limit integer check (ai_message_limit > 0);

update private.plans
set ai_message_limit = case id when 'free' then 50 when 'pro' then 1000 else 5000 end;

alter table private.plans alter column ai_message_limit set not null;

create table private.ai_usage (
  organization_id uuid not null references public.organizations on delete cascade,
  period date not null,
  used integer not null default 0 check (used >= 0),
  primary key (organization_id, period)
);

alter table private.ai_usage enable row level security;

create function private.reserve_ai_message(organization_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  message_limit integer;
  count_after integer;
begin
  if caller is null or not exists (
    select 1
    from public.memberships m
    where m.organization_id = reserve_ai_message.organization_id and m.user_id = caller
  ) then
    raise exception 'not a member of this organization' using errcode = '42501';
  end if;

  select p.ai_message_limit into message_limit
  from private.plans p
  where p.id = private.organization_plan(reserve_ai_message.organization_id);

  insert into private.ai_usage as u (organization_id, period, used)
  values (
    reserve_ai_message.organization_id,
    date_trunc('month', now() at time zone 'utc')::date,
    1
  )
  on conflict on constraint ai_usage_pkey do update
    set used = u.used + 1
    where u.used < message_limit
  returning u.used into count_after;

  if count_after is null then
    raise exception 'AI message limit reached' using errcode = 'AL001';
  end if;

  return message_limit - count_after;
end
$$;

revoke execute on function private.reserve_ai_message(uuid) from public;
grant execute on function private.reserve_ai_message(uuid) to authenticated;

create function private.ai_usage_for(organization_id uuid)
returns table (used integer, message_limit integer, period date)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(u.used, 0),
    p.ai_message_limit,
    date_trunc('month', now() at time zone 'utc')::date
  from private.plans p
  left join private.ai_usage u
    on u.organization_id = ai_usage_for.organization_id
    and u.period = date_trunc('month', now() at time zone 'utc')::date
  where p.id = private.organization_plan(ai_usage_for.organization_id)
    and ai_usage_for.organization_id in (select private.member_organization_ids())
$$;

revoke execute on function private.ai_usage_for(uuid) from public;
grant execute on function private.ai_usage_for(uuid) to authenticated;

create function public.reserve_ai_message(organization_id uuid)
returns integer
language sql
security invoker
set search_path = ''
begin atomic
  select private.reserve_ai_message(reserve_ai_message.organization_id);
end;

revoke execute on function public.reserve_ai_message(uuid) from public;
grant execute on function public.reserve_ai_message(uuid) to authenticated;

create function public.ai_usage_for(organization_id uuid)
returns table (used integer, message_limit integer, period date)
language sql
stable
security invoker
set search_path = ''
begin atomic
  select * from private.ai_usage_for(ai_usage_for.organization_id);
end;

revoke execute on function public.ai_usage_for(uuid) from public;
grant execute on function public.ai_usage_for(uuid) to authenticated;
