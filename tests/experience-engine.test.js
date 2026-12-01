import test from 'node:test';
import assert from 'node:assert/strict';
import { calmPhrases, classifyExperience, createExperience, originalStories, pickFresh, riddles, verifiedVideos } from '../js/experience-engine.js';

test('routes activities into distinct worlds based on their meaning', () => {
  assert.equal(classifyExperience({ category: 'relax', title: 'خذ استراحة' }), 'rest');
  assert.equal(classifyExperience({ category: 'night', title: 'اقرأ قصة قصيرة' }), 'story');
  assert.equal(classifyExperience({ category: 'fun', title: 'حل لغز كلمات' }), 'puzzle');
  assert.equal(classifyExperience({ category: 'sport', title: 'تمدد لمدة خمس دقائق' }), 'movement');
  assert.equal(classifyExperience({ category: 'creative', title: 'ارسم منظرًا من نافذتك' }), 'creative');
  assert.equal(classifyExperience({ category: 'writing', title: 'اكتب يوميات قصيرة' }), 'writing');
});

test('chooses unseen stories, videos, and riddles before cycling old content', () => {
  const firstStory = createExperience({ id: 's', category: 'night', title: 'قصة قصيرة' }, { random: () => 0 });
  const nextStory = createExperience({ id: 's', category: 'night', title: 'قصة قصيرة' }, { seenStories: [firstStory.story.id], seenVideos: [firstStory.video.id], random: () => 0 });
  assert.notEqual(nextStory.story.id, firstStory.story.id);
  assert.notEqual(nextStory.video.id, firstStory.video.id);

  const firstRiddle = createExperience({ id: 'p', category: 'fun', title: 'حل لغز' }, { random: () => 0 });
  const nextRiddle = createExperience({ id: 'p', category: 'fun', title: 'حل لغز' }, { seenRiddles: [firstRiddle.riddle.id], random: () => 0 });
  assert.notEqual(nextRiddle.riddle.id, firstRiddle.riddle.id);
  assert.ok(riddles.filter(item => !item.invalid).length >= 20);
});

test('has a large non-repeating calming phrase collection and checked video records', () => {
  assert.ok(calmPhrases.length >= 200);
  assert.equal(new Set(calmPhrases).size, calmPhrases.length);
  assert.equal(originalStories.length >= 5, true);
  assert.ok(verifiedVideos.every(video => video.verified && /^[\w-]{11}$/.test(video.id)));
});

test('fresh selection avoids previously used items whenever alternatives exist', () => {
  const entries = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.equal(pickFresh(entries, ['a', 'b'], () => 0).id, 'c');
});

test('memory game starts with all six valid matching pairs', () => {
  const session = createExperience({ id: 'g', category: 'fun', title: 'العب لعبة' }, { random: () => 0 });
  assert.equal(session.type, 'game');
  assert.equal(session.mode, 'memory');
  assert.equal(session.cards.length, 12);
  assert.deepEqual([...new Set(session.cards)].length, 6);
});
