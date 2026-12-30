import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { Karuta } from '../docs/js/karuta.js';

const poems = JSON.parse(readFileSync(new URL('../docs/data/poems.json', import.meta.url)));

for (const count of [10,25,50]) {
  test(`karuta draws and retires ${count} distinct cards, with recoverable wrong touches`, () => {
    const game = new Karuta(poems, {count});
    assert.equal(new Set(game.board.map(p => p.id)).size, count);
    assert.equal(game.select(game.poem.id, 10), null);
    game.start();
    const first = game.poem;
    const wrong = game.board.find(p => p !== first);
    assert.equal(game.select(wrong.id, 25).outcome, 'touch');
    assert.equal(game.poem, first);
    assert.deepEqual(game.select(first.id, 100).touches, [wrong.id]);
    assert.equal(game.select(first.id, 200), null);
    while (game.poem) {
      const id = game.poem.id;
      assert.ok(game.board.includes(game.poem));
      assert.equal(game.taken.has(id), false);
      assert.equal(game.select(id, 100).outcome, 'right');
    }
    assert.equal(game.answers.length, count);
    assert.equal(game.select(wrong.id, 300), null);
  });
}
