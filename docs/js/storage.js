import { applyEvent, emptyRecord } from './learning.js';

export const LEGACY_KEY = 'hyakushu-v1';
export const STORAGE_KEY = 'hyakushu-v2';
export const SESSION_PREFIX = STORAGE_KEY + ':session:';
const modes = {quiz:['right','wrong','skip'], karuta:['right','touch'], flash:['remembered','forgotten']};
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validId = id => Number.isInteger(id) && id >= 1 && id <= 100;
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
const finiteTime = value => Number.isFinite(value) && value >= 0;

function importLegacy(legacy) {
  const records = {};
  for (const [id, record] of Object.entries(legacy)) {
    if (!validId(Number(id)) || String(Number(id)) !== id || !object(record)) continue;
    records[id] = {right:count(record.right), wrong:count(record.wrong),
      skip:count(record.skip), streak:count(record.streak)};
  }
  return records;
}

function isSession(session, id) {
  if (!object(session) || session.version !== 2 || session.id !== id ||
      !Object.hasOwn(modes, session.mode) || !object(session.settings) ||
      !finiteTime(session.startedAt) || !finiteTime(session.elapsedMs) ||
      !(session.endedAt === null || finiteTime(session.endedAt)) ||
      !['active','complete','interrupted'].includes(session.status) || !Array.isArray(session.events)) return false;
  return session.events.every(event => object(event) && validId(event.poemId) &&
    finiteTime(event.at) && modes[session.mode].includes(event.outcome) &&
    (event.elapsedMs == null || finiteTime(event.elapsedMs)) &&
    (event.choiceId == null || validId(event.choiceId)));
}

export class StudyStorage {
  constructor(storage) {
    this.storage = storage;
    this.failed = !storage;
    this.corrupt = false;
    this.sessions = new Map();
    this.base = this.loadBase();
    try {
      for (let i = 0; i < (storage?.length ?? 0); i++) {
        const key = storage.key(i);
        if (key?.startsWith(SESSION_PREFIX)) this.readSession(key, storage.getItem(key));
      }
    } catch {
      this.failed = true;
    }
    this.rebuild();
  }

  read(key) {
    try {
      return this.storage?.getItem(key) ?? null;
    } catch {
      this.failed = true;
      return null;
    }
  }

  write(key, value) {
    try {
      this.storage?.setItem(key, JSON.stringify(value));
    } catch {
      this.failed = true;
    }
  }

  parse(raw) {
    try {
      return JSON.parse(raw);
    } catch {
      this.corrupt = true;
      return null;
    }
  }

  loadBase() {
    const raw = this.read(STORAGE_KEY);
    if (raw !== null) {
      const base = this.parse(raw);
      if (object(base) && base.version === 2 && object(base.legacy)) return importLegacy(base.legacy);
      this.corrupt = true;
    }
    const previous = this.read(LEGACY_KEY);
    const input = previous === null ? {} : this.parse(previous);
    if (!object(input)) this.corrupt = true;
    const legacy = object(input) ? importLegacy(input) : {};
    if (raw === null && !this.corrupt) this.write(STORAGE_KEY, {version:2, legacy});
    return legacy;
  }

  readSession(key, value) {
    const id = key.slice(SESSION_PREFIX.length);
    if (value === null) {
      this.sessions.delete(id);
      return;
    }
    const session = this.parse(value);
    if (isSession(session, id)) this.sessions.set(id, session);
    else this.corrupt = true;
  }

  synchronize(key, value) {
    if (key === null) {
      this.sessions.clear();
      this.base = this.loadBase();
    } else if (key === STORAGE_KEY) {
      this.base = this.loadBase();
    } else if (key.startsWith(SESSION_PREFIX)) {
      this.readSession(key, value);
    } else return;
    this.rebuild();
  }

  rebuild() {
    const records = Array.from({length:101}, emptyRecord);
    for (const [id, record] of Object.entries(this.base)) Object.assign(records[id], record);
    const events = [...this.sessions.values()].flatMap(session =>
      session.events.map(event => ({event, mode:session.mode})));
    events.sort((a,b) => a.event.at - b.event.at);
    for (const {event, mode} of events) applyEvent(records[event.poemId], mode, event);
    this.records = records;
  }

  begin(mode, settings, startedAt = Date.now()) {
    const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    // Each tab owns distinct session keys so concurrent sessions cannot overwrite each other.
    const session = {id, version:2, mode, settings:{...settings}, startedAt, endedAt:null,
      status:'active', elapsedMs:0, events:[]};
    this.sessions.set(id, session);
    return session;
  }

  record(session, event, endedAt = null, at = endedAt ?? Date.now()) {
    session.events.push({...event, at});
    session.elapsedMs = Math.max(0, at - session.startedAt);
    if (endedAt !== null) this.close(session, 'complete', endedAt);
    else this.persist(session);
    this.rebuild();
  }

  close(session, status, endedAt = Date.now()) {
    if (!session || session.endedAt !== null) return;
    session.endedAt = endedAt;
    session.status = status;
    session.elapsedMs = Math.max(0, endedAt - session.startedAt);
    this.persist(session);
  }

  persist(session) {
    this.sessions.set(session.id, session);
    this.write(SESSION_PREFIX + session.id, session);
  }

  get history() {
    return [...this.sessions.values()]
      .filter(session => session.events.length || session.endedAt !== null)
      .sort((a,b) => b.startedAt - a.startedAt);
  }
}
