-- Lets the sales log save T-Mix plans. Every existing plan stays allowed.
alter table public.nr_tracking_entries drop constraint if exists nr_tracking_supported_account_tier;
alter table public.nr_tracking_entries add constraint nr_tracking_supported_account_tier check (
  product_category <> 'voice' or
  sale_type = 'add-a-line' or
  (plan_id = 't-mix-saver' and account_line_count_after in (1, 2)) or
  (plan_id = 't-mix-standard' and account_line_count_after between 1 and 6) or
  (plan_id = 't-mix-more' and account_line_count_after between 1 and 8) or
  (plan_id = 't-mix-loaded' and account_line_count_after between 1 and 8) or
  (plan_id = 't-mix-saver-55-plus' and account_line_count_after in (1, 2)) or
  (plan_id = 't-mix-standard-55-plus' and account_line_count_after in (1, 2)) or
  (plan_id = 't-mix-more-55-plus' and account_line_count_after in (1, 2)) or
  (plan_id = 't-mix-loaded-55-plus' and account_line_count_after in (1, 2)) or
  (plan_id = 't-mix-standard-military' and account_line_count_after between 1 and 6) or
  (plan_id = 't-mix-more-military' and account_line_count_after between 1 and 5) or
  (plan_id = 't-mix-loaded-military' and account_line_count_after between 1 and 5) or
  (plan_id = 'essentials-savers' and account_line_count_after in (1, 2)) or
  (plan_id = 'essentials' and account_line_count_after = 3) or
  (plan_id = 'essentials-4x100-offer' and account_line_count_after in (4, 5, 6)) or
  (plan_id = 'experience-more' and account_line_count_after between 1 and 8) or
  (plan_id = 'better-value' and account_line_count_after between 3 and 8) or
  (plan_id = 'experience-beyond' and account_line_count_after between 1 and 8) or
  (plan_id = 'essentials-choice-55' and account_line_count_after in (1, 2)) or
  (plan_id = 'experience-more-55-plus' and account_line_count_after in (1, 2)) or
  (plan_id = 'experience-beyond-55-plus' and account_line_count_after in (1, 2)) or
  (plan_id = 'essentials-military' and account_line_count_after between 1 and 6) or
  (plan_id = 'experience-more-military-savings' and account_line_count_after between 1 and 8) or
  (plan_id = 'experience-beyond-military-savings' and account_line_count_after between 1 and 8)
);
