const test = require('node:test');
const assert = require('node:assert/strict');
const { dailyGreeting } = require('../src/greeting');

test('selamlama yerel saate göre, motivasyon cümlesi yerel güne göre değişir', () => {
  const today = hour => dailyGreeting(new Date(2026, 10, 7, hour));
  assert.equal(today(8).title, 'Günaydın');
  assert.equal(today(13).title, 'İyi günler');
  assert.equal(today(19).title, 'İyi akşamlar');
  assert.equal(today(23).title, 'İyi geceler');
  assert.equal(today(0).phrase, today(23).phrase);
  assert.notEqual(today(23).phrase, dailyGreeting(new Date(2026, 10, 8)).phrase);
});

test('günlük cümleler üç yüz gün boyunca tekrar etmez', () => {
  const phrases = new Set();
  for (let offset = 0; offset < 300; offset++) phrases.add(dailyGreeting(new Date(2026, 0, 1 + offset)).phrase);
  assert.equal(phrases.size, 300);
});
