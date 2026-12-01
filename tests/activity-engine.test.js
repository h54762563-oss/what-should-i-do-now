import test from 'node:test';
import assert from 'node:assert/strict';
import { filterActivities, chooseFreshActivity } from '../js/activity-engine.js';
import { activities as catalog, categorySeeds } from '../js/activity-engine.js';

const activities = [
  { id: 'a', title: 'رسم سريع', category: 'creative', duration: 10, moods: ['calm'], cost: 0, location: 'home', energy: 'low', participants: 'solo' },
  { id: 'b', title: 'مشي', category: 'sport', duration: 30, moods: ['excited'], cost: 0, location: 'outdoors', energy: 'high', participants: 'solo' },
];

test('filters by every supplied constraint without excluding zero-cost activities', () => {
  const found = filterActivities(activities, { mood: 'calm', maxDuration: 15, maxCost: 0, location: 'home', participants: 'solo', category: 'creative', energy: 'low' });
  assert.deepEqual(found.map(item => item.id), ['a']);
});

test('chooses an unseen option when one exists', () => {
  const result = chooseFreshActivity(activities, ['a'], () => 0);
  assert.equal(result.id, 'b');
});

test('returns an empty list when constraints do not match', () => {
  assert.deepEqual(filterActivities(activities, { mood: 'calm', maxDuration: 5 }), []);
});

test('catalog includes at least twenty activities in every requested category', () => {
  assert.equal(categorySeeds.length, 25);
  for (const [id] of categorySeeds) assert.ok(catalog.filter(item => item.category === id).length >= 20, `${id} needs twenty ideas`);
});
