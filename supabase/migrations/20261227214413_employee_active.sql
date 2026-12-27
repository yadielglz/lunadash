-- People who leave are marked inactive, so their past shifts and sales stay.
alter table public.employees add column if not exists active boolean not null default true;
