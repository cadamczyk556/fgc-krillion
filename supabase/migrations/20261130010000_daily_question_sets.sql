-- Daily question sets: each UTC day has up to 7 prompts (questions), one guess each.
-- Replaces "one prompt per day" (unique prompt_date) with "one prompt per (day, position)".
-- Existing prompts become question 1 of their day.

alter table public.prompts
  add column position smallint not null default 1
    check (position between 1 and 7);

alter table public.prompts drop constraint prompts_prompt_date_key;

alter table public.prompts
  add constraint prompts_prompt_date_position_key unique (prompt_date, position);
