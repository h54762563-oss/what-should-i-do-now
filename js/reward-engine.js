export const DEFAULT_REWARD_RULES = Object.freeze({
  tiers: Object.freeze({
    very_easy: Object.freeze({ cooldownHours: 2, xp: 5 }),
    easy: Object.freeze({ cooldownHours: 4, xp: 10 }),
    medium: Object.freeze({ cooldownHours: 8, xp: 15 }),
    hard: Object.freeze({ cooldownHours: 12, xp: 25 }),
    rare: Object.freeze({ cooldownHours: 24, xp: 40 }),
  }),
  discoveryXp: 20,
  diversityXp: 25,
  dailyQuestXp: 25,
  dailyQuestActivityGoal: 2,
  dailyCategoryGoal: 3,
});

export function normalizeRewardTier(tier = 'easy') {
  const key=String(tier).toLowerCase().replace(/[\s/-]+/g,'_');
  if(key==='veryeasy')return 'very_easy';
  if(key==='rarespecial'||key==='special')return 'rare';
  return Object.hasOwn(DEFAULT_REWARD_RULES.tiers,key)?key:'easy';
}

export function remainingCooldown(cooldownUntil, now = Date.now()) {
  if(!cooldownUntil)return 0;
  const until=typeof cooldownUntil==='number'?cooldownUntil:Date.parse(cooldownUntil);
  const current=typeof now==='number'?now:Date.parse(now);
  if(!Number.isFinite(until)||!Number.isFinite(current))return 0;
  return Math.max(0,until-current);
}

export function formatCooldown(remainingMs) {
  const minutes=Math.ceil(Math.max(0,remainingMs)/60000);
  if(minutes<=0)return 'متاح للحصول على XP';
  const days=Math.floor(minutes/1440),hours=Math.floor((minutes%1440)/60),mins=minutes%60;
  if(days)return `يعود بعد ${days} يوم${hours?` و${hours} س`:''}`;
  if(hours)return `يعود بعد ${hours} ساعة${mins?` و${mins} د`:''}`;
  return `يعود بعد ${mins} دقيقة`;
}

export function calculateCompletionReward({activity,now=Date.now(),cooldowns={},discoveredCategories=[],dailyCategories=[],diversityAlreadyAwarded=false,dailyEligibleActivityIds=[],dailyQuestAlreadyAwarded=false,rules=DEFAULT_REWARD_RULES}) {
  const activityId=String(activity.id),categoryId=String(activity.category??activity.category_id??'uncategorized');
  const nowMs=typeof now==='number'?now:Date.parse(now);
  const oldCooldown=cooldowns[activityId]??0;
  const onCooldown=remainingCooldown(oldCooldown,nowMs)>0;
  const tier=normalizeRewardTier(activity.rewardTier??activity.reward_tier);
  const tierRules=rules.tiers?.[tier]??DEFAULT_REWARD_RULES.tiers[tier];
  const activityXp=onCooldown?0:Number(tierRules.xp);
  const discoveryXp=activityXp>0&&!discoveredCategories.map(String).includes(categoryId)?Number(rules.discoveryXp):0;
  const categoriesToday=new Set(dailyCategories.map(String));
  if(activityXp>0)categoriesToday.add(categoryId);
  const diversityXp=activityXp>0&&!diversityAlreadyAwarded&&categoriesToday.size>=Number(rules.dailyCategoryGoal??3)?Number(rules.diversityXp):0;
  const eligibleToday=new Set(dailyEligibleActivityIds.map(String));
  if(activityXp>0)eligibleToday.add(activityId);
  const questXp=activityXp>0&&!dailyQuestAlreadyAwarded&&eligibleToday.size>=Number(rules.dailyQuestActivityGoal??2)?Number(rules.dailyQuestXp):0;
  const cooldownUntil=activityXp>0?new Date(nowMs+Number(tierRules.cooldownHours)*3600000).toISOString():oldCooldown||null;
  return {activityXp,discoveryXp,diversityXp,questXp,totalXp:activityXp+discoveryXp+diversityXp+questXp,onCooldown,tier,cooldownHours:Number(tierRules.cooldownHours),cooldownUntil,categoryId};
}
