import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { Quiz, makeOptions, summarize } from '../docs/js/quiz.js';

const poems = JSON.parse(readFileSync(new URL('../docs/data/poems.json', import.meta.url)));
const defaults = {count:10, order:'random', repeat:false};
const equalWeight = () => 1;

test('100 indexed poems with the expected decision lengths and four distinct choices', () => {
  assert.deepEqual(poems.map(p => p.id), Array.from({length:100}, (_, i) => i + 1));
  assert.equal(new Set(poems.map(p => p.key)).size, 100);
  assert.deepEqual([1,2,3,4,5,6].map(n => poems.filter(p => p.keyLength === n).length), [7,42,37,6,2,6]);
  for (const poem of poems) {
    const options = makeOptions(poem, poems);
    assert.equal(new Set(options.map(p => p.id)).size, 4);
    assert.equal(options.filter(p => p.id === poem.id).length, 1);
  }
});

test('10 questions, unique draws, one result per question, summary and retries', () => {
  const quiz = new Quiz(poems, poems, defaults, equalWeight);
  const ids = [];
  for (let i = 0; i < 10; i++) {
    ids.push(quiz.poem.id);
    const choice = i < 8 ? quiz.poem.id : i === 8 ? quiz.options.find(p => p !== quiz.poem).id : null;
    assert.ok(quiz.record(choice, (i + 1) * 100));
    assert.equal(quiz.record(choice, 0), null);
    assert.equal(quiz.next(), i < 9);
  }
  assert.equal(new Set(ids).size, 10);
  assert.deepEqual(summarize(quiz.answers), {
    right:8, wrong:1, skip:1, accuracy:80, average:450, median:450, mastered:0, missed:ids.slice(8)
  });
  assert.equal(summarize(quiz.answers.slice(8)).average, null);
});

test('small scope truncates normally and can explicitly repeat', () => {
  const one = poems.filter(p => p.keyLength === 1);
  assert.equal(new Quiz(one, poems, defaults, equalWeight).total, 7);
  assert.equal(new Quiz([], poems, defaults, equalWeight).total, 0);
  const drill = new Quiz(one.slice(0, 1), poems, {...defaults, repeat:true}, equalWeight);
  assert.equal(drill.total, 10);
  drill.record(drill.poem.id, 123);
  assert.equal(drill.next(), true);
  assert.equal(drill.poem.id, one[0].id);
});

test('every poem has a meaning and a hint', () => {
  for (const poem of poems) {
    assert.ok(poem.meaning.trim().length > 10, `poem ${poem.id}`);
    assert.ok(poem.mnemonic.trim().length > 10, `poem ${poem.id}`);
    if (poem.keyReading) assert.equal(poem.keyReading.length, poem.keyLength);
  }
});
