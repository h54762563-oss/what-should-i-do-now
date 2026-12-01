import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_REWARD_RULES, calculateCompletionReward, remainingCooldown } from '../js/reward-engine.js';

const at='2026-12-01T12:00:00.000Z';
const activity={id:'activity-1',category:'creative',rewardTier:'easy'};

test('applies each default tier cooldown and returns a real UTC expiration',()=>{
  const result=calculateCompletionReward({activity,now:at});
  assert.equal(result.activityXp,10);
  assert.equal(result.cooldownUntil,'2026-12-01T16:00:00.000Z');
  assert.equal(DEFAULT_REWARD_RULES.tiers.very_easy.cooldownHours,2);
  assert.equal(DEFAULT_REWARD_RULES.tiers.very_easy.xp,5);
  assert.equal(DEFAULT_REWARD_RULES.tiers.easy.cooldownHours,4);
  assert.equal(DEFAULT_REWARD_RULES.tiers.easy.xp,10);
  assert.equal(DEFAULT_REWARD_RULES.tiers.medium.cooldownHours,8);
  assert.equal(DEFAULT_REWARD_RULES.tiers.medium.xp,15);
  assert.equal(DEFAULT_REWARD_RULES.tiers.hard.cooldownHours,12);
  assert.equal(DEFAULT_REWARD_RULES.tiers.hard.xp,25);
  assert.equal(DEFAULT_REWARD_RULES.tiers.rare.cooldownHours,24);
  assert.equal(DEFAULT_REWARD_RULES.tiers.rare.xp,40);
});

test('repeats during cooldown remain playable but award no XP and do not extend cooldown',()=>{
  const result=calculateCompletionReward({activity,now:at,cooldowns:{'activity-1':'2026-12-01T16:00:00.000Z'},discoveredCategories:[],dailyCategories:['sport','calm'],dailyEligibleActivityIds:['a'],rules:DEFAULT_REWARD_RULES});
  assert.equal(result.onCooldown,true);
  assert.equal(result.totalXp,0);
  assert.equal(result.discoveryXp,0);
  assert.equal(result.diversityXp,0);
  assert.equal(result.questXp,0);
  assert.equal(result.cooldownUntil,'2026-12-01T16:00:00.000Z');
});

test('activity becomes XP-eligible exactly when its cooldown expires',()=>{
  const result=calculateCompletionReward({activity,now:'2026-12-01T16:00:00.000Z',cooldowns:{'activity-1':'2026-12-01T16:00:00.000Z'}});
  assert.equal(result.onCooldown,false);
  assert.equal(result.activityXp,10);
});

test('first category discovery is rewarded once and three daily categories earn one bonus',()=>{
  const discovered=calculateCompletionReward({activity:{...activity,id:'a'},now:at,discoveredCategories:[],dailyCategories:[]});
  assert.equal(discovered.discoveryXp,20);
  const alreadyKnown=calculateCompletionReward({activity:{...activity,id:'b'},now:at,discoveredCategories:['creative'],dailyCategories:['sport','calm']});
  assert.equal(alreadyKnown.discoveryXp,0);
  assert.equal(alreadyKnown.diversityXp,25);
  const duplicateCategory=calculateCompletionReward({activity:{...activity,id:'c'},now:at,discoveredCategories:['creative'],dailyCategories:['sport','calm','creative'],diversityAlreadyAwarded:true});
  assert.equal(duplicateCategory.diversityXp,0);
});

test('daily quest rewards two distinct eligible activities once and central settings override defaults',()=>{
  const rules={...DEFAULT_REWARD_RULES,dailyQuestXp:40,tiers:{...DEFAULT_REWARD_RULES.tiers,easy:{cooldownHours:6,xp:11}}};
  const result=calculateCompletionReward({activity,now:at,dailyEligibleActivityIds:['activity-0'],rules});
  assert.equal(result.questXp,40);
  assert.equal(result.cooldownHours,6);
  assert.equal(result.activityXp,11);
  const repeated=calculateCompletionReward({activity:{...activity,id:'activity-2'},now:at,dailyEligibleActivityIds:['activity-0'],dailyQuestAlreadyAwarded:true,rules});
  assert.equal(repeated.questXp,0);
});

test('countdown uses wall-clock time and reaches zero after reload',()=>{
  assert.equal(remainingCooldown('2026-12-01T12:00:00.000Z','2026-12-01T11:59:59.000Z'),1000);
  assert.equal(remainingCooldown('2026-12-01T12:00:00.000Z','2026-12-01T12:00:00.000Z'),0);
});
