create policy organizations_delete on public.organizations
  for delete to authenticated
  using (id in (select private.organization_ids_with_role('{owner}')));

grant delete on public.organizations to authenticated;

create function private.decline_invitation(invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  invitation public.invitations;
begin
  if caller is null then
    raise exception 'invitation not available' using errcode = 'IV001';
  end if;

  select i.* into invitation
  from public.invitations i
  where i.id = invitation_id
    and i.email = lower((select auth.email()))
    and i.accepted_at is null
    and i.expires_at > now()
    and exists (
      select 1
      from auth.users u
      where u.id = caller
        and u.email_confirmed_at is not null
        and lower(u.email) = i.email
    )
  for update of i;

  if not found then
    raise exception 'invitation not available' using errcode = 'IV001';
  end if;

  delete from public.invitations where id = invitation.id;
end
$$;

revoke execute on function private.decline_invitation(uuid) from public;
grant execute on function private.decline_invitation(uuid) to authenticated;

create function public.decline_invitation(invitation_id uuid)
returns void
language sql
security invoker
set search_path = ''
begin atomic
  select private.decline_invitation(invitation_id);
end;

revoke execute on function public.decline_invitation(uuid) from public;
grant execute on function public.decline_invitation(uuid) to authenticated;

create function private.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
begin
  if caller is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  delete from auth.users where id = caller;
end
$$;

revoke execute on function private.delete_account() from public;
grant execute on function private.delete_account() to authenticated;

create function public.delete_account()
returns void
language sql
security invoker
set search_path = ''
begin atomic
  select private.delete_account();
end;

revoke execute on function public.delete_account() from public;
grant execute on function public.delete_account() to authenticated;
