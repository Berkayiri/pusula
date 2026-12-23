const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, randomInt } = require('node:crypto');
const { addDays, dateKey } = require('./tasks');

const normalizeAnswer = value => String(value ?? '').trim().normalize('NFC').toLocaleLowerCase('tr-TR');
const keyFor = value => 'word:' + value.trim().normalize('NFC').toLocaleLowerCase('en-US');
const meanings = text => text.split(',').map(value => value.trim()).filter(Boolean);
const correctAnswer = (value, tr) => meanings(tr).some(meaning => normalizeAnswer(meaning) === normalizeAnswer(value));
const DAY = 86400000;
const preferredLevel = word => /^(A[12]|B[12])$/i.test(word.level?.trim() || '');

function mergeWords(lists) {
  const merged = new Map();
  for (const rows of lists) {
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      if (typeof row?.en !== 'string' || !row.en.trim() || typeof row.tr !== 'string' || !meanings(row.tr).length) continue;
      const key = keyFor(row.en);
      const existing = merged.get(key);
      const all = new Map();
      for (const meaning of [...meanings(existing?.tr || ''), ...meanings(row.tr)]) {
        if (!all.has(normalizeAnswer(meaning))) all.set(normalizeAnswer(meaning), meaning);
      }
      merged.set(key, {
        key, en: existing?.en || row.en.trim(), tr: [...all.values()].join(', '),
        level: existing?.level || String(row.level || ''),
        example_en: existing?.example_en || String(row.example_en || ''),
        example_tr: existing?.example_tr || String(row.example_tr || '')
      });
    }
  }
  return merged;
}
function loadWords(directories) {
  const lists = [];
  const errors = [];
  for (const directory of new Set(directories)) {
    if (!fs.existsSync(directory)) continue;
    for (const entry of require('./store').listEntries(directory).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isFile() || !/^words.*\.json$/i.test(entry.name)) continue;
      try {
        const rows = JSON.parse(fs.readFileSync(path.join(directory, entry.name), 'utf8').replace(/^\uFEFF/, ''));
        if (!Array.isArray(rows)) throw new Error();
        lists.push(rows);
      } catch {
        errors.push(entry.name);
      }
    }
  }
  return { dictionary: mergeWords(lists), errors };
}
function importWords(data, dictionary, files) {
  const known = new Set(dictionary.keys());
  const stored = data.importedWords || [];
  for (const word of stored) known.add(keyFor(word.en));
  const report = { added: 0, duplicates: 0, invalid: 0 };
  const imported = [];
  const decoder = new TextDecoder('utf-8', { fatal: true });
  for (const file of files) {
    let rows;
    try {
      rows = JSON.parse(decoder.decode(file));
      if (!Array.isArray(rows)) throw new Error();
    } catch {
      report.invalid++;
      continue;
    }
    for (const row of rows) {
      if (!Number.isSafeInteger(row?.id) || typeof row.en !== 'string' || !row.en.trim() ||
          typeof row.tr !== 'string' || !meanings(row.tr).length || typeof row.level !== 'string' ||
          !/^[ABC][12]$/i.test(row.level.trim()) || typeof row.example_en !== 'string' || typeof row.example_tr !== 'string') {
        report.invalid++;
        continue;
      }
      const key = keyFor(row.en);
      if (known.has(key)) {
        report.duplicates++;
        continue;
      }
      known.add(key);
      imported.push({ id: row.id, en: row.en.trim(), tr: row.tr.trim(), level: row.level.trim().toUpperCase(),
        example_en: row.example_en, example_tr: row.example_tr });
      report.added++;
    }
  }
  if (imported.length) data.importedWords = [...stored, ...imported];
  return report;
}
function progress(data) {
  return data.wordProgress ||= { items: {}, current: null, studied: [], history: [] };
}
// Aralıklı tekrar: ezberlenen kelime 1, 3, 7, 16 ve 35 gün sonra yeniden sorulur; hepsini geçen kalıcı sayılır.
const INTERVALS = [1, 3, 7, 16, 35];
const dailyGoal = data => [5, 10, 15, 20].includes(data.settings?.wordDailyGoal) ? data.settings.wordDailyGoal : 10;
function today(p, now) {
  const date = dateKey(new Date(now));
  return p?.day?.date === date ? p.day : { date, done: 0, extra: 0 };
}
// Sıradaki kart: önce zamanı gelen tekrarlar, sonra yeni kelimeler, en son ezberlenemeyenler. Günlük hedef dolunca kart çıkmaz.
function pickNext(data, dictionary, now) {
  const p = data.wordProgress;
  const day = today(p, now);
  if (day.done >= dailyGoal(data) + day.extra) return null;
  const items = p?.items || {};
  const keys = [...dictionary.keys()];
  const preferred = key => preferredLevel(dictionary.get(key));
  const review = keys.filter(key => items[key]?.memorized && items[key].reviewAt > 0 && items[key].reviewAt <= now)
    .sort((a, b) => items[a].reviewAt - items[b].reviewAt)[0];
  if (review) return { key: review, review: true };
  const next = keys.find(key => !items[key] && preferred(key)) || keys.find(key => !items[key]) ||
    keys.filter(key => !items[key].memorized && (items[key].availableAt || 0) <= now)
      .sort((a, b) => Number(preferred(b)) - Number(preferred(a)) || (items[a].availableAt || 0) - (items[b].availableAt || 0))[0];
  return next ? { key: next, review: false } : null;
}
function dueForRotation(data, dictionary, now) {
  const p = data.wordProgress;
  if (p?.current && dictionary.has(p.current.key)) return false;
  return Boolean(p?.current) || Boolean(pickNext(data, dictionary, now));
}
function markStudied(p, now) {
  const key = dateKey(new Date(now));
  if (!p.studied.includes(key)) p.studied.push(key);
}
function rotate(data, dictionary, now) {
  const p = progress(data);
  if (p.current && dictionary.has(p.current.key)) return;
  const next = pickNext(data, dictionary, now);
  p.current = next ? { key: next.key, startedAt: now, review: next.review } : null;
  if (next && !p.items[next.key]) p.items[next.key] = { memorized: false, availableAt: 0 };
}
function answerCard(data, dictionary, { key, startedAt, memorized }, now) {
  rotate(data, dictionary, now);
  const p = progress(data);
  if (!p.current || p.current.key !== key || p.current.startedAt !== startedAt) return;
  if (memorized) {
    const stage = p.current.review ? Math.min((p.items[key]?.stage || 0) + 1, INTERVALS.length) : 0;
    p.items[key] = { memorized: true, stage, reviewAt: stage < INTERVALS.length ? now + INTERVALS[stage] * DAY : 0 };
    markStudied(p, now);
  } else p.items[key] = { memorized: false, availableAt: now + DAY };
  p.day = { ...today(p, now), done: today(p, now).done + 1 };
  p.current = null;
  rotate(data, dictionary, now);
}
function studyMore(data, dictionary, now, count = 5) {
  const p = progress(data);
  const day = today(p, now);
  p.day = { ...day, extra: day.extra + count };
  rotate(data, dictionary, now);
}
// v1'de ezberlenen kelimeler tekrar sorulmuyordu. Hepsi aynı güne yığılmasın diye iki haftaya yayılır.
function scheduleReviews(data, now = Date.now()) {
  if (data.wordReviewVersion >= 1) return false;
  data.wordReviewVersion = 1;
  let index = 0;
  for (const item of Object.values(data.wordProgress?.items || {})) {
    if (item.memorized && item.reviewAt === undefined) Object.assign(item, { stage: 1, reviewAt: now + (3 + index++ % 14) * DAY });
  }
  return true;
}
function forget(data, dictionary, key, now) {
  const p = progress(data);
  if (!dictionary.has(key) || !p.items[key]?.memorized) return;
  p.items[key] = { memorized: false, availableAt: now + DAY };
}
function streak(studied, now) {
  const seen = new Set(studied);
  let day = dateKey(new Date(now));
  if (!seen.has(day)) day = addDays(day, -1);
  let count = 0;
  while (seen.has(day)) {
    count++;
    day = addDays(day, -1);
  }
  return count;
}
function summary(data, dictionary, now) {
  const p = data.wordProgress;
  const current = p?.current && dictionary.get(p.current.key);
  const memorized = [...dictionary.values()].filter(word => p?.items[word.key]?.memorized);
  const day = today(p, now);
  return {
    current: current ? { ...current, startedAt: p.current.startedAt, review: Boolean(p.current.review) } : null,
    memorized, streak: streak(p?.studied || [], now), history: p?.history || [],
    today: { done: day.done, goal: dailyGoal(data) + day.extra },
    reviewDue: memorized.filter(word => p.items[word.key].reviewAt > 0 && p.items[word.key].reviewAt <= now).length,
    permanent: memorized.filter(word => p.items[word.key].reviewAt === 0).length,
    mistakes: (p?.mistakes || []).filter(key => dictionary.has(key)).length
  };
}
function sample(items, count) {
  const pool = [...items];
  count = Math.min(count, pool.length);
  for (let index = 0; index < count; index++) {
    const swap = randomInt(index, pool.length);
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  return pool.slice(0, count);
}
const normalizeEn = value => String(value ?? '').trim().normalize('NFC').toLocaleLowerCase('en-US');
// options: { mode: 'written' | 'choice', direction: 'en-tr' | 'tr-en', count: 5 | 10 | 20, source: 'memorized' | 'mistakes' }
function newTest(data, dictionary, options = 'written') {
  const input = typeof options === 'string' ? { mode: options } : options || {};
  const mode = input.mode === 'choice' ? 'choice' : 'written';
  const reverse = input.direction === 'tr-en';
  const count = [5, 10, 20].includes(input.count) ? input.count : 10;
  const mistakes = input.source === 'mistakes';
  const pool = mistakes ? (data.wordProgress?.mistakes || []).map(key => dictionary.get(key)).filter(Boolean)
    : summary(data, dictionary, Date.now()).memorized;
  const ask = word => ({ ...word, prompt: reverse ? word.tr : word.en });
  const base = { id: randomUUID(), mode, reverse, mistakes };
  if (mode !== 'choice') return { ...base, words: sample(pool, count).map(ask) };
  const choices = new Map();
  for (const word of dictionary.values()) {
    if (reverse) choices.set(normalizeEn(word.en), word.en);
    else for (const answer of meanings(word.tr)) choices.set(normalizeAnswer(answer), answer);
  }
  const bank = [...choices.values()];
  const words = [];
  for (const word of sample(pool, pool.length)) {
    const distractors = bank.filter(answer => reverse ? normalizeEn(answer) !== normalizeEn(word.en) : !correctAnswer(answer, word.tr));
    if (distractors.length < 3) continue;
    words.push({ ...ask(word), options: sample([reverse ? word.en : meanings(word.tr)[0], ...sample(distractors, 3)], 4) });
    if (words.length === count) break;
  }
  return { ...base, words, insufficient: pool.length > 0 && words.length === 0 };
}
function finishTest(data, dictionary, quiz, answers, now) {
  if (!quiz.words.length || !Array.isArray(answers) || answers.length !== quiz.words.length) {
    throw new Error('Test yanıtları eksik.');
  }
  const p = progress(data);
  const missed = new Set(p.mistakes || []);
  const results = quiz.words.map((word, index) => {
    const submitted = String(answers[index] ?? '');
    const answer = word.options?.includes(submitted) ? submitted : submitted.slice(0, 500);
    const right = quiz.reverse ? normalizeEn(answer) === normalizeEn(word.en) : correctAnswer(answer, word.tr);
    const correct = (!word.options || word.options.includes(answer)) && right;
    if (correct) missed.delete(word.key);
    else {
      forget(data, dictionary, word.key, now);
      missed.add(word.key);
    }
    return { en: word.en, tr: word.tr, prompt: word.prompt || word.en, expected: quiz.reverse ? word.en : word.tr, answer, correct };
  });
  p.mistakes = [...missed].slice(-500);
  const score = results.filter(row => row.correct).length;
  p.history.unshift({ at: now, score, total: results.length, mode: quiz.mode, reverse: Boolean(quiz.reverse), mistakes: Boolean(quiz.mistakes) });
  p.history.length = Math.min(p.history.length, 200);
  markStudied(p, now);
  return { results, score, total: results.length };
}
module.exports = { correctAnswer, mergeWords, loadWords, importWords, dueForRotation, rotate, answerCard, studyMore, scheduleReviews, forget, summary, newTest, finishTest, streak, INTERVALS };
