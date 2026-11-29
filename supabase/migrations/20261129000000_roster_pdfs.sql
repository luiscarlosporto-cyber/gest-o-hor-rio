-- PDFs originais do horário do SISQUAL (por mês), para abrir na app.
-- owner = 'me' (o próprio) ou o id de uma pessoa da família (profiles.people).
create table public.roster_pdfs (
  user_id uuid not null references auth.users (id) on delete cascade,
  owner text not null default 'me',
  year int not null check (year between 2000 and 2100),
  month int not null check (month between 1 and 12),
  kind text not null check (kind in ('inicial', 'atual', 'final')),
  pdf bytea not null,
  size int generated always as (octet_length(pdf)) stored,
  fetched_at timestamptz not null default now(),
  primary key (user_id, owner, year, month, kind)
);
alter table public.roster_pdfs enable row level security;
create policy "pdfs próprios (ler)" on public.roster_pdfs
  for select to authenticated using (user_id = (select auth.uid()));
create policy "pdfs próprios (apagar)" on public.roster_pdfs
  for delete to authenticated using (user_id = (select auth.uid()));

-- Chaves de entrega: o Claude descarrega o PDF no browser do utilizador e entrega-o aqui com uma chave
-- temporária (só se guarda o hash). Sem chave válida não se escreve nada.
create table public.ingest_tokens (
  token_hash text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null
);
alter table public.ingest_tokens enable row level security;
revoke all on public.ingest_tokens from anon, authenticated;

create function public.ingest_roster_pdf(p_token text, p_owner text, p_year int, p_month int, p_kind text, p_b64 text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_pdf bytea;
begin
  select user_id into v_user from public.ingest_tokens
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and expires_at > now();
  if v_user is null then raise exception 'chave inválida ou expirada'; end if;
  v_pdf := decode(p_b64, 'base64');
  if substring(v_pdf from 1 for 5) <> '%PDF-'::bytea then raise exception 'não é um PDF'; end if;
  if octet_length(v_pdf) > 5000000 then raise exception 'PDF demasiado grande'; end if;
  insert into public.roster_pdfs (user_id, owner, year, month, kind, pdf)
  values (v_user, coalesce(nullif(p_owner, ''), 'me'), p_year, p_month, p_kind, v_pdf)
  on conflict (user_id, owner, year, month, kind) do update set pdf = excluded.pdf, fetched_at = now();
  return octet_length(v_pdf);
end $$;
revoke execute on function public.ingest_roster_pdf(text, text, int, int, text, text) from public;
grant execute on function public.ingest_roster_pdf(text, text, int, int, text, text) to anon, authenticated;
