-- Horários de outras pessoas da família (ex.: a esposa), só para ver ao lado do nosso.
-- Guardados no perfil do utilizador (RLS do perfil já limita ao próprio). Não vão para o Google.
alter table public.profiles add column people jsonb;

-- As cópias diárias passam a incluir estes horários.
create or replace function public.make_backups() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  insert into public.backups (user_id, day, data)
  select p.id, (now() at time zone 'Europe/Lisbon')::date, jsonb_build_object(
    'version', 1,
    'events', coalesce((select jsonb_agg(to_jsonb(e) - 'google_etag') from public.events e where e.user_id = p.id and e.deleted_at is null), '[]'::jsonb),
    'shift_days', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'code', d.code, 'extra', d.extra)) from public.shift_days d where d.user_id = p.id and d.deleted_at is null), '[]'::jsonb),
    'shift_types', coalesce((select jsonb_agg(to_jsonb(t)) from public.shift_types t where t.user_id = p.id), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(to_jsonb(k)) from public.tasks k where k.user_id = p.id), '[]'::jsonb),
    'profile', jsonb_build_object('pay_settings', p.pay_settings, 'reminder_settings', p.reminder_settings, 'people', p.people),
    'payslips', coalesce((select jsonb_agg(jsonb_build_object('year', s.year, 'month', s.month, 'data', s.data)) from public.payslips s where s.user_id = p.id), '[]'::jsonb)
  )
  from public.profiles p
  on conflict (user_id, day) do update set data = excluded.data, created_at = now();
  get diagnostics v_count = row_count;
  delete from public.backups where day < (now() at time zone 'Europe/Lisbon')::date - 14;
  return v_count;
end $$;
