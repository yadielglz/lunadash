-- Apply after an enrolled manager has verified sign-in and inventory access.
revoke all on function public.manage_staff_equipment(text, text, jsonb) from public, anon, authenticated;
alter table public.staff_equipment drop constraint if exists staff_equipment_store_id_fkey;
