-- Körs i Supabase INNAN hemsidan publiceras. Lägger till två sorters räkning:
-- kalla = varifrån besöket kom, mejl = klick på länken i ett mejl.
alter table public.besok drop constraint besok_typ_check;
alter table public.besok add constraint besok_typ_check check (typ in ('besok','visning','ring','form','kalla','mejl'));

create or replace function public.rakna(p_nyckel text, p_typ text, p_sida text default '/')
returns void language plpgsql security definer set search_path to '' as $function$
declare k uuid; d date := (now() at time zone 'Europe/Stockholm')::date; s text := left(split_part(split_part(coalesce(p_sida, '/'), '?', 1), '#', 1), 120);
begin
  if p_typ not in ('besok','visning','ring','form','kalla','mejl') then return; end if;
  select id into k from public.kunder where nyckel = p_nyckel and aktiv;
  if k is null then return; end if;
  if p_typ in ('besok','ring','form') then s := '';
  elsif p_typ = 'visning' and s !~ '^/' then return;
  elsif p_typ = 'mejl' and s !~ '^[a-z0-9-]{2,60}$' then return;
  elsif p_typ = 'kalla' and s !~ '^[a-z0-9.-]{2,80}$' then return;
  elsif not exists (select 1 from public.besok where kund_id = k and dag = d and typ = p_typ and sida = s)
    and (select count(*) from public.besok where kund_id = k and dag = d and typ = p_typ) >= 200 then s := case p_typ when 'visning' then '/övrigt' else 'övrigt' end; end if;
  insert into public.besok as b (kund_id, dag, typ, sida, antal) values (k, d, p_typ, s, 1)
  on conflict (kund_id, dag, typ, sida) do update set antal = least(b.antal + 1, 1000000);
end $function$;
