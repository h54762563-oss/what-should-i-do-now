-- Run this file in Supabase Dashboard > SQL Editor as the project owner.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-zA-Z0-9_]{3,24}$'),
  full_name text not null default '',
  avatar_url text,
  bio text not null default '' check (char_length(bio) <= 180),
  points integer not null default 0 check (points >= 0),
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  last_active_date date,
  achievements text[] not null default '{}',
  last_login_at timestamptz,
  role text not null default 'user' check (role in ('user','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists profiles_username_casefold_unique on public.profiles(lower(username));

create or replace function public.username_available(p_username text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_username ~ '^[a-zA-Z0-9_]{3,24}$' and not exists(select 1 from public.profiles p where lower(p.username)=lower(p_username));
$$;
revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon,authenticated;

create table if not exists public.categories (
  id text primary key,
  name text not null,
  icon text not null default '✦',
  description text not null default '',
  sort_order integer not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  category_id text not null references public.categories(id) on update cascade on delete restrict,
  title text not null check (char_length(title) between 2 and 120),
  description text not null default '',
  duration_minutes integer not null default 15 check (duration_minutes between 1 and 600),
  moods text[] not null default '{}',
  cost numeric(8,2) not null default 0 check (cost >= 0),
  location text not null default 'any' check (location in ('any','home','outdoors')),
  difficulty text not null default 'سهل',
  energy text not null default 'medium' check (energy in ('low','medium','high')),
  participants text not null default 'any' check (participants in ('any','solo','group')),
  tools text[] not null default '{}',
  steps text[] not null default '{}',
  tips text[] not null default '{}',
  icon text not null default '✦',
  image_url text,
  published boolean not null default false,
  daily_feature boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists activities_published_category_idx on public.activities(published,category_id);
create index if not exists activities_duration_idx on public.activities(duration_minutes);

create table if not exists public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,activity_id)
);

create table if not exists public.activity_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  event_type text not null check (event_type in ('viewed','discovered','started','completed')),
  created_at timestamptz not null default now()
);
create index if not exists activity_history_user_date_idx on public.activity_history(user_id,created_at desc);

create table if not exists public.completed_activities (
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  completed_at timestamptz not null default now(),
  points_awarded integer not null default 20,
  primary key(user_id,activity_id)
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb,
  theme text not null default 'system' check (theme in ('light','dark','system')),
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.daily_challenges (
  id uuid primary key default gen_random_uuid(),
  challenge_date date not null unique,
  activity_id uuid references public.activities(id) on delete set null,
  title text not null,
  description text not null default '',
  duration_minutes integer not null default 15 check (duration_minutes between 1 and 600),
  steps text[] not null default '{}',
  published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.challenge_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  challenge_id uuid not null references public.daily_challenges(id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key(user_id,challenge_id)
);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end; $$;
drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
drop trigger if exists activities_updated_at on public.activities;
create trigger activities_updated_at before update on public.activities for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare desired_username text;
begin
  desired_username := lower(coalesce(new.raw_user_meta_data ->> 'username','user_' || left(new.id::text,8)));
  insert into public.profiles(id,username,full_name)
  values(new.id,desired_username,coalesce(new.raw_user_meta_data ->> 'full_name',''))
  on conflict(id) do nothing;
  insert into public.user_settings(user_id) values(new.id) on conflict(user_id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.sync_last_login()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.last_sign_in_at is distinct from old.last_sign_in_at then
    update public.profiles set last_login_at=new.last_sign_in_at where id=new.id;
  end if;
  return new;
end; $$;
drop trigger if exists on_auth_login_updated on auth.users;
create trigger on_auth_login_updated after update of last_sign_in_at on auth.users for each row execute function public.sync_last_login();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin');
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Award points only once per activity. Repeated calls do not duplicate points.
create or replace function public.complete_activity(p_activity_id uuid)
returns table(points_awarded integer,total_points integer,already_completed boolean)
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); inserted_count integer;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if not exists(select 1 from public.activities a where a.id=p_activity_id and a.published) then raise exception 'Activity unavailable'; end if;
  insert into public.completed_activities(user_id,activity_id) values(uid,p_activity_id) on conflict do nothing;
  get diagnostics inserted_count = row_count;
  insert into public.activity_history(user_id,activity_id,event_type) values(uid,p_activity_id,'completed');
  if inserted_count=1 then
    update public.profiles set
      points=points+20,
      current_streak=case when last_active_date=current_date then current_streak when last_active_date=current_date-1 then current_streak+1 else 1 end,
      best_streak=greatest(best_streak,case when last_active_date=current_date then current_streak when last_active_date=current_date-1 then current_streak+1 else 1 end),
      achievements=(select array(select distinct unnest(coalesce(achievements,'{}'::text[]) || array['first_activity'] || case when (select count(*) from public.completed_activities c where c.user_id=uid)+1>=5 then array['five_activities'] else '{}'::text[] end || case when (select count(distinct a.category_id) from public.completed_activities c join public.activities a on a.id=c.activity_id where c.user_id=uid)>=5 then array['five_categories'] else '{}'::text[] end))),
      last_active_date=current_date
    where id=uid;
  end if;
  return query select case when inserted_count=1 then 20 else 0 end,p.points,inserted_count=0 from public.profiles p where p.id=uid;
end; $$;
grant execute on function public.complete_activity(uuid) to authenticated;

create or replace function public.complete_daily_challenge(p_challenge_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid(); affected integer;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if not exists(select 1 from public.daily_challenges d where d.id=p_challenge_id and d.published and d.challenge_date=current_date) then raise exception 'Challenge unavailable'; end if;
  insert into public.challenge_progress(user_id,challenge_id) values(uid,p_challenge_id) on conflict do nothing;
  get diagnostics affected=row_count;
  if affected=1 then update public.profiles set points=points+10 where id=uid; end if;
  return affected=1;
end; $$;
grant execute on function public.complete_daily_challenge(uuid) to authenticated;

create or replace function public.user_stats()
returns table(total_users bigint,total_activities bigint,total_completions bigint,total_favorites bigint,new_users_7d bigint)
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.profiles),
         (select count(*) from public.activities where published),
         (select count(*) from public.completed_activities),
         (select count(*) from public.favorites),
         (select count(*) from public.profiles where created_at >= now()-interval '7 days')
  where public.is_admin();
$$;
revoke all on function public.user_stats() from public;
grant execute on function public.user_stats() to authenticated;

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.activities enable row level security;
alter table public.favorites enable row level security;
alter table public.activity_history enable row level security;
alter table public.completed_activities enable row level security;
alter table public.user_settings enable row level security;
alter table public.daily_challenges enable row level security;
alter table public.challenge_progress enable row level security;

drop policy if exists "profiles select own or admin" on public.profiles;
create policy "profiles select own or admin" on public.profiles for select to authenticated using (id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated using (id=(select auth.uid())) with check (id=(select auth.uid()));
revoke update on public.profiles from authenticated;
grant update(username,full_name,avatar_url,bio) on public.profiles to authenticated;
grant select on public.profiles to authenticated;

drop policy if exists "categories visible" on public.categories;
create policy "categories visible" on public.categories for select using (published or (select public.is_admin()));
drop policy if exists "admins manage categories" on public.categories;
create policy "admins manage categories" on public.categories for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "activities visible" on public.activities;
create policy "activities visible" on public.activities for select using (published or (select public.is_admin()));
drop policy if exists "admins manage activities" on public.activities;
create policy "admins manage activities" on public.activities for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "favorites own" on public.favorites;
create policy "favorites own" on public.favorites for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
drop policy if exists "history read own" on public.activity_history;
create policy "history read own" on public.activity_history for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists "history insert own" on public.activity_history;
create policy "history insert own" on public.activity_history for insert to authenticated with check (user_id=(select auth.uid()));
drop policy if exists "history delete own" on public.activity_history;
create policy "history delete own" on public.activity_history for delete to authenticated using (user_id=(select auth.uid()));
drop policy if exists "completed read own" on public.completed_activities;
create policy "completed read own" on public.completed_activities for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists "settings own" on public.user_settings;
create policy "settings own" on public.user_settings for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
drop policy if exists "published challenge visible" on public.daily_challenges;
create policy "published challenge visible" on public.daily_challenges for select using (published or (select public.is_admin()));
drop policy if exists "admins manage challenges" on public.daily_challenges;
create policy "admins manage challenges" on public.daily_challenges for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "challenge progress own" on public.challenge_progress;
create policy "challenge progress own" on public.challenge_progress for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

grant select on public.categories,public.activities,public.daily_challenges to anon,authenticated;
grant select,insert,delete on public.favorites to authenticated;
grant select,insert,delete on public.activity_history to authenticated;
grant select on public.completed_activities to authenticated;
grant select,insert,update on public.user_settings to authenticated;
grant select,insert,delete on public.challenge_progress to authenticated;

-- Public avatars, protected writes to each owner's folder.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('avatars','avatars',true,3145728,array['image/png','image/jpeg','image/webp'])
on conflict(id) do update set public=true,file_size_limit=3145728,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "avatar images are public" on storage.objects;
create policy "avatar images are public" on storage.objects for select using (bucket_id='avatars');
drop policy if exists "users upload own avatar" on storage.objects;
create policy "users upload own avatar" on storage.objects for insert to authenticated with check (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "users update own avatar" on storage.objects;
create policy "users update own avatar" on storage.objects for update to authenticated using (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text) with check (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "users delete own avatar" on storage.objects;
create policy "users delete own avatar" on storage.objects for delete to authenticated using (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);

-- Optional public profile avatars: create bucket "avatars" in Storage first.
-- Policies are scoped to each user's own folder: avatars/<auth.uid()>/...


-- Durable activity XP cooldowns, category discovery and daily diversity rewards.
create table if not exists public.system_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.system_settings(key,value) values ('reward_rules', '{"tiers":{"very_easy":{"cooldownHours":2,"xp":5},"easy":{"cooldownHours":4,"xp":10},"medium":{"cooldownHours":8,"xp":15},"hard":{"cooldownHours":12,"xp":25},"rare":{"cooldownHours":24,"xp":40}},"discoveryXp":20,"diversityXp":25,"dailyQuestXp":25,"dailyQuestActivityGoal":2,"dailyCategoryGoal":3}'::jsonb) on conflict(key) do nothing;

alter table public.activities add column if not exists reward_tier text not null default 'easy' check (reward_tier in ('very_easy','easy','medium','hard','rare'));

create table if not exists public.activity_xp_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  category_id text not null,
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  completed_at timestamptz not null default now(),
  cooldown_until timestamptz not null
);
create index if not exists activity_xp_ledger_user_activity_idx on public.activity_xp_ledger(user_id,activity_id,completed_at desc);
create index if not exists activity_xp_ledger_user_date_idx on public.activity_xp_ledger(user_id,completed_at desc);
create table if not exists public.category_discoveries (
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id text not null references public.categories(id) on update cascade on delete cascade,
  first_discovered_at timestamptz not null default now(),
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  primary key(user_id,category_id)
);
create table if not exists public.daily_category_bonuses (
  user_id uuid not null references auth.users(id) on delete cascade,
  reward_day date not null,
  xp_awarded integer not null check (xp_awarded >= 0),
  created_at timestamptz not null default now(),
  primary key(user_id,reward_day)
);
create table if not exists public.daily_quest_rewards (
  user_id uuid not null references auth.users(id) on delete cascade,
  reward_day date not null,
  quest_key text not null,
  xp_awarded integer not null check (xp_awarded >= 0),
  created_at timestamptz not null default now(),
  primary key(user_id,reward_day,quest_key)
);
create table if not exists public.xp_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  claim_key text not null,
  source text not null,
  xp_awarded integer not null check (xp_awarded >= 0),
  activity_id uuid references public.activities(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(user_id,claim_key)
);

-- Existing users retain a cooldown based on their most recent recorded completion.
insert into public.activity_xp_ledger(user_id,activity_id,category_id,xp_awarded,completed_at,cooldown_until)
select c.user_id,c.activity_id,a.category_id,0,c.completed_at,
       c.completed_at + make_interval(hours => case a.reward_tier when 'very_easy' then 2 when 'medium' then 8 when 'hard' then 12 when 'rare' then 24 else 4 end)
from public.completed_activities c join public.activities a on a.id=c.activity_id
where not exists(select 1 from public.activity_xp_ledger l where l.user_id=c.user_id and l.activity_id=c.activity_id);
insert into public.category_discoveries(user_id,category_id,xp_awarded,first_discovered_at)
select c.user_id,a.category_id,0,min(c.completed_at) from public.completed_activities c join public.activities a on a.id=c.activity_id
 group by c.user_id,a.category_id on conflict(user_id,category_id) do nothing;

alter table public.system_settings enable row level security;
alter table public.activity_xp_ledger enable row level security;
alter table public.category_discoveries enable row level security;
alter table public.daily_category_bonuses enable row level security;
alter table public.daily_quest_rewards enable row level security;
alter table public.xp_ledger enable row level security;
drop policy if exists "reward rules readable" on public.system_settings;
create policy "reward rules readable" on public.system_settings for select to anon,authenticated using (key='reward_rules');
drop policy if exists "reward rules admin update" on public.system_settings;
create policy "reward rules admin update" on public.system_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant insert,update on public.system_settings to authenticated;
drop policy if exists "activity xp read own" on public.activity_xp_ledger;
create policy "activity xp read own" on public.activity_xp_ledger for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists "category discoveries read own" on public.category_discoveries;
create policy "category discoveries read own" on public.category_discoveries for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists "daily category bonuses read own" on public.daily_category_bonuses;
create policy "daily category bonuses read own" on public.daily_category_bonuses for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists "daily quest rewards read own" on public.daily_quest_rewards;
create policy "daily quest rewards read own" on public.daily_quest_rewards for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists "xp ledger read own" on public.xp_ledger;
create policy "xp ledger read own" on public.xp_ledger for select to authenticated using (user_id=(select auth.uid()));
grant select on public.system_settings to anon,authenticated;
grant select on public.activity_xp_ledger,public.category_discoveries,public.daily_category_bonuses,public.daily_quest_rewards,public.xp_ledger to authenticated;
revoke insert,update,delete on public.activity_xp_ledger,public.category_discoveries,public.daily_category_bonuses,public.daily_quest_rewards,public.xp_ledger from anon,authenticated;

create or replace function public.get_reward_rules()
returns jsonb language sql stable security definer set search_path = '' as $$
  select s.value from public.system_settings s where s.key='reward_rules';
$$;
revoke all on function public.get_reward_rules() from public;
grant execute on function public.get_reward_rules() to anon,authenticated;

drop function if exists public.complete_activity(uuid);
create function public.complete_activity(p_activity_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); a public.activities%rowtype; rules jsonb; tier_rules jsonb;
  now_at timestamptz := clock_timestamp(); day_utc date := (clock_timestamp() at time zone 'UTC')::date;
  old_until timestamptz; cooldown_hours integer; base_xp integer; discovery_xp integer := 0;
  diversity_xp integer := 0; quest_xp integer := 0; total_xp integer := 0;
  before_points integer; after_points integer; new_discovery integer := 0; unique_categories integer := 0; unique_activities integer := 0;
  first_completion integer := 0; level_before integer; level_after integer; claim_inserted integer := 0;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text || ':' || p_activity_id::text,0));
  select * into a from public.activities where id=p_activity_id and published=true;
  if not found then raise exception 'Activity unavailable'; end if;
  rules := coalesce(public.get_reward_rules(), '{}'::jsonb);
  tier_rules := coalesce(rules->'tiers'->a.reward_tier, rules->'tiers'->'easy');
  cooldown_hours := greatest(1,coalesce((tier_rules->>'cooldownHours')::integer,4));
  base_xp := greatest(0,coalesce((tier_rules->>'xp')::integer,10));
  select l.cooldown_until into old_until from public.activity_xp_ledger l where l.user_id=uid and l.activity_id=p_activity_id order by l.completed_at desc limit 1;
  insert into public.completed_activities(user_id,activity_id,completed_at,points_awarded)
   values(uid,p_activity_id,now_at,0) on conflict(user_id,activity_id) do nothing;
  get diagnostics first_completion = row_count;
  insert into public.activity_history(user_id,activity_id,event_type,created_at) values(uid,p_activity_id,'completed',now_at);
  if old_until is null or now_at >= old_until then
    if not exists(select 1 from public.category_discoveries d where d.user_id=uid and d.category_id=a.category_id) then
      discovery_xp := greatest(0,coalesce((rules->>'discoveryXp')::integer,20));
      insert into public.category_discoveries(user_id,category_id,xp_awarded,first_discovered_at) values(uid,a.category_id,discovery_xp,now_at) on conflict do nothing;
      get diagnostics new_discovery = row_count;
      if new_discovery=0 then discovery_xp:=0; end if;
    end if;
    insert into public.activity_xp_ledger(user_id,activity_id,category_id,xp_awarded,completed_at,cooldown_until)
      values(uid,p_activity_id,a.category_id,base_xp,now_at,now_at+make_interval(hours=>cooldown_hours));
    insert into public.xp_ledger(user_id,claim_key,source,xp_awarded,activity_id,created_at)
      values(uid,gen_random_uuid()::text,'activity',base_xp,p_activity_id,now_at);
    if discovery_xp>0 then insert into public.xp_ledger(user_id,claim_key,source,xp_awarded,activity_id,created_at) values(uid,'discovery:'||a.category_id,'discovery',discovery_xp,p_activity_id,now_at); end if;
    select count(distinct l.category_id),count(distinct l.activity_id) into unique_categories,unique_activities
      from public.activity_xp_ledger l where l.user_id=uid and l.xp_awarded>0 and l.completed_at >= (day_utc::timestamp at time zone 'UTC');
    if unique_categories >= coalesce((rules->>'dailyCategoryGoal')::integer,3) and not exists(select 1 from public.daily_category_bonuses b where b.user_id=uid and b.reward_day=day_utc) then
      diversity_xp:=greatest(0,coalesce((rules->>'diversityXp')::integer,25));
      insert into public.daily_category_bonuses(user_id,reward_day,xp_awarded) values(uid,day_utc,diversity_xp) on conflict do nothing;
      get diagnostics claim_inserted = row_count;
      if claim_inserted=1 and diversity_xp>0 then insert into public.xp_ledger(user_id,claim_key,source,xp_awarded,activity_id,created_at) values(uid,'diversity:'||day_utc::text,'diversity',diversity_xp,p_activity_id,now_at); else diversity_xp:=0; end if;
    end if;
    if unique_activities >= coalesce((rules->>'dailyQuestActivityGoal')::integer,2) and not exists(select 1 from public.daily_quest_rewards q where q.user_id=uid and q.reward_day=day_utc and q.quest_key='two_activities') then
      quest_xp:=greatest(0,coalesce((rules->>'dailyQuestXp')::integer,25));
      insert into public.daily_quest_rewards(user_id,reward_day,quest_key,xp_awarded) values(uid,day_utc,'two_activities',quest_xp) on conflict do nothing;
      get diagnostics claim_inserted = row_count;
      if claim_inserted=1 and quest_xp>0 then insert into public.xp_ledger(user_id,claim_key,source,xp_awarded,activity_id,created_at) values(uid,'daily-quest:'||day_utc::text,'daily_quest',quest_xp,p_activity_id,now_at); else quest_xp:=0; end if;
    end if;
    total_xp:=base_xp+discovery_xp+diversity_xp+quest_xp;
    update public.completed_activities set completed_at=now_at,points_awarded=base_xp where user_id=uid and activity_id=p_activity_id;
  end if;
  select points into before_points from public.profiles where id=uid for update;
  update public.profiles set points=points+total_xp,
    current_streak=case when last_active_date=day_utc then current_streak when last_active_date=day_utc-1 then current_streak+1 else 1 end,
    best_streak=greatest(best_streak,case when last_active_date=day_utc then current_streak when last_active_date=day_utc-1 then current_streak+1 else 1 end),
    last_active_date=day_utc,
    achievements=(select array(select distinct unnest(coalesce(achievements,'{}'::text[]) || case when exists(select 1 from public.completed_activities c where c.user_id=uid) then array['first_activity'] else '{}'::text[] end || case when (select count(*) from public.completed_activities c where c.user_id=uid)>=5 then array['five_activities'] else '{}'::text[] end || case when (select count(distinct aa.category_id) from public.completed_activities cc join public.activities aa on aa.id=cc.activity_id where cc.user_id=uid)>=5 then array['five_categories'] else '{}'::text[] end))),
    updated_at=now_at where id=uid returning points into after_points;
  level_before:=floor(coalesce(before_points,0)/100.0)::integer+1;
  level_after:=floor(coalesce(after_points,0)/100.0)::integer+1;
  return jsonb_build_object('activity_xp',case when old_until is null or now_at>=old_until then base_xp else 0 end,'discovery_xp',discovery_xp,'diversity_xp',diversity_xp,'quest_xp',quest_xp,'total_xp',total_xp,'cooldown_until',case when old_until is null or now_at>=old_until then now_at+make_interval(hours=>cooldown_hours) else old_until end,'on_cooldown',old_until is not null and now_at<old_until,'category_discovery',new_discovery=1,'daily_categories_completed',unique_categories,'daily_quest_completed',unique_activities>=coalesce((rules->>'dailyQuestActivityGoal')::integer,2),'points',after_points,'level_up',level_after>level_before,'first_completion',first_completion=1);
end; $$;
revoke all on function public.complete_activity(uuid) from public,anon;
grant execute on function public.complete_activity(uuid) to authenticated;

-- Repeated fun-only completions still count as completed activity events in admin statistics.
create or replace function public.user_stats()
returns table(total_users bigint,total_activities bigint,total_completions bigint,total_favorites bigint,new_users_7d bigint)
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.profiles),
         (select count(*) from public.activities where published),
         (select count(*) from public.activity_history where event_type='completed'),
         (select count(*) from public.favorites),
         (select count(*) from public.profiles where created_at >= now()-interval '7 days')
  where public.is_admin();
$$;
revoke all on function public.user_stats() from public;
grant execute on function public.user_stats() to authenticated;
