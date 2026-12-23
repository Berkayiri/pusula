'use strict';

const templateTable = (head, rows) => ({ tag: 'table', children: [
  { tag: 'thead', children: [{ tag: 'tr', children: head.map(text => ({ tag: 'th', children: [text] })) }] },
  { tag: 'tbody', children: rows.map(row => ({ tag: 'tr', children: row.map(text => ({ tag: 'td', children: [text] })) })) }
] });
const templateList = (tag, items) => ({ tag, children: items.map(text => ({ tag: 'li', children: [text] })) });
const templateCheck = text => ({ tag: 'check', checked: false, children: [text] });
// [ad, açıklama, bloklar, simge]
const noteTemplates = [
  ['Toplantı notu', 'Gündem, kararlar ve sonraki adımlar tek sayfada.', [
    { tag: 'aside', children: ['Tarih, yer ve katılımcılar: …'] },
    { tag: 'h2', children: ['Gündem'] }, templateList('ol', ['İlk konu', 'İkinci konu']),
    { tag: 'h2', children: ['Kararlar'] }, templateList('ul', ['…']),
    { tag: 'h2', children: ['Sonraki adımlar'] }, templateCheck('Kim, neyi, ne zamana kadar yapacak?'), templateCheck('Bir sonraki toplantı tarihini belirle')
  ], '🤝'],
  ['Proje taslağı', 'Bir fikir için kapsam, adımlar ve sonuç bölümleri oluştur.', [
    { tag: 'h2', children: ['Amaç'] }, { tag: 'p', children: ['Bu projeyle neyi başarmak istiyorum?'] },
    { tag: 'h2', children: ['Sonraki adımlar'] },
    templateCheck('İlk adımı belirle'), templateCheck('Kontrol tarihini seç'),
    { tag: 'h2', children: ['Notlar ve kararlar'] }, { tag: 'p', children: ['…'] }
  ], '🚀'],
  ['Haftalık plan', 'Haftanın öncelikleri, günlere dağılım ve değerlendirme.', [
    { tag: 'h2', children: ['Bu haftanın üç önceliği'] }, templateList('ol', ['…', '…', '…']),
    { tag: 'h2', children: ['Günler'] },
    templateTable(['Gün', 'Plan', 'Durum'], ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Hafta sonu'].map(day => [day, '…', '—'])),
    { tag: 'h2', children: ['Hafta sonu değerlendirmesi'] },
    { tag: 'toggle', open: true, children: [{ tag: 'summary', children: ['Neler iyi gitti, neyi değiştirmeliyim?'] }, { tag: 'p', children: ['…'] }] }
  ], '🗓️'],
  ['Ders notu', 'Bir konuyu özetle, örnek ekle ve tekrar soruları çıkar.', [
    { tag: 'h2', children: ['Konu ve kısa özet'] }, { tag: 'p', children: ['…'] },
    { tag: 'h2', children: ['Önemli kavramlar'] }, templateList('ul', ['Kavram ve açıklaması']),
    { tag: 'h2', children: ['Tekrar soruları'] },
    templateCheck('Konuyu kendi cümlelerimle anlatabilir miyim?'),
    { tag: 'p', children: ['…'] }
  ], '🎓'],
  ['Bütçe planı', 'Gelirleri, giderleri ve birikim hedefini aynı sayfada tut.', [
    { tag: 'h2', children: ['Bu ayın hedefi'] },
    { tag: 'aside', children: ['Birikim için ayırmak istediğim tutar: …'] },
    { tag: 'h2', children: ['Gelir ve giderler'] },
    templateTable(['Kalem', 'Planlanan', 'Gerçekleşen'], ['Gelir', 'Sabit gider', 'Diğer gider'].map(text => [text, '—', '—'])),
    { tag: 'p', children: ['Ay sonu değerlendirmesi: …'] }
  ], '💰'],
  ['Günlük', 'Günü birkaç satırla kapat: olanlar, iyi gelenler, yarın.', [
    { tag: 'h2', children: ['Bugün neler oldu?'] }, { tag: 'p', children: ['…'] },
    { tag: 'h2', children: ['İyi gelen üç şey'] }, templateList('ul', ['…', '…', '…']),
    { tag: 'blockquote', children: ['Yarın için tek bir niyet: …'] }
  ], '🌙']
];

function templateCard(template, apply) {
  const [name, description, , icon] = template;
  const tile = button('', () => apply(template), 'template-option');
  const copy = el('span', 'template-copy');
  copy.append(el('strong', '', name), el('span', 'muted', description));
  tile.append(el('span', 'template-icon', icon), copy);
  return tile;
}
function chooseNoteTemplate(applyTemplate) {
  const body = openModal('Sayfa şablonları');
  const list = el('div', 'stack template-list');
  for (const template of noteTemplates) list.append(templateCard(template, () => { modal.close(); applyTemplate(template); }));
  body.append(el('p', 'muted', 'Şablon, boş sayfayı hazır başlıklarla doldurur. Sonra dilediğin gibi değiştir.'), list);
}
