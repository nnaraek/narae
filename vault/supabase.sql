-- 비밀번호 금고 동기화용 서버 스키마
-- 서버에는 "암호문"만 저장됩니다. 서버(와 운영자)는 내용을 읽을 수 없습니다.
-- 테이블은 RLS로 잠겨 있고, 아래 4개 함수(RPC)로만 접근합니다. (Supabase Auth를 쓰지 않음)
-- 함수는 id + 토큰을 모두 확인하며, 토큰은 해시(sha256)로만 저장됩니다.

create table if not exists public.vault_blobs (
  id         text primary key check (id ~ '^[0-9a-f]{32}$'),
  auth_hash  text not null,
  salt       text not null,
  iter       int  not null,
  iv         text not null,
  ct         text not null check (length(ct) <= 2000000),
  version    int  not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.vault_blobs enable row level security;   -- 정책 없음 = 직접 접근 전부 거부
revoke all on public.vault_blobs from anon, authenticated;

create or replace function public.vault_get(p_id text, p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare r public.vault_blobs;
begin
  select * into r from public.vault_blobs where id = p_id;
  if not found then return json_build_object('exists', false); end if;
  if r.auth_hash <> encode(sha256(convert_to(p_token, 'utf8')), 'hex') then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  return json_build_object('exists', true, 'salt', r.salt, 'iter', r.iter,
                           'iv', r.iv, 'ct', r.ct, 'version', r.version);
end $$;

create or replace function public.vault_put(
  p_id text, p_token text, p_salt text, p_iter int, p_iv text, p_ct text, p_expected int)
returns json language plpgsql security definer set search_path = public as $$
declare
  r public.vault_blobs;
  h text := encode(sha256(convert_to(p_token, 'utf8')), 'hex');
begin
  select * into r from public.vault_blobs where id = p_id for update;
  if not found then
    if p_expected <> 0 then return json_build_object('ok', false, 'conflict', true); end if;
    begin
      insert into public.vault_blobs (id, auth_hash, salt, iter, iv, ct, version)
      values (p_id, h, p_salt, p_iter, p_iv, p_ct, 1);
    exception when unique_violation then
      return json_build_object('ok', false, 'conflict', true);
    end;
    return json_build_object('ok', true, 'version', 1);
  end if;
  if r.auth_hash <> h then raise exception 'unauthorized' using errcode = '28000'; end if;
  if r.version <> p_expected then return json_build_object('ok', false, 'conflict', true); end if;
  update public.vault_blobs
     set salt = p_salt, iter = p_iter, iv = p_iv, ct = p_ct,
         version = r.version + 1, updated_at = now()
   where id = p_id;
  return json_build_object('ok', true, 'version', r.version + 1);
end $$;

create or replace function public.vault_delete(p_id text, p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare r public.vault_blobs;
begin
  select * into r from public.vault_blobs where id = p_id for update;
  if not found then return json_build_object('ok', true); end if;
  if r.auth_hash <> encode(sha256(convert_to(p_token, 'utf8')), 'hex') then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  delete from public.vault_blobs where id = p_id;
  return json_build_object('ok', true);
end $$;

revoke all on function public.vault_get(text, text) from public;
revoke all on function public.vault_put(text, text, text, int, text, text, int) from public;
revoke all on function public.vault_delete(text, text) from public;
grant execute on function public.vault_get(text, text) to anon;
grant execute on function public.vault_put(text, text, text, int, text, text, int) to anon;
grant execute on function public.vault_delete(text, text) to anon;
