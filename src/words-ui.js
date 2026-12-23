'use strict';
let wordsFilter = '';
let quiz;
let quizResult;
let quizBusy = false;
let quizAnswers = [];
let quizRequest = 0;
let quizMode = 'written';
let quizDirection = 'en-tr';
let quizCount = 10;
let quizSource = 'memorized';
let revealedCard;

function wordStats(box) {
  const { streak, memorized, today: day, reviewDue } = state.words;
  const stats = el('div', 'row word-stats');
  stats.append(el('span', 'badge word-goal' + (day.done >= day.goal ? ' reached' : ''), 'Bugün ' + Math.min(day.done, day.goal) + ' / ' + day.goal),
    el('span', 'badge', streak + ' günlük seri'), el('span', 'badge', memorized.length + ' ezberlenen'));
  if (reviewDue) stats.append(el('span', 'badge', reviewDue + ' tekrar bekliyor'));
  box.append(stats);
}
function renderWordCard(box) {
  const word = state.words.current;
  wordStats(box);
  if (!word) {
    const reached = state.words.today.done >= state.words.today.goal;
    box.append(el('p', 'muted', reached ? 'Bugünkü kelime hedefini tamamladın.' : 'Şu anda çalışılacak yeni kelime yok.'));
    if (reached) box.append(button('Beş kart daha çalış', () => change('wordMore')));
  } else {
    const cardKey = word.key + ':' + word.startedAt;
    const hideMeaning = state.settings.wordRecall && revealedCard !== cardKey;
    const title = el('div', 'row spread word-name');
    title.append(el('h3', 'word-title', word.en));
    if (word.review) title.append(el('span', 'badge word-review', 'Tekrar'));
    if (word.level) title.append(el('span', 'badge', word.level));
    box.append(title);
    const meaning = el('p', 'word-meaning', word.tr);
    meaning.hidden = hideMeaning;
    const translatedExample = el('p', 'muted word-example-translation', word.example_tr);
    translatedExample.hidden = hideMeaning || !word.example_tr;
    if (hideMeaning) {
      const reveal = button('Türkçesini göster', () => {
        revealedCard = cardKey;
        meaning.hidden = false;
        translatedExample.hidden = !word.example_tr;
        reveal.replaceWith(meaning);
        meaning.tabIndex = -1;
        meaning.focus();
      }, 'word-reveal');
      box.append(reveal);
    } else box.append(meaning);
    if (word.example_en) box.append(el('p', 'word-example', word.example_en));
    box.append(translatedExample);
    const row = el('div', 'row word-actions');
    for (const [label, memorized] of word.review ? [['Hatırladım', true], ['Unutmuşum', false]] : [['Ezberledim', true], ['Ezberleyemedim', false]]) {
      row.append(button(label, async () => {
        for (const control of row.children) control.disabled = true;
        try { await change('wordAnswer', { key: word.key, startedAt: word.startedAt, memorized }); }
        finally { for (const control of row.children) control.disabled = false; }
      }, memorized ? 'primary' : ''));
    }
    box.append(row);
  }
}
views.set('words', () => {
  const importButton = button('Kelime dosyası içe aktar', async () => {
    const report = await api('wordImport');
    if (!report) return;
    await sync();
    if (active !== 'words') return;
    render();
    const body = openModal('Kelime içe aktarma raporu');
    body.append(el('p', '', report.added + ' yeni kelime eklendi, ' + report.duplicates +
      ' tekrar atlandı, ' + report.invalid + ' hatalı kayıt atlandı.'), button('Kapat', () => modal.close()));
  }, 'primary');
  content.append(heading('Kelimeler', 'Ezberlenen kelimeleri ara veya JSON dosyalarından sözlüğünü genişlet.', importButton));
  const box = card('Ezberlenenler');
  wordStats(box);
  const search = input('wordsFilter', wordsFilter, 'search');
  const list = el('div');
  function drawList() {
    const query = wordsFilter.trim().toLocaleLowerCase('tr-TR');
    const queryEn = wordsFilter.trim().toLocaleLowerCase('en-US');
    const found = state.words.memorized.filter(word =>
      word.en.toLocaleLowerCase('en-US').includes(queryEn) || word.tr.toLocaleLowerCase('tr-TR').includes(query));
    list.replaceChildren();
    if (!found.length) list.append(el('p', 'muted', 'Ezberlenen kelime bulunamadı.'));
    for (const word of found) {
      const row = el('div', 'task spread');
      const body = el('div', 'task-body');
      body.append(el('strong', '', word.en), el('small', '', word.tr));
      row.append(body, button('Ezberlenmedi olarak işaretle', () => change('wordForget', word.key)));
      list.append(row);
    }
  }
  search.addEventListener('input', () => { wordsFilter = search.value; drawList(); });
  box.append(field('Ezberlenenlerde ara', search), list);
  drawList();
  content.append(box);
  if (state.wordErrors.length) content.append(el('p', 'error', 'Okunamayan kelime dosyaları · ' + state.wordErrors.join(', ')));
});
async function openQuiz() {
  const request = ++quizRequest;
  quizBusy = true;
  quiz = undefined;
  quizResult = undefined;
  quizAnswers = [];
  render();
  try {
    const next = await api('testStart', { mode: quizMode, direction: quizDirection, count: quizCount, source: quizSource });
    if (request === quizRequest && active === 'test') quiz = next;
  } catch (error) { showError(error); }
  finally {
    if (request === quizRequest && active === 'test') {
      quizBusy = false;
      render();
    }
  }
}
views.set('test', () => {
  content.append(heading('Test', 'Ezberlediğin kelimeleri yazarak veya seçeneklerden işaretleyerek hatırla.', button('Yeni test', openQuiz)));
  const modes = el('div', 'row quiz-modes');
  for (const [mode, name] of [['written', 'Yazma'], ['choice', 'Çoktan seçmeli']]) {
    const control = button(name, () => { if (mode !== quizMode) { quizMode = mode; return openQuiz(); } });
    control.setAttribute('aria-pressed', String(quizMode === mode));
    modes.append(control);
  }
  const option = (value, choices, apply) => {
    const control = select('quizOption', value, choices);
    control.addEventListener('change', () => {
      apply(choices.find(([key]) => String(key) === control.value)[0]);
      openQuiz();
    });
    return control;
  };
  modes.append(option(quizDirection, [['en-tr', 'İngilizce → Türkçe'], ['tr-en', 'Türkçe → İngilizce']], value => { quizDirection = value; }),
    option(quizCount, [[5, '5 soru'], [10, '10 soru'], [20, '20 soru']], value => { quizCount = value; }),
    option(quizSource, [['memorized', 'Ezberlediklerimden'], ['mistakes', 'Yanlış yaptıklarımdan · ' + state.words.mistakes]], value => { quizSource = value; }));
  content.append(modes);
  const layout = el('div', 'columns');
  const box = card(quizResult ? 'Test sonucu' : 'Kelime testi');
  if (quizBusy) box.append(el('p', 'muted', 'Test hazırlanıyor…'));
  else if (quizResult) {
    box.append(el('p', '', quizResult.score + ' / ' + quizResult.total + ' doğru'));
    for (const row of quizResult.results) {
      const item = el('div', 'task');
      const text = el('div', 'task-body');
      text.append(el('strong', '', row.prompt), el('small', '', 'Yanıtın · ' + (row.answer || 'Boş')),
        el('small', '', 'Doğru cevap · ' + row.expected));
      item.append(text, el('span', 'badge ' + (row.correct ? '' : 'urgent'), row.correct ? 'Doğru' : 'Yanlış'));
      box.append(item);
    }
  } else if (quiz?.words.length) {
    const form = el('form');
    for (const [index, word] of quiz.words.entries()) {
      if (word.options) {
        const group = el('fieldset', 'quiz-question');
        group.append(el('legend', '', (index + 1) + '. ' + word.prompt));
        for (const option of word.options) {
          const choice = input('choice-' + index, option, 'radio');
          choice.required = true;
          choice.checked = quizAnswers[index] === option;
          choice.addEventListener('change', () => { quizAnswers[index] = choice.value; });
          const label = field(option, choice);
          label.className = 'quiz-option';
          group.append(label);
        }
        form.append(group);
        continue;
      }
      const answer = input('answer', quizAnswers[index]);
      answer.autocomplete = 'off';
      answer.maxLength = 500;
      answer.addEventListener('input', () => { quizAnswers[index] = answer.value; });
      form.append(field((index + 1) + '. ' + word.prompt, answer));
    }
    const submit = el('button', 'primary', 'Testi bitir');
    submit.type = 'submit';
    form.append(submit);
    formSubmit(form, async values => {
      const id = quiz.id;
      const answers = quizMode === 'choice'
        ? quiz.words.map((_, index) => values.get('choice-' + index)) : values.getAll('answer');
      const result = await api('testFinish', { id, answers });
      await sync();
      if (active === 'test' && quiz?.id === id) { quizResult = result; render(); }
    });
    box.append(form);
  } else box.append(el('p', 'muted', quiz?.insufficient
    ? 'Dört farklı şık üretmek için sözlüğe daha fazla kelime ekle veya yazma modunu seç.'
    : quizSource === 'mistakes' ? 'Yanlış yaptığın kelime yok. Testlerde yanıldığın kelimeler burada birikir.'
      : 'Teste başlamak için önce en az bir kelime ezberle.'));
  const history = card('Test geçmişi');
  if (!state.words.history.length) history.append(el('p', 'muted', 'Henüz tamamlanan test yok.'));
  for (const row of state.words.history) {
    const item = el('div', 'task spread');
    const label = [new Date(row.at).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }), row.mode === 'choice' ? 'Çoktan seçmeli' : '',
      row.reverse ? 'TR → EN' : '', row.mistakes ? 'Yanlışlar' : ''].filter(Boolean).join(' · ');
    item.append(el('span', '', label), el('span', 'badge', row.score + ' / ' + row.total));
    history.append(item);
  }
  layout.append(box, history);
  content.append(layout);
});
