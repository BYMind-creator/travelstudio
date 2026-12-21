-- Transactional receipts for retryable editor operations. Existing RPCs retain their own authorization.
create table public.editor_write_receipts (
  user_id uuid not null references auth.users(id) on delete cascade,
  operation_id uuid not null,
  action text not null,
  arguments jsonb not null,
  result jsonb,
  primary key(user_id, operation_id)
);
alter table public.editor_write_receipts enable row level security;
revoke all on public.editor_write_receipts from public, anon, authenticated;

create function public.editor_write_once(p_operation uuid, p_action text, p_args jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_result jsonb; v_old public.editor_write_receipts;
begin
  if v_user is null or p_operation is null or p_args is null then raise exception 'not_signed_in'; end if;
  if p_action not in ('add_memo','duplicate_item','toggle_stamp','add_day') then raise exception 'invalid_action'; end if;
  insert into public.editor_write_receipts(user_id,operation_id,action,arguments)
    values(v_user,p_operation,p_action,p_args) on conflict do nothing;
  if not found then
    select * into v_old from public.editor_write_receipts where user_id=v_user and operation_id=p_operation;
    if v_old.action <> p_action or v_old.arguments <> p_args then raise exception 'operation_mismatch'; end if;
    return v_old.result;
  end if;
  case p_action
    when 'add_memo' then select to_jsonb(public.add_memo((p_args->>'p_item')::uuid,p_args->>'p_body')) into v_result;
    when 'duplicate_item' then select to_jsonb(public.duplicate_item((p_args->>'p_item')::uuid)) into v_result;
    when 'toggle_stamp' then select to_jsonb(public.toggle_stamp((p_args->>'p_item')::uuid,(p_args->>'p_stamp')::uuid)) into v_result;
    when 'add_day' then select to_jsonb(public.add_day((p_args->>'p_trip')::uuid)) into v_result;
  end case;
  update public.editor_write_receipts set result=v_result where user_id=v_user and operation_id=p_operation;
  return v_result;
end $$;
revoke all on function public.editor_write_once(uuid,text,jsonb) from public, anon;
grant execute on function public.editor_write_once(uuid,text,jsonb) to authenticated;
