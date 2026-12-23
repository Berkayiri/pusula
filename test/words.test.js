const test = require('node:test');
const assert = require('node:assert/strict');
const words = require('../src/words');

test('UTF-8 içe aktarma tekrarları ve hataları sayar, mevcut ilerlemeyi korur', () => {
  const existing = words.mergeWords([[{ en: 'Breakfast', tr: 'kahvaltı' }]]);
  const data = { wordProgress: { items: { 'word:breakfast': { memorized: true } }, history: [{ score: 1 }] } };
  const row = { id: 10, en: 'Spoon', tr: 'kaşık', level: 'A1', example_en: 'A spoon.', example_tr: 'Bir kaşık.' };
  const files = [
    Buffer.from('\uFEFF' + JSON.stringify([row, { ...row, en: ' breakfast ' }, { en: 'Eksik' }])),
    Buffer.from(JSON.stringify([{ ...row, en: 'SPOON' }, { ...row, id: 11, en: 'fork', tr: 'çatal' }])),
    Buffer.from('[bozuk'), Buffer.from([0xff]), Buffer.from('{}')
  ];
  const progress = structuredClone(data.wordProgress);
  assert.deepEqual(words.importWords(data, existing, files), { added: 2, duplicates: 2, invalid: 4 });
  assert.deepEqual(data.importedWords.map(word => word.tr), ['kaşık', 'çatal']);
  assert.deepEqual(data.wordProgress, progress);
  assert.deepEqual(words.importWords(data, existing, [Buffer.from(JSON.stringify([row]))]), { added: 0, duplicates: 1, invalid: 0 });
});

const catalog = () => words.mergeWords([[{ en: 'run', tr: 'koşmak, çalıştırmak' }, { en: 'light', tr: 'ışık' }]]);
test('birleşen kelimelerde çoklu anlam ve Türkçe karakterler doğru karşılaştırılır', () => {
  const dictionary = words.mergeWords([[{ en: 'Run', tr: 'koşmak' }], [{ en: ' run ', tr: 'KOŞMAK, çalıştırmak' }]]);
  const [entry] = dictionary.values();
  assert.equal(dictionary.size, 1);
  assert.equal(entry.tr, 'koşmak, çalıştırmak');
  assert.ok(words.correctAnswer(' ÇALIŞTIRMAK ', entry.tr));
  assert.ok(words.correctAnswer(' IŞIK ', 'ışık'));
  assert.ok(words.correctAnswer('İNCİ', 'inci'));
  assert.ok(!words.correctAnswer('isik', 'ışık'));
});
test('kart yanıtlanana kadar kalır, ezberlenemeyen bir gün bekler, ezberlenen aralıklarla tekrar sorulur', () => {
  const data = {};
  const dictionary = catalog();
  const day = 86400000;
  words.rotate(data, dictionary, 0);
  words.rotate(data, dictionary, 5 * 3600000);
  const run = words.summary(data, dictionary, 0).current;
  assert.equal(run.en, 'run');
  words.answerCard(data, dictionary, { ...run, memorized: false }, 10);
  const light = words.summary(data, dictionary, 10).current;
  assert.equal(light.en, 'light');
  words.answerCard(data, dictionary, { ...light, memorized: true }, 20);
  assert.equal(words.summary(data, dictionary, 20).current, null);
  assert.deepEqual(words.summary(data, dictionary, 20).today, { done: 2, goal: 10 });
  words.rotate(data, dictionary, day + 5);
  assert.equal(words.summary(data, dictionary, day + 5).current, null);
  words.rotate(data, dictionary, day + 20);
  const review = words.summary(data, dictionary, day + 20).current;
  assert.deepEqual([review.en, review.review], ['light', true]);
  words.answerCard(data, dictionary, { ...review, memorized: true }, day + 30);
  assert.equal(data.wordProgress.items[review.key].reviewAt, day + 30 + 3 * day);
  assert.equal(words.summary(data, dictionary, day + 30).current.en, 'run');
});
test('günlük hedef dolunca kart çıkmaz, fazladan çalışma isteyince çıkar; eski ezberler bir kez takvime bağlanır', () => {
  const rows = Array.from({ length: 8 }, (_, index) => ({ en: 'word' + index, tr: 'kelime' + index, level: 'A1' }));
  const dictionary = words.mergeWords([rows]);
  const data = { settings: { wordDailyGoal: 5 } };
  words.rotate(data, dictionary, 0);
  for (let index = 0; index < 5; index++) words.answerCard(data, dictionary, { ...words.summary(data, dictionary, index).current, memorized: true }, index);
  assert.equal(words.summary(data, dictionary, 9).current, null);
  assert.equal(words.dueForRotation(data, dictionary, 9), false);
  words.studyMore(data, dictionary, 9);
  assert.equal(words.summary(data, dictionary, 9).current.en, 'word5');
  const old = { wordProgress: { items: { 'word:a': { memorized: true, availableAt: 0 }, 'word:b': { memorized: false, availableAt: 0 } }, studied: [], history: [] } };
  assert.equal(words.scheduleReviews(old, 1000), true);
  assert.equal(words.scheduleReviews(old, 2000), false);
  assert.deepEqual([old.wordProgress.items['word:a'].reviewAt, old.wordProgress.items['word:b'].reviewAt], [1000 + 3 * 86400000, undefined]);
});
test('ters yönlü test İngilizce karşılığı sorar, yanlışlar ayrı havuzda birikir', () => {
  const dictionary = words.mergeWords([[{ en: 'run', tr: 'koşmak' }, { en: 'read', tr: 'okumak' }, { en: 'book', tr: 'kitap' }, { en: 'cup', tr: 'fincan' }]]);
  const data = {};
  words.rotate(data, dictionary, 0);
  for (let index = 0; index < 4; index++) words.answerCard(data, dictionary, { ...words.summary(data, dictionary, index).current, memorized: true }, index);
  const quiz = words.newTest(data, dictionary, { mode: 'written', direction: 'tr-en', count: 5 });
  assert.equal(quiz.words.length, 4);
  assert.ok(quiz.words.every(word => word.prompt === word.tr));
  const answers = quiz.words.map((word, index) => index ? ' ' + word.en.toUpperCase() : 'yanlış');
  assert.equal(words.finishTest(data, dictionary, quiz, answers, 10).score, 3);
  assert.equal(words.summary(data, dictionary, 10).mistakes, 1);
  const retry = words.newTest(data, dictionary, { mode: 'choice', direction: 'tr-en', source: 'mistakes' });
  assert.deepEqual([retry.words.length, retry.words[0].key], [1, quiz.words[0].key]);
  assert.ok(retry.words[0].options.includes(retry.words[0].en));
  words.finishTest(data, dictionary, retry, [retry.words[0].en], 20);
  assert.equal(words.summary(data, dictionary, 20).mistakes, 0);
});
test('yanlış test cevabı ezberi kaldırır, geçmişe ve çalışma serisine yazılır', () => {
  const data = {};
  const dictionary = catalog();
  const now = new Date('2026-11-07T11:00:00').getTime();
  words.rotate(data, dictionary, now);
  words.answerCard(data, dictionary, { ...words.summary(data, dictionary, now).current, memorized: true }, now + 1);
  const quiz = words.newTest(data, dictionary);
  assert.equal(quiz.words.length, 1);
  assert.equal(words.finishTest(data, dictionary, quiz, ['yanlış'], now + 2).score, 0);
  const summary = words.summary(data, dictionary, now);
  assert.equal(summary.memorized.length, 0);
  assert.equal(summary.history.length, 1);
  assert.equal(summary.streak, 1);
});

test('A1–B2 kartları önce gösterilir, diğer seviyeler sonradan kullanılabilir', () => {
  const data = {};
  const dictionary = words.mergeWords([[
    { en: 'subtle', tr: 'ince', level: 'C1' }, { en: 'travel', tr: 'seyahat etmek', level: 'A2' }
  ]]);
  words.rotate(data, dictionary, 0);
  const current = words.summary(data, dictionary, 0).current;
  assert.equal(current.en, 'travel');
  words.answerCard(data, dictionary, { ...current, memorized: true }, 1);
  assert.equal(words.summary(data, dictionary, 1).current.en, 'subtle');
});

test('çoktan seçmeli soruda dört benzersiz seçenek ve tek doğru anlam bulunur', () => {
  const data = {};
  const dictionary = words.mergeWords([[
    { en: 'run', tr: 'koşmak, çalıştırmak' }, { en: 'operate', tr: 'ÇALIŞTIRMAK' },
    { en: 'read', tr: 'okumak' }, { en: 'book', tr: 'kitap' }, { en: 'cup', tr: 'fincan' }
  ]]);
  words.rotate(data, dictionary, 0);
  words.answerCard(data, dictionary, { ...words.summary(data, dictionary, 0).current, memorized: true }, 1);
  const quiz = words.newTest(data, dictionary, 'choice');
  const [question] = quiz.words;
  assert.equal(new Set(question.options).size, 4);
  const correct = question.options.filter(option => words.correctAnswer(option, question.tr));
  assert.deepEqual(correct, ['koşmak']);
  assert.equal(words.finishTest(data, dictionary, quiz, correct, 2).score, 1);
  assert.equal(words.summary(data, dictionary, 2).history[0].mode, 'choice');
});
