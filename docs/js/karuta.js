import { shuffle } from './quiz.js';

export class Karuta {
  constructor(poems, settings, random = Math.random) {
    this.settings = {...settings};
    this.board = shuffle(poems, random).slice(0, settings.count);
    this.queue = shuffle(this.board, random);
    this.answers = [];
    this.taken = new Set();
    this.startedAt = null;
    this.shownAt = null;
    this.touches = [];
  }

  get poem() { return this.queue[this.answers.length] ?? null; }

  start() {
    this.startedAt ??= Date.now();
  }

  select(id, elapsedMs) {
    if (this.startedAt === null || !this.poem || this.taken.has(id) || !this.board.some(p => p.id === id)) return null;
    if (id !== this.poem.id) {
      this.touches.push(id);
      return {outcome:'touch', poemId:this.poem.id, choiceId:id};
    }
    const answer = {
      outcome:'right',
      poemId:id,
      choiceId:id,
      elapsedMs:Math.max(0, elapsedMs),
      touches:this.touches
    };
    this.answers.push(answer);
    this.taken.add(id);
    this.touches = [];
    return answer;
  }
}
