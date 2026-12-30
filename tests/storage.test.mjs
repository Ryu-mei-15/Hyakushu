import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyRecord, mastered, priority } from '../docs/js/learning.js';
import { LEGACY_KEY, SESSION_PREFIX, STORAGE_KEY, StudyStorage } from '../docs/js/storage.js';

class MemoryStorage {
  items = new Map();
  get length() { return this.items.size; }
  key(index) { return [...this.items.keys()][index]; }
  getItem(key) { return this.items.get(key) ?? null; }
  setItem(key, value) { this.items.set(key, value); }
}

test('legacy migration preserves totals and mastery exactly once', () => {
  const storage = new MemoryStorage();
  const legacy = JSON.stringify({1:{right:5,wrong:2,streak:3},'01':{right:99},2:{wrong:4}});
  storage.setItem(LEGACY_KEY, legacy);
  const initial = new StudyStorage(storage);
  assert.ok(mastered(initial.records[1]));
  assert.equal(initial.records[1].right, 5);
  assert.equal(initial.records[2].wrong, 4);
  assert.deepEqual(initial.records[1].times.quiz, []);
  const quiz = initial.begin('quiz', {count:10}, 1000);
  initial.record(quiz, {poemId:1,outcome:'skip',elapsedMs:null}, null, 1500);
  initial.close(quiz, 'interrupted', 2000);
  for (let i = 0; i < 2; i++) {
    const reopened = new StudyStorage(storage);
    assert.equal(reopened.records[1].right, 5);
    assert.equal(reopened.records[1].wrong, 2);
    assert.equal(reopened.records[1].skip, 1);
    assert.equal(reopened.records[1].streak, 0);
    assert.equal(reopened.history[0].status, 'interrupted');
    assert.equal(reopened.history[0].elapsedMs, 1000);
  }
  assert.equal(storage.getItem(LEGACY_KEY), legacy);
});

test('concurrent mode records survive and stay distinct', () => {
  const storage = new MemoryStorage();
  const firstTab = new StudyStorage(storage);
  const secondTab = new StudyStorage(storage);
  const quiz = firstTab.begin('quiz', {}, 100);
  const drill = secondTab.begin('karuta', {}, 100);
  const flash = firstTab.begin('flash', {}, 100);
  firstTab.record(quiz, {poemId:1,outcome:'right',elapsedMs:1500}, 1600);
  secondTab.record(drill, {poemId:1,outcome:'touch',choiceId:2}, null, 1700);
  firstTab.record(flash, {poemId:1,outcome:'forgotten'}, 1800);
  secondTab.record(drill, {poemId:1,outcome:'right',elapsedMs:2000}, 2100);
  const key = SESSION_PREFIX + drill.id;
  firstTab.synchronize(key, storage.getItem(key));
  const reloaded = new StudyStorage(storage);
  for (const state of [firstTab, reloaded]) {
    const record = state.records[1];
    assert.equal(record.right, 1);
    assert.equal(record.wrong, 0);
    assert.equal(record.streak, 1);
    assert.equal(record.touches, 1);
    assert.equal(record.forgotten, 1);
    assert.deepEqual(record.times, {quiz:[1500],karuta:[2000]});
    assert.equal(state.history.length, 3);
  }
});

test('corrupt records stay intact and blocked writes leave a usable app state', () => {
  const storage = new MemoryStorage();
  storage.setItem(STORAGE_KEY, '{broken');
  storage.setItem(SESSION_PREFIX + 'broken', '{"mode":"constructor"}');
  storage.setItem(LEGACY_KEY, '{"1":{"right":2}}');
  const recovered = new StudyStorage(storage);
  assert.equal(recovered.corrupt, true);
  assert.equal(recovered.records[1].right, 2);
  assert.equal(storage.getItem(STORAGE_KEY), '{broken');
  storage.setItem = () => { throw new Error('quota'); };
  const quiz = recovered.begin('quiz', {}, 0);
  recovered.record(quiz, {poemId:1,outcome:'right',elapsedMs:10}, 10);
  assert.equal(recovered.failed, true);
  assert.equal(recovered.records[1].right, 3);
  assert.equal(new StudyStorage(undefined).failed, true);
});

test('priority favors fresh misses and slow recall in the same mode', () => {
  const now = Date.now();
  const known = {...emptyRecord(), right:9, streak:3, lastStudied:now};
  assert.ok(priority(emptyRecord(), 'quiz', now) > priority(known, 'quiz', now));
  const missed = {...known, streak:0, lastMiss:now};
  assert.ok(priority(missed, 'quiz', now) > priority(known, 'quiz', now));
  const slow = {...known, times:{quiz:[8000], karuta:[500]}};
  assert.ok(priority(slow, 'quiz', now) > priority(slow, 'karuta', now));
});
