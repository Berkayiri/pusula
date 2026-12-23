'use strict';
// Rutin şablonları. Her satır: [ad, simge, tür, hedef, birim, adım, günün bölümü, renk, günler (boşsa her gün), açıklama]
const ROUTINE_TEMPLATES = [
  ['Sağlık', 'mint', [
    ['Su iç', '💧', 'count', 8, 'bardak', 1, 'any', 'sky', null, 'Günde sekiz bardak'],
    ['Su (litre)', '🚰', 'count', 2.5, 'lt', 0.25, 'any', 'sky', null, 'Litre olarak takip'],
    ['Uyku', '😴', 'count', 8, 'saat', 0.5, 'morning', 'violet', null, 'Dün gece kaç saat uyudun?'],
    ['Erken kalk', '⏰', 'check', 1, '', 1, 'morning', 'amber'],
    ['Erken yat', '🌙', 'check', 1, '', 1, 'evening', 'violet'],
    ['Kalori', '🔥', 'limit', 2000, 'kcal', 100, 'any', 'amber', null, 'Günlük sınırını aşma'],
    ['Protein', '🥩', 'count', 100, 'gr', 10, 'any', 'rose'],
    ['Meyve ve sebze', '🍎', 'count', 5, 'porsiyon', 1, 'any', 'mint'],
    ['Vitamin', '💊', 'check', 1, '', 1, 'morning', 'mint'],
    ['İlacını al', '🩺', 'check', 1, '', 1, 'morning', 'rose'],
    ['Kahve', '☕', 'limit', 3, 'fincan', 1, 'any', 'amber', null, 'Günde en fazla üç'],
    ['Diş fırçala', '🪥', 'count', 2, 'kez', 1, 'any', 'sky'],
    ['Cilt bakımı', '🧴', 'check', 1, '', 1, 'evening', 'rose'],
    ['Güneş kremi', '🌞', 'check', 1, '', 1, 'morning', 'gold']
  ]],
  ['Hareket', 'rose', [
    ['Adım', '👟', 'count', 8000, 'adım', 1000, 'any', 'mint'],
    ['Spor', '🏋️', 'check', 1, '', 1, 'any', 'rose'],
    ['Koşu', '🏃', 'count', 5, 'km', 1, 'morning', 'rose'],
    ['Yürüyüş', '🚶', 'count', 30, 'dk', 10, 'any', 'mint'],
    ['Esneme', '🤸', 'check', 1, '', 1, 'morning', 'amber'],
    ['Şınav', '💪', 'count', 30, 'tekrar', 10, 'any', 'rose'],
    ['Plank', '🧱', 'count', 3, 'dk', 1, 'any', 'amber'],
    ['Yoga', '🧘', 'check', 1, '', 1, 'morning', 'violet'],
    ['Bisiklet', '🚴', 'count', 10, 'km', 5, 'any', 'sky'],
    ['Merdiven kullan', '🪜', 'check', 1, '', 1, 'any', 'gold']
  ]],
  ['Zihin', 'violet', [
    ['Meditasyon', '🧘', 'count', 10, 'dk', 5, 'morning', 'violet'],
    ['Günlük yaz', '📓', 'check', 1, '', 1, 'evening', 'gold'],
    ['Şükür listesi', '🙏', 'count', 3, 'madde', 1, 'evening', 'amber', null, 'Bugün iyi giden üç şey'],
    ['Nefes egzersizi', '🌬️', 'check', 1, '', 1, 'any', 'sky'],
    ['Ekransız bir saat', '📵', 'check', 1, '', 1, 'evening', 'violet'],
    ['Doğada vakit', '🌳', 'check', 1, '', 1, 'any', 'mint'],
    ['Kendine vakit', '🛁', 'check', 1, '', 1, 'evening', 'rose']
  ]],
  ['Öğrenme', 'sky', [
    ['Kitap oku', '📚', 'count', 20, 'sayfa', 5, 'evening', 'gold'],
    ['Kelime çalış', '🔤', 'count', 10, 'kelime', 5, 'any', 'sky'],
    ['İngilizce pratik', '🗣️', 'count', 15, 'dk', 5, 'any', 'sky'],
    ['Ders çalış', '🎓', 'count', 2, 'saat', 0.5, 'any', 'violet'],
    ['Soru çöz', '✏️', 'count', 40, 'soru', 10, 'any', 'amber'],
    ['Kod yaz', '💻', 'count', 1, 'saat', 0.5, 'any', 'mint'],
    ['Podcast dinle', '🎧', 'check', 1, '', 1, 'any', 'violet'],
    ['Enstrüman çal', '🎸', 'count', 20, 'dk', 10, 'evening', 'rose'],
    ['Yeni bir şey öğren', '💡', 'check', 1, '', 1, 'any', 'gold']
  ]],
  ['Üretkenlik', 'gold', [
    ['Günü planla', '🗓️', 'check', 1, '', 1, 'morning', 'gold'],
    ['En önemli üç iş', '🎯', 'count', 3, 'iş', 1, 'any', 'rose'],
    ['Pomodoro', '🍅', 'count', 4, 'oturum', 1, 'any', 'rose'],
    ['Derin çalışma', '🧠', 'count', 2, 'saat', 0.5, 'any', 'violet'],
    ['Gelen kutusunu boşalt', '📥', 'check', 1, '', 1, 'any', 'sky'],
    ['Telefonsuz sabah', '📴', 'check', 1, '', 1, 'morning', 'amber'],
    ['Masayı topla', '🧹', 'check', 1, '', 1, 'evening', 'mint'],
    ['Günü değerlendir', '🌙', 'check', 1, '', 1, 'evening', 'violet']
  ]],
  ['Ev', 'amber', [
    ['Yatağı topla', '🛏️', 'check', 1, '', 1, 'morning', 'amber'],
    ['Evi havalandır', '🪟', 'check', 1, '', 1, 'morning', 'sky'],
    ['Yemek hazırla', '🍳', 'check', 1, '', 1, 'any', 'amber'],
    ['Bulaşık', '🍽️', 'check', 1, '', 1, 'evening', 'sky'],
    ['Çöpü çıkar', '🗑️', 'check', 1, '', 1, 'evening', 'mint'],
    ['Çamaşır', '🧺', 'check', 1, '', 1, 'any', 'violet', [6]],
    ['Çiçekleri sula', '🪴', 'check', 1, '', 1, 'morning', 'mint', [1, 4]],
    ['Evcil hayvan bakımı', '🐾', 'check', 1, '', 1, 'any', 'rose']
  ]],
  ['Para', 'mint', [
    ['Harcamaları yaz', '🧾', 'check', 1, '', 1, 'evening', 'mint', null, 'Günün harcamalarını Finans’a gir'],
    ['Harcamasız gün', '💸', 'check', 1, '', 1, 'evening', 'gold'],
    ['Kumbaraya at', '🐖', 'check', 1, '', 1, 'any', 'rose'],
    ['Dışarıda yemek', '🍔', 'limit', 1, 'kez', 1, 'any', 'amber']
  ]],
  ['İlişkiler', 'rose', [
    ['Aileyi ara', '📞', 'check', 1, '', 1, 'evening', 'rose', [0]],
    ['Bir arkadaşa yaz', '💬', 'check', 1, '', 1, 'any', 'sky'],
    ['Teşekkür et', '💌', 'check', 1, '', 1, 'any', 'gold'],
    ['Sevdiklerine vakit ayır', '❤️', 'check', 1, '', 1, 'evening', 'rose']
  ]],
  ['Bırakmak istediklerim', 'amber', [
    ['Sigara', '🚭', 'limit', 0, 'adet', 1, 'any', 'rose', null, 'Sıfır hedefi'],
    ['Şeker', '🍬', 'limit', 1, 'porsiyon', 1, 'any', 'amber'],
    ['Abur cubur', '🍟', 'limit', 0, 'kez', 1, 'any', 'amber'],
    ['Gazlı içecek', '🥤', 'limit', 0, 'bardak', 1, 'any', 'sky'],
    ['Sosyal medya', '📱', 'limit', 60, 'dk', 15, 'any', 'violet'],
    ['Ekran süresi', '🖥️', 'limit', 3, 'saat', 0.5, 'any', 'sky'],
    ['Alkol', '🍷', 'limit', 0, 'kadeh', 1, 'any', 'rose'],
    ['Ertelemedim', '⏳', 'check', 1, '', 1, 'evening', 'gold']
  ]]
];
// Hazır paketler: birkaç rutini tek tıkla ekler. Adlar yukarıdaki şablonlardan seçilir.
const ROUTINE_BUNDLES = [
  ['Güne iyi başla', '🌅', ['Erken kalk', 'Yatağı topla', 'Su iç', 'Esneme', 'Günü planla']],
  ['Sağlıklı yaşam', '🥗', ['Su iç', 'Uyku', 'Adım', 'Meyve ve sebze', 'Kalori']],
  ['Öğrenci', '🎓', ['Ders çalış', 'Soru çöz', 'Kitap oku', 'Kelime çalış', 'Pomodoro']],
  ['Formda kal', '💪', ['Spor', 'Yürüyüş', 'Protein', 'Uyku', 'Su iç']],
  ['Zihin dinginliği', '🧘', ['Meditasyon', 'Günlük yaz', 'Şükür listesi', 'Ekransız bir saat']],
  ['Akşam kapanışı', '🌙', ['Günü değerlendir', 'Harcamaları yaz', 'Masayı topla', 'Erken yat']],
  ['Dijital detoks', '📵', ['Sosyal medya', 'Ekran süresi', 'Telefonsuz sabah', 'Ekransız bir saat']]
];
const routineTemplateInput = ([title, icon, kind, target, unit, step, part, color, days, note]) =>
  ({ title, icon, kind, target, unit, step, part, color, days: days || [1, 2, 3, 4, 5, 6, 0], note: note || '' });
const routineTemplateByTitle = title => ROUTINE_TEMPLATES.flatMap(([, , rows]) => rows).find(row => row[0] === title);
