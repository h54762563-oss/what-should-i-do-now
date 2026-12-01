// Run with `node database/generate-seed.js` to regenerate database/seed.sql.
import { writeFile } from 'node:fs/promises';
import { activities, categorySeeds } from '../js/activity-engine.js';

const q = value => `'${String(value ?? '').replaceAll("'", "''")}'`;
const arr = values => `array[${values.map(q).join(',')}]::text[]`;
const out = [
  '-- Curated static content for the first deployment; safe to re-run.',
  'insert into public.categories(id,name,icon,description,sort_order) values',
  categorySeeds.map(([id,name,icon,description],index)=>`(${q(id)},${q(name)},${q(icon)},${q(description)},${index+1})`).join(',\n'),
  'on conflict(id) do update set name=excluded.name,icon=excluded.icon,description=excluded.description,sort_order=excluded.sort_order;',
  '',
  'insert into public.activities(id,category_id,title,description,duration_minutes,moods,cost,location,difficulty,energy,participants,reward_tier,tools,steps,tips,icon,published)',
  'values',
  activities.map(a=>`(md5(${q(`${a.category}:${a.title}`)})::uuid,${q(a.category)},${q(a.title)},${q(a.description)},${a.duration},${arr(a.moods)},${a.cost},${q(a.location)},${q(a.difficulty)},${q(a.energy)},${q(a.participants)},${q(a.rewardTier)},${arr(a.tools)},${arr(a.steps)},${arr([a.tip])},${q(a.icon)},true)`).join(',\n'),
  'on conflict(id) do update set description=excluded.description,duration_minutes=excluded.duration_minutes,moods=excluded.moods,cost=excluded.cost,location=excluded.location,difficulty=excluded.difficulty,energy=excluded.energy,participants=excluded.participants,reward_tier=excluded.reward_tier,tools=excluded.tools,steps=excluded.steps,tips=excluded.tips,icon=excluded.icon,published=true;',
  '',
  `-- Fixed daily challenge schedule; every visitor sees the same challenge on a given date.`,
  `insert into public.daily_challenges(challenge_date,activity_id,title,description,duration_minutes,steps,published)`,
  `select d::date,a.id,a.title,a.description,a.duration_minutes,a.steps,true`,
  `from generate_series(current_date,current_date+interval '365 days',interval '1 day') d`,
  `cross join lateral (select id,title,description,duration_minutes,steps from public.activities where published order by md5(id::text||d::date::text) limit 1) a`,
  `on conflict(challenge_date) do nothing;`,
].join('\n');
await writeFile(new URL('./seed.sql', import.meta.url), out, 'utf8');
console.log(`Wrote ${activities.length} activities in ${categorySeeds.length} categories.`);
