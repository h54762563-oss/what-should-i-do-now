import { activities as localActivities } from './activity-engine.js';

// Replace these values in config.js after creating your Supabase project.
export async function connectSupabase(persistSession = true) {
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = await import('../config.js');
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return null;
  if (!/^https:\/\/[\w.-]+\.supabase\.co$/.test(SUPABASE_URL)) throw new Error('رابط Supabase غير صالح.');
  if (!SUPABASE_PUBLISHABLE_KEY.startsWith('sb_publishable_') && !SUPABASE_PUBLISHABLE_KEY.startsWith('eyJ')) throw new Error('استخدم المفتاح العام publishable أو anon فقط.');
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession, autoRefreshToken: true, detectSessionInUrl: persistSession } });
}

export async function loadActivities(client, includeHidden = false) {
  if (!client) return localActivities;
  let query = client.from('activities').select('id,title,description,duration_minutes,cost,moods,location,difficulty,energy,participants,tools,steps,tips,icon,reward_tier,published,categories(id,name,icon)');
  if (!includeHidden) query = query.eq('published', true);
  const { data, error } = await query;
  if (error) throw error;
  return data.map(row => ({ ...row, id: row.id, duration: row.duration_minutes, category: row.categories?.id, categoryName: row.categories?.name ?? 'نشاط', icon: row.icon || row.categories?.icon || '✦', energy: row.energy || 'medium', rewardTier: row.reward_tier || 'easy', tip: row.tips?.[0] ?? 'استمتع بالتجربة على راحتك.' }));
}

export async function getRewardState(client,userId) {
  const now=new Date(),day=now.toISOString().slice(0,10),recent=new Date(now.getTime()-48*60*60*1000).toISOString();
  const [rulesResult,activityResult,discoveryResult,bonusResult,questResult] = await Promise.all([
    client.rpc('get_reward_rules'),
    client.from('activity_xp_ledger').select('activity_id,category_id,xp_awarded,completed_at,cooldown_until').eq('user_id',userId).gte('completed_at',recent).order('completed_at',{ascending:false}),
    client.from('category_discoveries').select('category_id').eq('user_id',userId),
    client.from('daily_category_bonuses').select('reward_day').eq('user_id',userId).eq('reward_day',day),
    client.from('daily_quest_rewards').select('reward_day,quest_key').eq('user_id',userId).eq('quest_key','two_activities').eq('reward_day',day),
  ]);
  for(const result of [rulesResult,activityResult,discoveryResult,bonusResult,questResult])if(result.error)throw result.error;
  const cooldowns={};for(const row of activityResult.data||[])if(!cooldowns[row.activity_id])cooldowns[row.activity_id]=row.cooldown_until;
  return {rules:rulesResult.data||undefined,cooldowns,discoveries:(discoveryResult.data||[]).map(row=>String(row.category_id)),rewards:(activityResult.data||[]).map(row=>({activityId:String(row.activity_id),categoryId:String(row.category_id),xpAwarded:Number(row.xp_awarded),completedAt:row.completed_at})),bonuses:(bonusResult.data||[]).map(row=>row.reward_day),quests:(questResult.data||[]).map(row=>row.reward_day)};
}

export async function getProfile(client, userId) {
  const { data, error } = await client.from('profiles').select('id,username,full_name,avatar_url,bio,points,current_streak,best_streak,achievements,last_login_at,created_at,role').eq('id', userId).single();
  if (error) throw error;
  return data;
}

export async function getUserData(client, userId) {
  const [{ data: favs, error: favError }, { data: history, error: historyError }, { data: settings, error: settingsError }] = await Promise.all([
    client.from('favorites').select('activity_id').eq('user_id', userId),
    client.from('activity_history').select('activity_id,event_type,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(100),
    client.from('user_settings').select('preferences,theme,settings').eq('user_id', userId).maybeSingle(),
  ]);
  if (favError) throw favError;
  if (historyError) throw historyError;
  if (settingsError) throw settingsError;
  return { favorites: favs.map(row => row.activity_id), history, settings };
}
