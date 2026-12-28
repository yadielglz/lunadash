-- The app already saves the order people are dragged into; this stores it.
alter table public.employees add column if not exists sort_order integer;

-- Start from the alphabetical order the app has been showing.
update public.employees e set sort_order = o.position
from (select id, row_number() over (partition by store_id order by lower(name), id) - 1 as position from public.employees) o
where o.id = e.id and e.sort_order is null;
