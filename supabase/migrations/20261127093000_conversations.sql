create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index conversations_user_organization_updated_idx
  on public.conversations (user_id, organization_id, updated_at desc);
create index conversations_organization_id_idx on public.conversations (organization_id);

alter table public.conversations enable row level security;

create policy conversations_select on public.conversations
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and organization_id in (select private.member_organization_ids())
  );

create policy conversations_insert on public.conversations
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and organization_id in (select private.member_organization_ids())
  );

create policy conversations_delete on public.conversations
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    and organization_id in (select private.member_organization_ids())
  );

grant select, delete on public.conversations to authenticated;
grant insert (organization_id, title) on public.conversations to authenticated;

create table public.conversation_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content jsonb not null check (jsonb_typeof(content) in ('string', 'array')),
  activity jsonb check (activity is null or jsonb_typeof(activity) = 'object'),
  created_at timestamptz not null default now(),
  check (octet_length(content::text) <= 100000)
);

create index conversation_messages_conversation_idx
  on public.conversation_messages (conversation_id, id);

alter table public.conversation_messages enable row level security;

create policy conversation_messages_select on public.conversation_messages
  for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_messages.conversation_id
    )
  );

create policy conversation_messages_insert on public.conversation_messages
  for insert to authenticated
  with check (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_messages.conversation_id
    )
  );

grant select on public.conversation_messages to authenticated;
grant insert (conversation_id, role, content, activity)
  on public.conversation_messages to authenticated;

create function private.touch_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations
  set updated_at = now()
  where id = new.conversation_id;
  return null;
end;
$$;

revoke execute on function private.touch_conversation() from public;

create trigger touch_conversation
  after insert on public.conversation_messages
  for each row execute function private.touch_conversation();

create table public.assistant_proposals (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations on delete cascade,
  tool_use_id text not null check (char_length(tool_use_id) <= 200),
  tool text not null check (char_length(tool) <= 100),
  input jsonb not null check (jsonb_typeof(input) = 'object' and octet_length(input::text) <= 100000),
  summary text not null check (char_length(summary) <= 1000),
  fields jsonb not null check (jsonb_typeof(fields) = 'array' and octet_length(fields::text) <= 100000),
  confirm_label text not null check (char_length(confirm_label) <= 100),
  status text not null default 'pending'
    check (status in ('pending', 'confirming', 'confirmed', 'failed', 'cancelled')),
  href text check (href ~ '^/[^/\\]'),
  expires_at timestamptz not null default now() + interval '15 minutes',
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (conversation_id, tool_use_id)
);

alter table public.assistant_proposals enable row level security;

create policy assistant_proposals_select on public.assistant_proposals
  for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = assistant_proposals.conversation_id
    )
  );

create policy assistant_proposals_insert on public.assistant_proposals
  for insert to authenticated
  with check (
    exists (
      select 1 from public.conversations c
      where c.id = assistant_proposals.conversation_id
    )
  );

grant select on public.assistant_proposals to authenticated;
grant insert (conversation_id, tool_use_id, tool, input, summary, fields, confirm_label)
  on public.assistant_proposals to authenticated;

create function private.claim_proposal(proposal_id uuid, organization_id uuid)
returns table (tool text, input jsonb)
language sql
security definer
set search_path = ''
as $$
  update public.assistant_proposals p
  set status = 'confirming'
  from public.conversations c
  where p.id = claim_proposal.proposal_id
    and c.id = p.conversation_id
    and c.user_id = (select auth.uid())
    and c.organization_id = claim_proposal.organization_id
    and c.organization_id in (select private.member_organization_ids())
    and p.status = 'pending'
    and p.expires_at > now()
  returning p.tool, p.input
$$;

create function private.finish_proposal(
  proposal_id uuid, succeeded boolean, href text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.assistant_proposals p
  set
    status = case when finish_proposal.succeeded then 'confirmed' else 'failed' end,
    href = case when finish_proposal.succeeded then finish_proposal.href end,
    decided_at = now()
  from public.conversations c
  where p.id = finish_proposal.proposal_id
    and c.id = p.conversation_id
    and c.user_id = (select auth.uid())
    and c.organization_id in (select private.member_organization_ids())
    and p.status = 'confirming'
$$;

create function private.cancel_proposal(proposal_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with cancelled as (
    update public.assistant_proposals p
    set status = 'cancelled', decided_at = now()
    from public.conversations c
    where p.id = cancel_proposal.proposal_id
      and c.id = p.conversation_id
      and c.user_id = (select auth.uid())
      and c.organization_id in (select private.member_organization_ids())
      and p.status = 'pending'
    returning p.id
  )
  select exists (select 1 from cancelled)
$$;

revoke execute on function private.claim_proposal(uuid, uuid) from public;
revoke execute on function private.finish_proposal(uuid, boolean, text) from public;
revoke execute on function private.cancel_proposal(uuid) from public;
grant execute on function private.claim_proposal(uuid, uuid) to authenticated;
grant execute on function private.finish_proposal(uuid, boolean, text) to authenticated;
grant execute on function private.cancel_proposal(uuid) to authenticated;

create function public.claim_proposal(proposal_id uuid, organization_id uuid)
returns table (tool text, input jsonb)
language sql
security invoker
set search_path = ''
begin atomic
  select * from private.claim_proposal(claim_proposal.proposal_id, claim_proposal.organization_id);
end;

create function public.finish_proposal(
  proposal_id uuid, succeeded boolean, href text default null
)
returns void
language sql
security invoker
set search_path = ''
begin atomic
  select private.finish_proposal(
    finish_proposal.proposal_id, finish_proposal.succeeded, finish_proposal.href
  );
end;

create function public.cancel_proposal(proposal_id uuid)
returns boolean
language sql
security invoker
set search_path = ''
begin atomic
  select private.cancel_proposal(cancel_proposal.proposal_id);
end;

revoke execute on function public.claim_proposal(uuid, uuid) from public;
revoke execute on function public.finish_proposal(uuid, boolean, text) from public;
revoke execute on function public.cancel_proposal(uuid) from public;
grant execute on function public.claim_proposal(uuid, uuid) to authenticated;
grant execute on function public.finish_proposal(uuid, boolean, text) to authenticated;
grant execute on function public.cancel_proposal(uuid) to authenticated;
