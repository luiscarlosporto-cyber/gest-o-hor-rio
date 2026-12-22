-- Extra só numa parte do turno (ex.: MT2 com a manhã extra e a tarde normal).
-- 'M' = até ao fim do turno M (15:30), 'T' = a partir daí; vazio = o turno todo.
alter table public.shift_days add column if not exists extra_part text
  check (extra_part in ('M', 'T'));
