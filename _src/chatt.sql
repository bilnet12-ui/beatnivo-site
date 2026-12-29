-- Chatt i kundappen: ett privat rum per kund. Kunden ser bara sitt eget, Beatnivo ser alla.
create table public.meddelanden (
  id bigint generated always as identity primary key,
  kund_id uuid not null references public.kunder(id) on delete cascade,
  fran_kund boolean not null,
  text text not null default '' check (char_length(text) <= 2000),
  bild text unique check (char_length(bild) <= 120),
  skapad timestamptz not null default now(),
  check (text <> '' or bild is not null)
);
create index meddelanden_rum on public.meddelanden (kund_id, id desc);

create table public.chatt_last (
  kund_id uuid not null references public.kunder(id) on delete cascade,
  beatnivo boolean not null,
  sist bigint not null default 0,
  primary key (kund_id, beatnivo)
);

alter table public.meddelanden enable row level security;
alter table public.chatt_last enable row level security;
revoke all on public.meddelanden, public.chatt_last from anon, authenticated;
grant select on public.meddelanden, public.chatt_last to authenticated;
create policy meddelanden_las on public.meddelanden for select to authenticated
  using (kund_id = (select privat.min_kund()) or (select privat.ar_admin()));
create policy chatt_last_las on public.chatt_last for select to authenticated
  using (kund_id = (select privat.min_kund()) or (select privat.ar_admin()));

create function public.skicka_meddelande(p_text text, p_bild text default null, p_kund uuid default null)
returns bigint language plpgsql security definer set search_path to '' as $function$
declare adm boolean := privat.ar_admin(); k uuid := case when adm then p_kund else privat.min_kund() end; t text := btrim(coalesce(p_text, '')); i bigint;
begin
  if k is null then raise exception 'Du behöver logga in igen.' using errcode = '42501'; end if;
  if t = '' and p_bild is null then raise exception 'Skriv något eller välj en bild.' using errcode = '22023'; end if;
  if char_length(t) > 2000 then raise exception 'Texten är för lång. Högst 2 000 tecken.' using errcode = '22023'; end if;
  if p_bild is not null and (p_bild !~ ('^' || k::text || '/[0-9a-f-]{36}\.jpg$') or not exists (select 1 from storage.objects o where o.bucket_id = 'chatt' and o.name = p_bild)) then
    raise exception 'Bilden kom inte fram. Försök igen.' using errcode = '22023'; end if;
  if not adm and (select count(*) from public.meddelanden m where m.kund_id = k and m.fran_kund and m.skapad > now() - interval '1 day') >= 200 then
    raise exception 'Det blev många på en gång. Ring oss i stället.' using errcode = '22023'; end if;
  insert into public.meddelanden (kund_id, fran_kund, text, bild) values (k, not adm, t, p_bild) returning id into i;
  return i;
end $function$;

create function public.chatt_markera(p_id bigint, p_kund uuid default null)
returns void language plpgsql security definer set search_path to '' as $function$
declare adm boolean := privat.ar_admin(); k uuid := case when adm then p_kund else privat.min_kund() end;
begin
  if k is null then raise exception 'Du behöver logga in igen.' using errcode = '42501'; end if;
  if not exists (select 1 from public.meddelanden m where m.id = p_id and m.kund_id = k) then return; end if;
  insert into public.chatt_last as c (kund_id, beatnivo, sist) values (k, adm, p_id)
  on conflict (kund_id, beatnivo) do update set sist = greatest(c.sist, excluded.sist);
end $function$;

revoke all on function public.skicka_meddelande(text, text, uuid), public.chatt_markera(bigint, uuid) from public, anon;
grant execute on function public.skicka_meddelande(text, text, uuid), public.chatt_markera(bigint, uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('chatt', 'chatt', false, 5242880, array['image/jpeg']);
create policy chatt_bild_las on storage.objects for select to authenticated
  using (bucket_id = 'chatt' and ((storage.foldername(name))[1] = (select privat.min_kund())::text or (select privat.ar_admin())));
create policy chatt_bild_ny on storage.objects for insert to authenticated
  with check (bucket_id = 'chatt' and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$' and ((storage.foldername(name))[1] = (select privat.min_kund())::text or (select privat.ar_admin())));
