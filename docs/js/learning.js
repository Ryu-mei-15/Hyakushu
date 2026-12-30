export const LEARNING = Object.freeze({
  masteryStreak: 3,
  recentDays: 7,
  slowMs: 5000,
  sampleSize: 8
});
const DAY = 86400000;

export function emptyRecord() {
  return {
    right:0, wrong:0, skip:0, streak:0, touches:0, taken:0, remembered:0, forgotten:0,
    lastStudied:0, lastMiss:0, times:{quiz:[], karuta:[]}
  };
}

export function mastered(record) {
  return record.streak >= LEARNING.masteryStreak;
}

export function priority(record, mode = 'quiz', now = Date.now()) {
  if (!record.lastStudied && !record.right && !record.wrong && !record.skip) return 12;
  const daysSinceMiss = (now - record.lastMiss) / DAY;
  const daysSinceStudy = record.lastStudied ? (now - record.lastStudied) / DAY : LEARNING.recentDays;
  const times = record.times[mode] ?? [];
  const fractionSlow = times.length ? times.filter(time => time >= LEARNING.slowMs).length / times.length : 0;
  return 1 + Math.max(0, LEARNING.masteryStreak - record.streak)
    + (record.lastMiss && daysSinceMiss <= LEARNING.recentDays ? 5 : 0)
    + Math.min(3, Math.max(0, daysSinceStudy) / 3)
    + fractionSlow * 2;
}

export function applyEvent(record, mode, event) {
  record.lastStudied = event.at;
  if (mode === 'flash') {
    record[event.outcome === 'remembered' ? 'remembered' : 'forgotten']++;
    return;
  }
  if (event.outcome === 'right') {
    if (mode === 'quiz') {
      record.right++;
      record.streak++;
    } else record.taken++;
    if (Number.isFinite(event.elapsedMs)) {
      record.times[mode].push(event.elapsedMs);
      if (record.times[mode].length > LEARNING.sampleSize) record.times[mode].shift();
    }
    return;
  }
  record.lastMiss = event.at;
  if (mode === 'karuta') record.touches++;
  else {
    record[event.outcome]++;
    record.streak = 0;
  }
}
