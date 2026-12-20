\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email) values
 ('f3600000-0000-4000-8000-000000000001','v36-owner@example.invalid'),
 ('f3600000-0000-4000-8000-000000000002','v36-editor@example.invalid'),
 ('f3600000-0000-4000-8000-000000000003','v36-viewer@example.invalid'),
 ('f3600000-0000-4000-8000-000000000004','v36-stranger@example.invalid');
insert into public.trips(id,owner_id,title,destination_text,start_date,end_date)
values ('f3600000-0000-4000-8000-000000000010','f3600000-0000-4000-8000-000000000001','private fixture','test',current_date,current_date+1);
insert into public.collaborators(trip_id,user_id,role) values
 ('f3600000-0000-4000-8000-000000000010','f3600000-0000-4000-8000-000000000001','owner'),
 ('f3600000-0000-4000-8000-000000000010','f3600000-0000-4000-8000-000000000002','editor'),
 ('f3600000-0000-4000-8000-000000000010','f3600000-0000-4000-8000-000000000003','viewer')
 on conflict(trip_id,user_id) do nothing;
set local role anon;
do $$ begin
 if public.share_preview('f3600000-0000-4000-8000-000000000010','invite') is not null
 or public.share_preview('f3600000-0000-4000-8000-000000000010','read') is not null then raise exception 'private preview leaked'; end if;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"f3600000-0000-4000-8000-000000000002","role":"authenticated"}';
do $$ begin
 if not public.can_write_trip_photo('f3600000-0000-4000-8000-000000000010/photo.jpg') then raise exception 'editor denied'; end if;
 if public.can_write_trip_photo('invalid/photo.jpg') or public.can_write_trip_photo('f3600000-0000-4000-8000-000000000010/nested/photo.jpg') then raise exception 'bad path allowed'; end if;
end $$;
insert into storage.objects(bucket_id,name) values ('trip-photos','f3600000-0000-4000-8000-000000000010/photo.jpg');
set local request.jwt.claims = '{"sub":"f3600000-0000-4000-8000-000000000003","role":"authenticated"}';
do $$ begin
 if public.can_write_trip_photo('f3600000-0000-4000-8000-000000000010/photo.jpg') or exists(select 1 from storage.objects where bucket_id='trip-photos') then raise exception 'viewer has write/list access'; end if;
 begin
  insert into storage.objects(bucket_id,name) values ('trip-photos','f3600000-0000-4000-8000-000000000010/viewer.jpg');
  raise exception 'viewer upload unexpectedly allowed';
 exception when insufficient_privilege then null;
 end;
 delete from storage.objects where bucket_id='trip-photos';
 if found then raise exception 'viewer deleted photo'; end if;
end $$;
set local request.jwt.claims = '{"sub":"f3600000-0000-4000-8000-000000000004","role":"authenticated"}';
do $$ begin
 if public.can_write_trip_photo('f3600000-0000-4000-8000-000000000010/photo.jpg') then raise exception 'stranger allowed'; end if;
 if public.share_preview('f3600000-0000-4000-8000-000000000010','invite') is not null then raise exception 'private preview leaked to stranger'; end if;
end $$;
set local request.jwt.claims = '{"sub":"f3600000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$ begin
 delete from storage.objects where bucket_id='trip-photos' and name='f3600000-0000-4000-8000-000000000010/photo.jpg';
 if not found then raise exception 'owner could not delete'; end if;
end $$;
reset role;
-- A private photo is readable by a current viewer, but not a stranger.
insert into storage.objects(bucket_id,name) values ('trip-photos-private','f3600000-0000-4000-8000-000000000010/private.jpg');
set local role authenticated;
set local request.jwt.claims = '{"sub":"f3600000-0000-4000-8000-000000000003","role":"authenticated"}';
do $$ begin
 if not exists(select 1 from storage.objects where bucket_id='trip-photos-private') then raise exception 'viewer private photo denied'; end if;
end $$;
set local request.jwt.claims = '{"sub":"f3600000-0000-4000-8000-000000000004","role":"authenticated"}';
do $$ begin
 if exists(select 1 from storage.objects where bucket_id='trip-photos-private') then raise exception 'private photo leaked'; end if;
end $$;
reset role;
set local role anon;
do $$ begin
 if exists(select 1 from storage.objects where bucket_id='trip-photos-private') then raise exception 'anonymous private photo leaked'; end if;
end $$;
reset role;
-- A transaction receipt must return the same result without repeating the mutation.
set local role authenticated;
set local request.jwt.claims = '{"sub":"f3600000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$ declare a jsonb; b jsonb; begin
 a := public.editor_write_once('f3600000-0000-4000-8000-000000000099','update_trip','{"p_trip":"f3600000-0000-4000-8000-000000000010","p_patch":{"title":"receipt fixture"}}');
 b := public.editor_write_once('f3600000-0000-4000-8000-000000000099','update_trip','{"p_trip":"f3600000-0000-4000-8000-000000000010","p_patch":{"title":"receipt fixture"}}');
 if a is distinct from b then raise exception 'receipt mismatch'; end if;
 begin
  perform public.editor_write_once('f3600000-0000-4000-8000-000000000099','update_trip','{"p_trip":"f3600000-0000-4000-8000-000000000010","p_patch":{"title":"different"}}');
  raise exception 'unexpected replay success';
 exception when others then if sqlerrm <> 'operation_mismatch' then raise; end if;
 end;
end $$;
reset role;
update public.trips set visibility='link' where id='f3600000-0000-4000-8000-000000000010';
set local role anon;
do $$ begin
 if public.share_preview('f3600000-0000-4000-8000-000000000010','invite') is not null or public.share_preview('f3600000-0000-4000-8000-000000000010','read') is null then raise exception 'link preview policy incorrect'; end if;
end $$;
reset role;
rollback;
\echo PASS v36 preview and storage policy assertions
