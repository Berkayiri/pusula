# Pusula geliştirme planı

## v2 yol haritası

En önemli kural: mevcut kullanıcı verisi (görevler, notlar, kasa, kelime ilerlemesi) hiçbir adımda kaybolmaz ve v2'ye kendiliğinden geçer. Geliştirme sırasında gerçek profil kullanılmaz. `PUSULA_PROFILE_DIR=.cache/dev npx electron .` ayrı bir profille açar.

### Biten (v2 dalı)

- Ayrı geliştirme profili (`PUSULA_PROFILE_DIR`). Bu modda otomatik başlatma kaydı yazılmaz, yedekler profilin içine alınır.
- Kilit süreleri: Pusula 15 dk, kasa 5 dk hareketsizlikte kilitlenir. İkisi de Ayarlar → Güvenlik'ten değişir. Pencere gizlenince ve Şifreler'den çıkınca anında kilitlenme sürüyor.
- Şifreler açılınca PIN veya arama kutusu kendiliğinden seçilir. Hiçbir kutu seçili değilken yazılan tuş da oraya gider.
- Yapılacak satırında görünür Düzenle düğmesi.
- Sürükleyerek sıralama: notlar, not klasörleri, hedefler, dersler, geri sayımlar, yapılacak grupları, kasa kayıtları (`src/order.js`, arayüzde `sortable`).
- İç içe not sayfaları (`parentId`). Alt sayfa üst sayfanın klasörünü izler. Üst sayfa silinince alt sayfalar birlikte çöpe gider ve birlikte geri gelir.
- Gece Altını tasarımı (kullanıcının seçtiği yön): koyu zemin, altın vurgu, serifli başlıklar. Aydınlık karşılığı Fildişi. Beş vurgu rengi. (Görünüm v3’te yenilendi; aşağıda “v3 tasarımı” bölümüne bak.) Eski profiller ilk açılışta bir kez bu görünüme geçer (`designVersion`).
- Profil: ad ve fotoğraf kullanıcı verisinde tutulur (`data.profile`), kodda kişisel bilgi yoktur. İlk kurulumda üç adımlı hoş geldin ekranı (tanıtım, ad ve fotoğraf, PIN). Eski profilde PIN'den sonra iki adımlı "Pusula yenilendi" ekranı.
- 302 motivasyon cümlesi. Bugün ekranında büyük alıntı alanı ve "Başka bir cümle" düğmesi.
- Alarm: görevde "Alarm çal" seçeneği. Ses dosyasız üretilir (`src/alarm-sound.js`, üç ses). Kilitliyken Pusula öne gelir, çalar, başlık göstermeden PIN ister. Saatinden beş dakikadan fazla sonra fark edilirse "Alarmı kaçırdın!" yazar. İki dakika sonra kendiliğinden susar.
- Yeni ayarlar: yazı boyutu, açılış sayfası, kapatınca tepside kalma, haftanın ilk günü, saatsiz görevin hatırlatma saati, alarm sesi ve ses düzeyi.
- Düzeltme: bazı klasörlerde Windows dosya türünü bildirmediği için kelime dosyaları ve yedek klasörleri tanınmıyordu (`listEntries`).
- Tamamlananlar arşivi (`data.archive`, `src/archive.js`): biten görev ve yapılacaklar çöpe değil arşive gider, kullanıcı temizleyene kadar durur. Çöpteki eski tamamlananlar bir kez arşive alınır (`archiveVersion`). Çöp süresi ayarlanır (1, 7, 30 gün; varsayılan 7).
- Yapılacaklar: öncelik, son tarih, alt maddeler; Düzenle penceresi ve silme. Takvimde yapılacak şeridinden güne sürükleyince göreve dönüşür (`todoSchedule`).
- Takvim: Ay, Hafta, Gün görünümü. Tekrarlayan görevlerin gelecek günleri soluk görünür (`src/repeat.js`, hem ana süreçte hem ekranda yüklenir). Tamamlananlar üstü çizili görünür.
- Bugün: tamamlanan görevler listede kalır ve geri alınabilir; yan kartların sırası Ayarlar'dan sürüklenerek değişir (`todayOrder`).
- Hedefler: sayısal hedef (şu anki değer, birim, +1) ve alt adımlar, ilerleme çubuğu.
- Geri sayım kendi sayfasında (Ayarlar'daki kart kaldırıldı); en yakın tarih Bugün'de büyük görünür.
- Kasa: adres alanı, şifrenin kaç gün önce değiştiği, kopyalanan şifre 30 saniye sonra panodan silinir.
- Genel arama hedefleri, dersleri ve geri sayımları da bulur.
- Kelimeler: süreli kart yerine günlük hedef (`wordDailyGoal`, 5-20 kart; kart yanıtlanana kadar kalır, hedef dolunca "Beş kart daha"). Aralıklı tekrar: ezberlenen kelime 1, 3, 7, 16, 35 gün sonra yeniden sorulur (`reviewAt`, `stage`). Eski ezberler bir kez iki haftaya yayılır (`wordReviewVersion`).
- Test: yön (EN→TR, TR→EN), soru sayısı (5, 10, 20) ve "yanlış yaptıklarımdan" kaynağı (`wordProgress.mistakes`).
- Kilit: dört veya altı haneli PIN ya da en az sekiz karakterli parola. Tür kasa dosyasında `kind` alanında tutulur; eski dosyalarda alan yoksa dört haneli sayılır.
- Notlar: otomatik kayıt (ekran yeniden çizilmez). Sayfa geçmişi: içerik değişince önceki hal saklanır (en az 10 dakika arayla, en fazla 10 sürüm, `note.versions`), sayfa menüsündeki "Sayfa geçmişi"nden geri dönülür.
- Yedekler: klasör Ayarlar'dan seçilir (`data.backupDir`). Tek dosyaya aktarma ve dosyadan içe aktarma (`exportFile`, `importFile`); kasa dosyada şifreli durur. Klasör seçme ve dosya pencereleri yalnızca birim testleriyle denendi, pencereler elle denenmedi.
- Pomodoro (eski adı Odak; `src/extras-ui.js`): hazır süreler ve serbest süre (çalışma 1-600, mola 1-120 dakika; `settings.focusWork`, `settings.focusRest` olarak hatırlanır), sayaç çalışırken kalan süre sol menüde Pomodoro satırında görünür; biten oturum `data.focus` içine yazılır. Bölümün iç anahtarı `focus` olarak kaldı, eski kayıtlar aynen okunur.
- Hesap defteri (Finans’ın ilk sekmesi; `src/money.js`, `data.money.wallets`): en fazla beş cüzdan, her birinde aylık gelir, gider, kalan; kategori dökümü; birikim hedefleri (ekle, çek). Kayıt ve hedef satırında görünür silme düğmesi (onaylı). Eski tek defter ilk açılışta kayıpsız "Ana cüzdan"a taşınır (`migrateWallets`); son cüzdan silinemez. İstatistik bütün cüzdanların toplamını kullanır; MCP’de `add_money_entry` isteğe bağlı cüzdan adı alır, `get_money_summary` cüzdan cüzdan ve toplam verir.
- Notlar yeniden tasarlandı (v2.1): solda sayfa ağacı (`src/notes-ui.js`), sağda blok düzenleyici (`src/note-editor-ui.js`, yardımcıları `src/note-dom.js`, menüler `src/note-menu-ui.js`). Ayrıntılar aşağıda, "Notlar tasarım kararları"nda.
- İstatistik ve haftalık özet (`src/insights.js`): bu hafta ve geçen hafta karşılaştırması, son 14 günün çubuk grafikleri, genel sayılar. Ayrıca veri saklanmaz, hepsi mevcut kayıtlardan hesaplanır.
- Kasa: "Güçlü şifre üret" (20 karakter). Listedeki "Zayıf" ve "Tekrar kullanılmış" rozetleri kullanıcı isteğiyle kaldırıldı (2026-12-23); geri ekleme.
- Not dışa aktarma: PDF (`printToPDF` + `@media print`) ve Markdown (`notes.noteMarkdown`).
- Hızlı ekleme: Ctrl+Alt+Boşluk küçük bir pencere açar (`quick.html`); kilitliyken de yalnızca ekleme yapar, veri okuyamaz. Ayarlar'dan kapatılabilir (`quickAdd`).
- Kısayollar: altı kısayol Kısayollar sayfasından değiştirilir (`settings.shortcuts`, `editShortcuts`); yazı yazarken kullanılanlar ayrılmıştır.
- Tanıtım turu (`showTour`, `settings.tourSeen`): ilk açılışta bir kez, Kısayollar sayfasından yeniden.
- MCP (`src/mcp.js`): Ayarlar'dan açılır, varsayılan kapalı. Yalnızca 127.0.0.1:47600 (test profilinde 47601), anahtar zorunlu, tarayıcı istekleri reddedilir, kilitliyken veri vermez. 15 araç: okuma ve ekleme (v2.2’de `get_routines`, `log_routine` eklendi; `get_money_summary` düzenli ödemeleri ve net değeri de verir); silme ve kasa yok.
- 3000 kelimelik paket `data/words-01.json` … `words-12.json` olarak uygulamaya eklendi; özgün klasör `.gitignore` içinde.
- Kişisel izler temizlendi: `package.json` yazarı, test rehberindeki ad, `src/profile.png`. Depoda izlenen ve yeni dosyalarda ad ya da e-posta geçmiyor (commit yazarı adı GitHub aşamasında ayrıca ele alınacak).

### v2.2 (22 Aralık 2026): Rutin, Finans ve yeni kabuk

Kullanıcının isteği: “Rutin” adında büyük bir günlük rutin ve alışkanlık modülü (seri, aylık ısı haritası, su, kalori, uyku gibi takipler, dolu bir şablon seçeneği), abonelik ve faturaların ve varlıkların para bölümüne eklenmesi, bölüme daha iyi bir ad, sol menünün baştan düzenlenmesi ve yalnızca renk değil daha köklü bir tasarım değişikliği.

- **Rutin** (`src/routines.js` mantık, hem ana süreçte hem ekranda yüklenir; `src/routines-ui.js`; `src/routine-templates.js`). Veri `data.routines`: `{ id, title, icon, kind, target, step, unit, days, part, color, note, createdAt, log: { tarih: sayı } }`. Türler: `check` (işaretle), `count` (hedefe kadar say), `limit` (sınırı aşma). En fazla 60 rutin; ileri tarihe ve 800 günden eskiye kayıt yazılmaz; işaretli ile sayısal tür arasında geçiş kaydı sıfırlar. Üç sekme: **Bugün** (halka, haftalık şerit, günün bölümlerine göre liste), **Genel bakış** (altı sayı, aylık ısı haritası, 14 günlük grafik, rutin başına 14 günlük şerit ve seri), **Rutinlerim** (sürükleyerek sıralama, tek onayla silme). Rutin ayrıntısında kendi ısı haritası (güne tıklayınca geçmiş gün düzeltilir) ve sayısal rutinlerde 14 günlük değer grafiği. Şablon galerisi: 9 başlıkta 72 şablon, 7 paket; var olan ad yeniden eklenmez.
- **Finans** (iç anahtar `money` olarak kaldı; eski kısayol ve ayarlar çalışır). Sekmeler `src/finance-ui.js` içinde: Hesap defteri (eski Gelir-Gider ekranı, `moneyLedgerTab`), Abonelik ve faturalar (`data.money.recurring`, en fazla 100: tür abonelik, fatura, taksit, diğer, gelir; dönem haftalık, aylık, üç aylık, yıllık; `payRecurring` cüzdana kayıt yazar ve vadeyi ilerletir; fatura öderken gerçek tutar sorulur), Varlıklar (`data.money.assets`, en fazla 100: on tür, adet × birim fiyat ya da tek tutar, borç eksi sayılır; değeri değişen varlık günde bir nokta saklar (`asset.history`, en fazla 400), net değerin seyri bunlardan hesaplanır (`worthHistory`)). Fiyatlar elle girilir; internet bağlantısı yoktur.
- **Yeni kabuk** (`src/index.html`, `src/ui.js` içinde `drawNavigation`, `src/style.css` sonunda “v2.2” blokları). Üst çubuk ve ekmek kırıntısı kaldırıldı. Pencere kaymaz; içerik, koyu zeminin üstünde duran yuvarlak köşeli bir sayfanın içinde kayar (`#workspace`). Sol menü dört gruba indi (Gün, İlerleme, Bilgi, Kasa); gruplar başlığına basınca kapanır ve hatırlanır (`settings.navClosed`); satırlarda canlı rozetler (bekleyen yapılacak, bugünün görevi, rutin 2/10, yaklaşan ödeme, çalışan Pomodoro’nun süresi). Tamamlananlar, Çöp Kutusu, Kısayollar ve Ayarlar alttaki simge sırasına taşındı. Menü yalnızca simgelere daraltılabilir (`settings.navCollapsed`; pencere 900 pikselden darsa kendiliğinden). Ctrl+1–9 sırası değişmedi; Rutin için yeni kısayol Ctrl+Shift+U.
- Yeni ayarlar: Bugün’de Rutin kartı ve yaklaşan ödeme uyarısı açılıp kapanır; açılış sayfası Rutin ya da Finans olabilir. Eski kayıtlı kart sırasına yeni kart kendiliğinden eklenir.
- Geçiş: yeni alanlar yoksa boş kabul edilir, eski veride hiçbir alan değişmez. `migrateWallets` artık cüzdan dışındaki para alanlarını korur.
- Denendi: birim testleri; gerçek tıklamalarla Rutin (46 denetim), Finans (32), menü ve kabuk (29), Notlar (108), kilit, cüzdan senaryoları; 18 ekran iki temada ve 1100×640, 760×520 pencerede taşma taraması. Elle denenmedi: Rutinlerim’de fareyle gerçek sürükle-bırak.

### v2.2 sonrası düzeltmeler (kullanıcı geri bildirimi, 22 Aralık 2026)

- Rutinde arşiv kaldırıldı (kullanıcı silmeyi iki adımlı ve gereksiz buldu). Silme tek onayla; Rutinlerim satırında çöp kutusu, ayrıntı ve düzenleme pencerelerinde de var. Eski veride kalmış `archived` işareti yok sayılır, rutin yeniden görünür.
- Yeni rutin formunda günler boş gelir (hepsi seçili gelince hangi rengin “seçili” olduğu anlaşılmıyordu). Seçilen gün dolu ve onay işaretli, seçilmeyen kesik çizgilidir; altında seçimi yazan bir satır vardır. Gün seçilmeden kaydedilmez. Şablondan açılan form şablonun günleriyle gelir.
- Birikime eklenen para ana paradan düşer: her ekleme ve çekme gününe yazılır (`saving.moves: [{ date, amount }]`, aynı günün hareketleri birleşir). Hesap defterinde **Kalan = gelir − gider − o ay birikime ayrılan**; ayrılan tutar ayrı kutuda görünür, gider sayılmaz. Çekilen para ve silinen hedefin parası kalana döner. Hareket kaydı olmayan eski birikimler bir kez, birikmiş tutarlarıyla geçiş gününe yazılır (`migrateSavingMoves`). MCP özeti `savedThisMonth` verir.

### Finans: son hareketler ve ortak birikim (kullanıcı geri bildirimi, 23 Aralık 2026)

- “Bu ayın kayıtları” listesi yerine **Son hareketler** (banka dökümü gibi): gelir, gider, birikime ayrılan ve birikimden çekilen her işlem ayrı satırda; ne olduğu, kategorisi, tarihi ve saati yazar. Kategorisiz kayıtta “Diğer” yazılmaz. Sıra: tarih, sonra giriş saati (`src/money-view.js`, `activity`; hem ana süreçte hem ekranda yüklenir).
- Saat için kayıtlar girildiği anı taşır (`entry.at`, birikim hareketinde `move.at`). Eski kayıtlarda bu alan yoktur; onlarda yalnızca tarih görünür. Başka bir güne yazılan kayıtta saat gösterilmez.
- Listede son 15 işlem tutulur; sayı listenin başındaki kutudan ya da Ayarlar → Finans’tan değişir (`settings.moneyHistory`: 15, 30, 50, 100, 250). Karar: listeden düşen işlem veriden silinmez; yoksa aylık gelir, gider ve kalan sessizce değişirdi. Sayı artırılınca eski işlemler yeniden görünür. Kullanıcı “16. gelince en eskisi silinsin” demişti; ekranda aynı sonucu görür, toplamları bozulmaz.
- Birikim hareketleri artık birleştirilmez: her ekleme ve çekme ayrı satırdır ve paranın çıktığı cüzdanı taşır (`move.walletId`). Boş birikimden çekme reddedilir.
- Ortak birikim hedefi (`data.money.shared`): her cüzdandan para eklenir, eklenen tutar o cüzdanın kalanından düşer. Hedefler varsayılan olarak cüzdana özeldir; tür, iki ya da daha çok cüzdan varken hedef penceresindeki “Bu hedef kimin?” seçeneğiyle değişir. Tür değişince geçmiş hareketlerin hangi cüzdandan düştüğü değişmez. `savedBetween(data, walletId, from, to)` imzası buna göre değişti.

### v3 tasarımı: “Atölye” (kullanıcı geri bildirimi, 23 Aralık 2026)

Kullanıcı uygulamayı beğendi ama “çok daha premium, daha profesyonel” bir görünüm istedi ve tasarımı baştan değiştirme iznini verdi.

- Pencerenin Windows çerçevesi kaldırıldı (`titleBarStyle: 'hidden'` ve `titleBarOverlay`, `src/main.js`): küçült, büyüt, kapat düğmeleri uygulamanın üst şeridinde durur, simge rengi temaya göre değişir. Pencere üst şeritten (`.window-bar`) ve menü başlığından (`.side-head`) taşınır.
- Genel arama sol menüden üst şeridin ortasına taşındı.
- Yazı: serif başlıklar bırakıldı; başlıklar ve büyük sayılar Segoe UI Variable Display, metin Segoe UI Variable Text. Serif yalnızca günün cümlesi ve alıntılarda (Sitka) kaldı. Kart başlıkları küçük büyük harf yerine normal yazılır.
- Yüzeyler: içerik sayfası, kartlar ve pencereler ince çizgi ve yumuşak gölgeyle katman katman durur; düğmeler sade (üzerine gelince altın olmaz), ana düğme vurgu renginde. Sekmeler kaydırmalı seçici gibidir. İşaret kutuları, açma kapama düğmeleri ve açılır liste oku elle çizilir.
- Açık tema (adı “Fildişi” yerine **Gündüz**) artık menüsüyle birlikte açıktır; eskiden menü iki temada da koyuydu.
- Bugün sayfasının başı bir karta dönüştü: selamlama, pusula halkaları ve üç tıklanabilir özet (yapılacak, bugünkü görev, rutin).
- Özet kutularında sayılar tek renk; gelir, gider ve birikim küçük renkli noktayla ayrılır.
- Hareket: içerik yalnızca sayfa değişince yumuşakça belirir (`.content.entering`, `src/ui.js` içinde `render`); aynı sayfadaki her güncellemede kartlar yeniden oynamaz.
- Renkler ve ölçüler `src/style.css` başındaki değişkenlerde, kabuk “v3 · kabuk”, bileşenler “v3 · Atölye tasarımı” bloğundadır. Veri biçimi değişmedi.

### GitHub yayını (23 Aralık 2026)

- Depo: https://github.com/Berkayiri/pusula (herkese açık). Yayımlanan tek dal `main`; geçmişsiz tek commit ile başladı.
- Bu klasördeki `v2` ve `master` dalları yayından önceki eski geçmiştir; kişisel bilgi içeren eski commit’ler taşır. **Bu iki dal hiçbir zaman gönderilmez**; yalnızca `git push origin main` kullanılır.
- Commit yazarı bu depoda GitHub kullanıcı adı ve GitHub’ın `noreply` adresidir (depoya özel git ayarı); kişisel e-posta herkese açık geçmişe girmez.
- Depoda kullanıcı verisi yoktur: `.cache/`, `dist/`, `node_modules/` yok sayılır. Kurulum dosyası depoya değil, GitHub’da **Releases** bölümüne elle eklenir (`dist/Pusula Setup.exe`).
- Lisans dosyası henüz yok; kullanıcının kararı bekleniyor (MIT önerildi).

### 2.0.1 · görev çubuğu simgesi

- Kaynaktan çalışan sürüm (`npm start`) kurulu Pusula ile aynı Windows kimliğini (`local.pusula.app`) kullandığı için Electron, Başlat menüsüne bu kimlikle `Electron.lnk` yazıyordu; kurulu Pusula görev çubuğunda Electron simgesiyle görünüyordu. Kaynak sürüm artık `local.pusula.app.dev` kimliğini kullanır, bütün pencerelere `src/icon.png` simgesi verilir.

### Sıradaki işler

1. Alarm sesi: kullanıcı 22 Aralık 2026’da mevcut üç sesin (Çan, Nabız, Yumuşak) yeterli olduğunu söyledi; internetten ses eklenmeyecek.
2. README, TEST_REHBERI ve simge güncellendi; sürüm 2.0.0, kurulum dosyası `dist/Pusula Setup.exe` (eski sürüm `dist/Pusula Setup 1.4.0.exe` olarak saklandı).
3. Onaylanan geliştirmelerin hepsi yazıldı.
4. Yeni özelliklerin hepsi yazıldı. Elle denenecekler: Ctrl+Alt+Boşluk kısayolunun kendisi, PDF ve Markdown kaydetme pencereleri, Notlar’da fareyle gerçek sürükle-bırak (blok ve ağaç; otomatik denemede sürükleme olayları yapay üretildi).
5. Bitirme turu yapıldı: 17 ekran Gece ve Fildişi temalarında gezildi (hata ve taşma yok). Kenar çubuğu 768 piksel yüksekliğe sığacak şekilde sıkılaştırıldı; profil düğmesi Ayarlar’ı açar. Geçiş, gerçek verinin kopyasında doğrulandı (kayıp yok).
7. MCP yazıldı. Gerçek Claude Code, Codex ve Gemini ile bağlantı elle denenecek (yalnızca deneme istemcisiyle sınandı).
8. GitHub: temiz tek commit, herkese açık. 3000 kelimelik paket depoya eklenir. (Yapıldı; “GitHub yayını” bölümüne bak.)

Şimdilik yapılmayacak: iPhone ve web sürümü.

## Tamamlananlar

- v1.4.0 · Tamamlanan takvim görevleri Çöp Kutusu’na gider, yinelenen görevlerin sonraki kaydı korunur. Tamamlanan hedefler sağdaki Başardıkların bölümünde listelenir.
- v1.4.0 · Not sayfaları klasörlere sürüklenebilir ve kaydedilince kapanır. Tablo, satır ve sütun araçları, metin ve vurgu renkleri, hizalama, bilgi kutusu, kod bloğu ve üç hazır şablon eklendi.
- v1.4.0 · Şifre kasası kompakt satırlara geçti. Şifreli gruplar, grup filtresi ve kasa içi arama eklendi.
- v1.4.0 · Ayarlar görünüm, Bugün ekranı, kelime çalışması ve başlangıç bölümlerine ayrıldı. Vurgu rengi, yoğunluk, azaltılmış animasyon ve Bugün kartlarının görünürlüğü ayarlanabiliyor. 100 günlük cümle havuzunun çoğu bütçe, birikim ve maddi hedefler üzerine.
- v1.4.0 · 30 otomatik test, örnek eski profille arayüz senaryosu ve yeni kurulum dosyasından çıkarılan uygulamanın duman testi geçti.

- v1.3.0 · Açık ve karanlık temalar, renkli kartlar ve gruplu yan menü yenilendi. Profil fotoğrafı eklendi. Esc açık iletişim kutusunu kapatıyor. Not listesi sıkıştırıldı ve satırın tamamı sayfayı açıyor. Kayıt bildirimi 1,3 saniye sürüyor.
- v1.3.0 · Bugün için tarih ve saat bazlı geri sayım, ders devamsızlığı, hedefler ve yapılacak grupları eklendi.
- v1.3.0 · Uygulama açılışında ve tepsiden yeniden açıldığında mevcut kasa PIN’i soruluyor. Kilitliyken IPC veri erişimi engelleniyor. Windows ekran kilidi Pusula’yı da kilitliyor.
- v1.3.0 · Çoklu UTF-8 JSON kelime içe aktarma ve sonuç raporu eklendi. Örnek v1 profiliyle PIN girişi, Esc, grup taşıma, not düzenleme, geri sayım, devamsızlık, hedef ve kelime içe aktarma arayüzden denendi.
- v1.3.0 · 27 otomatik test ve kaynak sürümün duman testi geçti. Windows x64 kurulum dosyası üretildi, paketten çıkarılan sürüm PIN ekranıyla açıldı ve duman testinde 0 koduyla kapandı. Doğrulamalar ayrı profillerle yapıldı.

- v1.2.0 · Bugün ekranında günlük selamlama ve 28 yerel motivasyon cümlesi eklendi. Bugünün görevleri ana alana, önümüzdeki beş gün kelime kartının altına yerleşti.
- v1.2.0 · Yapılacaklar sürükle-bırakla sıralanabiliyor. Tamamlanan madde çöpe kaydedildikten sonra ekranda yaklaşık 700 ms işaretli kalıyor.
- v1.2.0 · Kelime kartında Türkçe anlam İngilizcenin altına taşındı. Önce hatırla modu, dört seçenekli test ve A1–B2 önceliği eklendi.
- v1.2.0 · Notlar klasör ve sayfa düzenine geçti. Eski notlar Klasörsüz sayfalar’da açılıyor. Düzenleyicide blok menüsü, kontrol listesi, alıntı, numaralı liste ve ayırıcı var. Arayüz senaryosunda eski not ve görselin korunması, yeni sayfa oluşturma, görsel yapıştırma ve klasör kaldırma doğrulandı.
- v1.2.0 · 23 otomatik test geçti. İki tema incelendi, sürükle-bırak ve dört seçenekli test arayüzden denendi. Yeni Windows kurulum dosyasından çıkarılan uygulama duman testini geçti. Gerçek kullanıcı profili kullanılmadı.

- v1.1.0 · Profil alanı, çizgi ikonlar ve iki temada yenilenen tasarım eklendi. Bugün ekranındaki kelime kartı ve beş günlük görünüm sadeleştirildi.
- v1.1.0 · Yapılacaklar eklendi. Tarihli görevler Takvim’de kaldı, tarihsiz görevler alanları korunarak Yapılacaklar’a taşındı. Görev oluşturma ve düzenleme Takvim’e bağlandı. Ctrl+N yeni yapılacak kutusuna odaklanır.
- v1.1.0 · Çöp kutusu süresi 24 saate indirildi. PIN değişimi, ortak yanlış deneme kilidi ve geçici kasa dosyasını doğrulayan atomik değiştirme eklendi.
- v1.1.0 · Her değişiklikten sonra testler ve duman testi geçti. Son durumda 18 otomatik test geçti. Örnek v1 profiliyle yükseltme, açık ve karanlık tema, Yapılacaklar, Takvim, PIN değişimi ve yedekleme arayüzden doğrulandı. Yeni NSIS kurulum dosyasından çıkarılan uygulama duman testinde 0 koduyla kapandı. Gerçek kullanıcı profili kullanılmadı.

### v1.0.0 kayıtları

- Aşama 0 · Node.js ve Git doğrulandı. Yerel depo, bağımlılıklar ve duman testi hazırlandı.
- Aşama 1 · Bugün ekranı, görev düzenleyici, öncelikler ve takvim tarihine bağlı tekrarlar eklendi.
- Aşama 2 · Aylık takvim, sürükle-bırak, ertelenebilir hatırlatıcılar ve sistem tepsisi eklendi.
- Aşama 3 · Biçimlendirilmiş notlar, yapıştırılan görseller, sabitleme ve etiketler eklendi.
- Aşama 4 · 20 örnek kelime, dosya birleştirme, kelime kartı, test, geçmiş ve seri sayacı eklendi.
- Aşama 5 · PIN korumalı AES-256-GCM kasa ve otomatik kilit eklendi.
- Aşama 6 · Genel arama, çöp kutusu, tema, kısayollar, otomatik başlatma ve 14 günlük yedek döngüsü eklendi.
- Aşama 7 · Windows x64 NSIS paketi `dist/Pusula Setup.exe` olarak üretildi. Kurulum dosyasından çıkarılan uygulama ve kelime dosyası doğrulandı. Paketlenmiş uygulamanın duman testi 0 koduyla kapandı.
- Her aşamada `npm test` ve `npm start -- --smoke-test` çalıştırıldı. Son durumda 13 otomatik test geçti. Ayrı bir profilde görev, takvim, görsel yapıştırma, kelime testi, arama, çöp kutusu, şifre kasası, tema ve yedekleme için arayüz ve IPC senaryosu da geçti.
- Çalıştırma ve derleme adımları README’ye, elle doğrulama adımları `TEST_REHBERI.md` dosyasına yazıldı.

## Notlar tasarım kararları (v2.1)

- Düzen: Notlar bölümü pencerenin tamamını kullanır. Solda 272 piksellik sayfa ağacı (gizlenebilir), sağda ortalanmış, en çok 848 piksel genişliğinde yazı sayfası. Üstte kırıntı yolu (klasör / üst sayfa / sayfa), kayıt durumu ve son düzenleme, sabitleme ve sayfa menüsü.
- Ağaç: Sabitlenenler, Sayfalar (klasörsüz) ve Klasörler bölümleri. Sayfalar ve klasörler açılıp kapanır. Sürükleyip bırakma: satırın üst çeyreği önüne, alt çeyreği arkasına, ortası içine (alt sayfa) taşır; klasöre bırakılan sayfa o klasöre geçer (`noteArrange`). Sayfa kendi alt sayfasının içine taşınamaz. Arama başlıkta ve içerikte arar; etiket süzgeci ayrı düğmededir.
- Yeni sayfa hemen kaydedilmez: ağaçta soluk bir satır olarak görünür, ilk yazıdan yaklaşık bir saniye sonra kaydedilir. Hiçbir şey yazılmadan bırakılan sayfa kayıt oluşturmaz. Başlığı boş sayfa "Başlıksız" adıyla saklanır.
- Otomatik kayıt 1,2 saniye sonra, imleç yerinden oynamadan yapılır; ayrıca pencere arka plana geçince ve sayfadan ayrılırken. Ctrl+S hemen kaydeder. Kayıt başarısız olursa ayrılmadan önce sorulur.
- Geriye uyum: not gövdesinin biçimi aynı kaldı, yalnızca üç ek var: küçük başlık (`h4`), açılır blok (`toggle`, ilk çocuğu `summary`) ve isteğe bağlı sayfa simgesi (`note.icon`, tek emoji). Eski bir sayfa açılınca gövdesi değişmez; başlık, etiket, simge ya da sabitleme değiştiğinde gövde olduğu gibi geri yazılır. Gövde ancak kullanıcı yazıya dokununca yeniden biçimlenir (başıboş satırlar paragrafa sarılır, metin ve biçim aynı kalır).
- Simge ve sabitleme içerik sayılmaz: `notePatch` düzenleme tarihini ve sayfa geçmişini etkilemez.
- Bloklar: metin, Başlık 1-3 (`h2`, `h3`, `h4`), madde ve numaralı liste (Tab ile iç içe), yapılacak, alıntı, bilgi kutusu, ayırıcı, kod, açılır blok, tablo, görsel. `/` menüsü aranabilir ve ok tuşlarıyla gezilir. Markdown kısayolları: `# `, `## `, `### `, `- `, `1. `, `[] `, `[x] `, `> `, `>> ` (açılır blok), `---`, üç ters tırnak.
- Satır başındaki tutamaç: "+" altına satır ekleyip menüyü açar; tutamaç sürüklenince blok taşınır, tıklanınca Sil, Çoğalt, Yukarı/Aşağı taşı ve "Şuna dönüştür" menüsü açılır. Ctrl+Shift+↑/↓ bloğu taşır.
- Metin seçilince biçim çubuğu çıkar: kalın, italik, altı çizili, üstü çizili, kod, yazı ve vurgu rengi, hizalama.
- Düzenleyicinin kendi geri al/yinele geçmişi vardır (Ctrl+Z, Ctrl+Y).
- Başka yerden yapıştırılan biçimli metin izinli bloklara indirgenir; stil, bağlantı ve betikler atılır.
- Satır içi stil kullanılmaz (CSP). Yazdırma görünümünde (`@media print`) ağaç, çubuklar ve tutamaçlar gizlenir; kapalı açılır bloklar açık basılır.

## Kalanlar

- Kurulum sihirbazını çalıştırıp gerçek bir Windows oturum kapatma ve açma döngüsünde otomatik başlatmayı doğrulamak.
- Windows bildirimini ve tepsi davranışını gerçek kullanıcı oturumunda elle kontrol etmek.

## Kararlar

- Tamamlanan takvim görevi 24 saat geri alınabilir. Daha önce tamamlanmış takvim kayıtları da yükseltme sırasında çöpe taşınır. Geri alıp yeniden tamamlamak aynı tekrarı ikinci kez oluşturmaz.
- Not renkleri ve hizalama izinli değerlerle saklanır. Tablolar düzenlenebilir not bloklarıdır. Hazır şablon boş yeni bir sayfaya uygulanır.
- Uygulama ve şifre kasası aynı PIN’i ve yanlış deneme kilidini kullanır. PIN, uygulama arayüzüne erişimi sınırlar. Diskte yalnızca kasa AES-GCM ile şifrelenir.
- Kilitliyken bekleyen görevler ayrıntısız bir bildirim gösterir. Görev başlıkları ve işlemleri PIN doğrulandıktan sonra açılır.
- Sayaç için saat girilmezse hedef tarih yerel saatle 00.00’da başlar. Devamsızlık hakkı dolduğunda kalan hak 0 olarak görünür ve aşım ayrıca gösterilir.
- Yeni yapılacaklar seçilen gruba eklenir. Grubu kaldırmak aktif ve çöpteki maddeleri Genel’e taşır. Eski maddeler Genel altında görünür.
- İçe aktarılan kelimeler kullanıcı verisinde ve yedeklerde tutulur. Büyük/küçük harf ve kenar boşlukları göz ardı edilerek tekrar kontrolü yapılır. Okunamayan veya bozuk her dosya bir hata olarak sayılır. Dosya başına sınır 20 MB’tır.
- Önce hatırla varsayılan olarak açık. Ayarlardan kapatılabilir. Türkçe anlam ve örnek çevirisi açılana kadar gizlidir. A1–B2 kartları kendi tekrar kuralları içinde önceliklidir.
- Sayfalar kendiliğinden ya da Ctrl+S ile kaydedilir (v2.1’de **Sayfayı kaydet** düğmesi kaldırıldı). Bir klasör kaldırıldığında sayfaları klasörsüz Sayfalar bölümüne taşınır. Yedekler kaydedilmiş klasörleri, sayfaları ve görselleri içerir.
- Profil aktarımı ilk açılışta ve eski yedek geri yüklendiğinde uygulanır. Tarihli görevler, notlar, görseller, kelime ilerlemesi ve kasa biçimi korunur.
- Yeni çöp kayıtları 24 saat boyunca geri alınabilir. Yükseltmeden önce çöpte bulunan kayıtlara ilk açılıştan itibaren bir defalık 24 saatlik geri alma süresi tanınır.
- PIN değişimi kasayı kilitler. Önceden alınmış yedeklerde kasa, yedek alındığı sırada geçerli olan PIN ile açılır.
- Sade HTML, CSS ve JavaScript kullanıldı. Notlar izinli etiketlerden oluşan bir yapı olarak saklanır. PNG, JPEG, GIF ve WebP görselleri ayrı dizinde tutulur. Yapıştırılan görsel başına sınır 12 MB’tır.
- Saat alanı boş ve hatırlatıcı açık bir görev 09.00’da hatırlatılır. Yarına erteleme, görevin özgün saatini veya 09.00’ı kullanır. Kapatılan fakat tamamlanmayan veya ertelenmeyen hatırlatma, sonraki açılışta kaçırılanlar listesine döner.
- Aylık tekrar seçilen günü, yıllık tekrar özgün ay ve günü korur. Daha kısa ayda ayın son günü kullanılır.
- Kelime ilerlemesi İngilizce kelimenin normalize edilmiş biçimine göre tutulur. Tekrar bekleme süresi 24 saattir. Bugün henüz çalışma yapılmadıysa seri dünkü son çalışmayı da kapsar.
- Kasanın anahtarı rastgele salt ile scrypt kullanılarak türetilir. PIN kaydedilmez. Yanlış deneme sayacı ve süreli kilit yeniden açılışta da korunur. Dört haneli PIN’in olası değerleri sınırlıdır ve uygulama içi kilit, şifreli dosyanın kopyasına çevrimdışı deneme yapılmasını engelleyemez.
- Otomatik yedek Pusula çalışırken yerel takvim gününde bir kez alınır. Elle alınan yedek aynı günün yedeğini yeniler. Geri yükleme seçilen anlık görüntünün tamamını kullanır ve kesilirse bir sonraki açılışta kaldığı yerden tamamlanır.
- Ctrl+1–9 ilk dokuz bölüme gider (Bugün, Yapılacaklar, Takvim, Notlar, Kelimeler, Test, Hedefler, Ders Devamsızlığı, Geri Sayım); v2.2’de menü grupları değişse de bu sıra korunur. Kısayollar sayfası menünün altındaki simgeden açılır.
- Rutin serisi yalnızca rutinin geçerli olduğu günleri sayar; bugün henüz yapılmadıysa seri bozulmuş sayılmaz. Sınırlı rutinde kayıt girilmeyen gün tutulmuş sayılmaz (sınırın altında kaldığını yazman gerekir).
- Düzenli ödemede “Ödendi” cüzdana kayıt yazar ve vadeyi bir dönem ilerletir; “Bu dönemi atla” kayıt yazmadan ilerletir. Cüzdan silinince ödeme ilk cüzdana bağlanır.
- Kurulum dosyası mevcut kullanıcı için ve imzasız üretildi. Duman testi proje içindeki ayrı bir profil kullanır. İşletim sistemi başlangıç kaydı ve otomatik yedek bu testte devre dışıdır.

## Engeller

- Windows’un bazı dizin yeniden adlandırmalarında geçici `EPERM` oluştu. Atomik kayıtlara sınırlı yeniden deneme eklendi ve yedekleme testi geçti.
- Çalışma alanı sınırı nedeniyle kurulum sihirbazı ve gerçek Windows başlangıç kaydı çalıştırılmadı. Kurulum dosyasından çıkarılan `Pusula.exe` ile duman testi ve kurulu sürüm için başlangıç yolu ve argüman testi tamamlandı.

- Kurulum dosyası üretilirken `dist/win-unpacked/resources/app.asar` başka bir uygulama tarafından açık tutulursa (22 Aralık 2026’da Claude masaüstü uygulaması tutuyordu) `npm run build:win` “EBUSY” ile durur. Çözüm: `npm run build:win -- -c.directories.output=.cache/yapim` ile geçici klasöre üretip `Pusula Setup.exe` ve `win-unpacked` içeriğini `dist/` içine kopyalamak.

## Bilinen sorunlar

- Uygulamanın npm çalışma zamanı bağımlılığı yoktur. Paketleme araç zincirinin geliştirme bağımlılıklarında npm denetimi altı orta önem düzeyinde uyarı raporladı. Bu paketler kurulum dosyasına dahil edilmez.
