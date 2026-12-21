-- Extend the explicit allowlist to editor and ledger writes; existing RPC authorization remains in force.
create or replace function public.editor_write_once(p_operation uuid, p_action text, p_args jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_result jsonb; v_old public.editor_write_receipts;
begin
  if v_user is null or p_operation is null or p_args is null then raise exception 'not_signed_in'; end if;
  if p_action not in ('add_memo','duplicate_item','toggle_stamp','add_day','add_item','update_item','delete_item','move_item','set_visit','set_experience','delete_memo','update_trip','remove_day','set_day_subtitle','create_stamp_type','delete_stamp_type','set_share_page','set_visibility','remove_collaborator','revoke_invites','expense_save','expense_delete','split_enable','fx_rate_set','settlement_mark','settlement_undo','participant_remove') then raise exception 'invalid_action'; end if;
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
    when 'add_item' then select to_jsonb(public.add_item((p_args->>'p_trip')::uuid,(p_args->>'p_day')::uuid,(p_args->>'p_kind')::public.item_kind,p_args->>'p_title',(p_args->>'p_after')::uuid)) into v_result;
    when 'update_item' then select to_jsonb(public.update_item((p_args->>'p_item')::uuid,p_args->'p_patch',coalesce(p_args->'p_base','{}'::jsonb))) into v_result;
    when 'delete_item' then select to_jsonb(public.delete_item((p_args->>'p_item')::uuid)) into v_result;
    when 'move_item' then select to_jsonb(public.move_item((p_args->>'p_item')::uuid,(p_args->>'p_day')::uuid,(p_args->>'p_index')::int)) into v_result;
    when 'set_visit' then select to_jsonb(public.set_visit((p_args->>'p_item')::uuid,(p_args->>'p_status')::public.visit_status,(p_args->>'p_actual_minor')::bigint)) into v_result;
    when 'set_experience' then select to_jsonb(public.set_experience((p_args->>'p_item')::uuid,(p_args->>'p_stay_min')::int,(p_args->>'p_queue_min')::int)) into v_result;
    when 'delete_memo' then select to_jsonb(public.delete_memo((p_args->>'p_memo')::uuid)) into v_result;
    when 'update_trip' then select to_jsonb(public.update_trip((p_args->>'p_trip')::uuid,p_args->'p_patch')) into v_result;
    when 'remove_day' then select to_jsonb(public.remove_day((p_args->>'p_trip')::uuid,(p_args->>'p_day')::uuid)) into v_result;
    when 'set_day_subtitle' then select to_jsonb(public.set_day_subtitle((p_args->>'p_day')::uuid,p_args->>'p_text')) into v_result;
    when 'create_stamp_type' then select to_jsonb(public.create_stamp_type((p_args->>'p_trip')::uuid,p_args->>'p_label',p_args->>'p_ink')) into v_result;
    when 'delete_stamp_type' then select to_jsonb(public.delete_stamp_type((p_args->>'p_stamp')::uuid)) into v_result;
    when 'set_share_page' then select to_jsonb(public.set_share_page((p_args->>'p_trip')::uuid,p_args->>'p_subtitle',array(select jsonb_array_elements_text(coalesce(nullif(p_args->'p_notes','null'::jsonb),'[]'::jsonb))),p_args->>'p_theme')) into v_result;
    when 'set_visibility' then select to_jsonb(public.set_visibility((p_args->>'p_trip')::uuid,(p_args->>'p_visibility')::public.trip_visibility,coalesce((p_args->>'p_agree_public_license')::boolean,false))) into v_result;
    when 'remove_collaborator' then select to_jsonb(public.remove_collaborator((p_args->>'p_trip')::uuid,(p_args->>'p_user')::uuid)) into v_result;
    when 'revoke_invites' then select to_jsonb(public.revoke_invites((p_args->>'p_trip')::uuid,coalesce((p_args->>'p_remove_members')::boolean,true))) into v_result;
    when 'expense_save' then select to_jsonb(public.expense_save((p_args->>'p_trip')::uuid,p_args->'p')) into v_result;
    when 'expense_delete' then select to_jsonb(public.expense_delete((p_args->>'p_id')::uuid)) into v_result;
    when 'split_enable' then select to_jsonb(public.split_enable((p_args->>'p_trip')::uuid)) into v_result;
    when 'fx_rate_set' then select to_jsonb(public.fx_rate_set((p_args->>'p_trip')::uuid,p_args->>'p_currency',(p_args->>'p_rate')::numeric)) into v_result;
    when 'settlement_mark' then select to_jsonb(public.settlement_mark((p_args->>'p_trip')::uuid,(p_args->>'p_from')::uuid,(p_args->>'p_to')::uuid,(p_args->>'p_amount_minor')::bigint,p_args->>'p_currency')) into v_result;
    when 'settlement_undo' then select to_jsonb(public.settlement_undo((p_args->>'p_id')::uuid)) into v_result;
    when 'participant_remove' then select to_jsonb(public.participant_remove((p_args->>'p_id')::uuid)) into v_result;
  end case;
  update public.editor_write_receipts set result=v_result where user_id=v_user and operation_id=p_operation;
  return v_result;
end $$;
revoke all on function public.editor_write_once(uuid,text,jsonb) from public, anon;
grant execute on function public.editor_write_once(uuid,text,jsonb) to authenticated;
