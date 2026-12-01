update public.system_settings
set value = jsonb_set(
  jsonb_set(
    jsonb_set(
      jsonb_set(
        jsonb_set(value, '{tiers,very_easy,xp}', '5'::jsonb, true),
        '{tiers,easy,xp}', '10'::jsonb, true
      ),
      '{tiers,medium,xp}', '15'::jsonb, true
    ),
    '{tiers,hard,xp}', '25'::jsonb, true
  ),
  '{tiers,rare,xp}', '40'::jsonb, true
), updated_at = now()
where key = 'reward_rules';
