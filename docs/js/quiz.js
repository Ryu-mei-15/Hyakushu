export function shuffle(items, random = Math.random) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function draw(items, weight, random = Math.random) {
  if (!items.length) return null;
  const weights = items.map(weight);
  let target = random() * weights.reduce((sum, value) => sum + value, 0);
  return items.find((_, i) => (target -= weights[i]) < 0) ?? items.at(-1);
}

export function makeOptions(poem, poems, random = Math.random) {
  const other = poems.filter(item => item.id !== poem.id);
  const similar = item => item.key[0] === poem.key[0] || item.lower[0] === poem.lower[0];
  const distractors = [...shuffle(other.filter(similar), random),
    ...shuffle(other.filter(item => !similar(item)), random)];
  return shuffle([poem, ...distractors.slice(0, 3)], random);
}

export class Quiz {
  constructor(pool, poems, settings, weight, random = Math.random) {
    this.pool = [...pool];
    this.remaining = [...pool];
    this.poems = poems;
    this.settings = {...settings};
    this.total = settings.repeat ? settings.count : Math.min(settings.count, pool.length);
    this.weight = settings.order === 'random' ? () => 1 : weight;
    this.random = random;
    this.startedAt = Date.now();
    this.answers = [];
    this.next();
  }

  next() {
    if (this.answers.length >= this.total || (this.poem && !this.answer)) return false;
    const candidates = this.settings.repeat && this.pool.length > 1
      ? this.pool.filter(item => item.id !== this.poem?.id)
      : this.remaining;
    this.poem = draw(candidates, this.weight, this.random);
    if (!this.poem) return false;
    if (!this.settings.repeat) this.remaining = this.remaining.filter(item => item.id !== this.poem.id);
    this.options = makeOptions(this.poem, this.poems, this.random);
    this.answer = null;
    this.shownAt = null;
    return true;
  }

  record(choiceId, elapsedMs, mastered = false) {
    if (this.answer || (choiceId !== null && !this.options.some(item => item.id === choiceId))) return null;
    this.answer = {
      poemId: this.poem.id,
      choiceId,
      outcome: choiceId === null ? 'skip' : choiceId === this.poem.id ? 'right' : 'wrong',
      elapsedMs: choiceId === null ? null : Math.max(0, elapsedMs),
      mastered
    };
    this.answers.push(this.answer);
    return this.answer;
  }
}

export function summarize(answers) {
  const right = answers.filter(answer => answer.outcome === 'right');
  const times = right.map(answer => answer.elapsedMs).filter(Number.isFinite).sort((a, b) => a - b);
  const middle = Math.floor(times.length / 2);
  const missed = answers.filter(answer => answer.outcome !== 'right');
  return {
    right: right.length,
    wrong: missed.filter(answer => answer.outcome === 'wrong').length,
    skip: missed.filter(answer => answer.outcome === 'skip').length,
    accuracy: answers.length ? Math.round(right.length / answers.length * 100) : null,
    average: times.length ? times.reduce((sum, time) => sum + time, 0) / times.length : null,
    median: times.length ? (times[middle] + times[Math.floor((times.length - 1) / 2)]) / 2 : null,
    mastered: new Set(right.filter(answer => answer.mastered).map(answer => answer.poemId)).size,
    missed: [...new Set(missed.map(answer => answer.poemId))]
  };
}
