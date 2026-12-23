# Pusula v2 elle test rehberi

Denemeler için örnek görevler, notlar ve sahte şifreler kullan. Kendi verilerine dokunmadan denemek istersen Pusula’yı boş bir klasörü gösteren `PUSULA_PROFILE_DIR` ortam değişkeniyle başlat. Hatırlatıcı, otomatik başlatma ve hızlı ekleme kısayolunu kurulu Windows sürümünde dene.

## Kurulum ve ilk açılış

1. `dist/Pusula Setup.exe` dosyasını çalıştır → Türkçe kurulum sihirbazı açılır.
2. Boş bir profille aç → Karşılama ekranı adını, soyadını, isteğe bağlı fotoğrafını ve bir PIN ya da parola ister. Beş haneli PIN reddedilir; dört haneli PIN, altı haneli PIN ve en az sekiz karakterli parola kabul edilir.
3. Karşılama bitince → Sağ altta tanıtım turu açılır. **İleri** ile bölümleri gezdirir, **Turu atla** kapatır. Yeniden açılışta tur kendiliğinden gelmez.
4. Eski sürümden yükselttiysen → “Pusula yenilendi” ekranı yalnızca adını sorar. Görevler, yapılacaklar, notlar, görseller, kelime ilerlemesi ve kasa kayıtları yerindedir; eski PIN aynen çalışır.
5. **Ayarlar**’da **Bilgisayar açılınca otomatik başlat** işaretlidir. Oturumu kapatıp aç → Pusula kendiliğinden açılır. Pusula açıkken bir daha başlatınca mevcut pencere öne gelir.

## Görünüm ve kilit

1. Pencerenin Windows çerçevesi yoktur: küçült, büyüt ve kapat düğmeleri sağ üstte uygulamanın içinde durur; pencere üst şeritten ya da **Pusula** yazısının çevresinden tutulup taşınır, üst şeride çift tıklayınca büyür. Arama kutusu üst şeridin ortasındadır.
   - Sol menü Gün, İlerleme, Bilgi ve Kasa gruplarına ayrılır; seçili bölüm açık bir zeminle ve vurgu rengindeki simgesiyle görünür. Satırların sağında canlı sayılar durur (bekleyen yapılacak, bugünün görevi, rutin, yaklaşan ödeme). Altta dört simge (Tamamlananlar, Çöp Kutusu, Kısayollar, Ayarlar) ile adın ve fotoğrafın (yoksa baş harflerin) durur. Üst çubuk yoktur; içerik yuvarlak köşeli bir sayfanın içinde kayar.
   - Bir grubun başlığına bas → Grup kapanır; Pusula’yı kapatıp açınca kapalı kalır. Kapalı grupta bulunduğun sayfa yine görünür.
   - **Pusula** yazısının yanındaki düğmeye bas → Menü yalnızca simgelere daralır; simgenin üstünde durunca adı çıkar. Pencereyi çok daraltınca menü kendiliğinden daralır.
2. **Ayarlar → Görünüm**’de Gece ve Gündüz temalarını, vurgu rengini, yoğunluğu ve yazı boyutunu değiştir → Arayüz hemen değişir, yeniden açılışta korunur.
3. Pusula’yı tepsiye kapatıp yeniden aç → PIN sorulur. Yanlış PIN reddedilir.
4. **Ayarlar → Güvenlik**’te kilit sürelerini kısalt ve bekle → Önce kasa, sonra Pusula kilitlenir.
5. **PIN’i veya parolayı değiştir** → Mevcut değer yanlışsa ya da tekrar farklıysa reddedilir. Değişince eski değer çalışmaz, kasa kayıtları yenisiyle açılır.

## Yapılacaklar

1. Ctrl+N → Yapılacaklar açılır ve yazı kutusu odaklanır. Bir madde yazıp Enter’a bas.
2. Maddenin ayrıntısını aç → Başlık, öncelik, son tarih ve alt maddeler düzenlenir; alt maddeler satırda işaretlenebilir.
3. Maddeyi tutamacından sürükle → Sıra kaydedilir. Alt+↑ ve Alt+↓ de sırayı değiştirir.
4. Yuvarlak düğmeye bas → Madde **Tamamlananlar**’a gider. Oradan **Geri al** ile döner.
5. Grup oluştur, maddeyi gruba taşı, grubu kaldır → Maddeler Genel’e döner.

## Bugün, takvim ve alarm

1. Takvim’den bugüne saatli bir görev ekle → Bugün’de görünür. Tamamlayınca üstü çizili kalır ve **Geri al** çıkar (Ayarlar’dan kapatılabilir).
2. Takvim’de Ay, Hafta ve Gün görünümleri arasında geç → Seçim hatırlanır.
3. Haftalık tekrarlayan bir görev ekle ve sonraki aylara git → Gelecek tekrarlar soluk olarak görünür. Görevi tamamlayınca sıradaki tarihe geçer.
4. 31 Ocak’a aylık, ayın 31’inde tekrarlanan görev ekle ve tamamla → Şubat’ın son gününe, sonra 31 Mart’a geçer.
5. Görevi başka bir güne sürükle → Tarihi değişir. Takvimin altındaki yapılacak etiketini bir güne sürükle → Yapılacak o günün görevine dönüşür.
6. Birkaç dakika sonrasına hatırlatıcılı bir görev ekle → Saati gelince bildirim ve küçük pencere çıkar. Erteleme seçenekleri ve **Tamamlandı** çalışır.
7. Aynı şekilde **Alarm** seçeneğini aç → Saati gelince alarm sesi çalar. Pusula kilitliyken alarm yine çalar ve kilit ekranında görev başlığı olmadan PIN ister.
8. Alarmın saati gelmeden tepsiden **Çıkış** yap, saat geçince aç → “Alarmı kaçırdın!” uyarısı görünür.
9. **Ayarlar**’da Bugün kartlarının sırasını değiştir → Bugün ekranı yeni sırayla çizilir.

## Hedefler, geri sayım, devamsızlık

1. Sayısal bir hedef ekle (hedef 20, birim “kitap”) → İlerleme çubuğu görünür. **+1** ve **Değer gir** çubuğu günceller.
2. Alt adımlı bir hedef ekle → Adımları işaretledikçe ilerleme artar. Hedefi tamamla → Başardıkların’a geçer.
3. **Geri Sayım** sayfasından bir tarih ekle → Kalan süre sayfada ve Bugün’de büyük olarak görünür.
4. Ders Devamsızlığı’nda toplam hakkı 4 olan bir ders aç, **+1 devamsızlık**’a bas → Kalan hak 3 olur.

## Rutin

1. **Rutin**’i aç (Ctrl+Shift+U) → Boş sayfada şablonlara ve kendi rutinini yazmaya götüren düğmeler görünür.
2. **Şablonlar**’da “Sağlıklı yaşam” paketini ekle → Su, uyku, adım, meyve gibi rutinler listeye gelir. Aynı paketi yeniden ekle → Var olanlar ikinci kez eklenmez.
3. Arama kutusuna “kalori” yaz → Yalnızca eşleşen şablonlar kalır. **Ekle** tek tıkla ekler, kalem simgesi önce düzenleme penceresini açar.
4. **+ Yeni rutin** ile kendi rutinini yaz: ad, simge, tür (işaretle, say, sınırla), hedef ve birim, günler, günün bölümü, renk → Günler boş gelir; dokunduğun gün dolar ve onay işareti alır, altındaki satır seçimini yazar. Kaydedince rutin listede seçtiğin bölümün altında görünür. Adsız ya da hiç gün seçilmemiş kayıt reddedilir.
5. İşaretli bir rutinin yuvarlağına bas → Tamamlanır, üstteki halka ve menüdeki sayı (örneğin 3/10) artar. Yeniden bas → Geri alınır.
6. Sayılan bir rutinde **+** ve **−** ile değeri değiştir, sayının üstüne basıp tam değeri yaz → Çubuk dolar; hedefe varınca tamamlanmış sayılır. Sınırlı bir rutinde sınırı aş → Değer kırmızı görünür ve rutin tutulmamış sayılır.
7. Haftalık şeritte dünü seç → Dünün kayıtları açılır ve düzeltilebilir. İleri tarihe kayıt yazılamaz.
8. **Genel bakış** sekmesi → Bugünün oranı, en uzun seri, 30 günlük oran gibi sayılar, aylık ısı haritası (koyu gün daha çok rutin tutulmuş gündür), 14 günlük grafik ve her rutinin kendi şeridi görünür. Haritada bir güne bas → Bugün sekmesi o günle açılır.
9. Bir rutinin adına bas → Ayrıntı penceresi serisini, oranını ve kendi ısı haritasını gösterir. Haritada geçmiş bir güne bas → O gün işaretlenir ya da değeri sorulur.
10. **Rutinlerim** sekmesinde rutinleri sürükleyip sırala. Bir satırdaki çöp kutusuna bas → Tek onayla rutin kayıtlarıyla birlikte silinir. Aynı silme, rutinin ayrıntı ve düzenleme pencerelerinde de vardır.
11. **Bugün** sayfasında Rutin kartı ilk rutinleri gösterir ve oradan işaretlenir. **Ayarlar**’da “Rutin kartı”nı kapat → Kart kaybolur.

## Pomodoro, Finans, istatistik

1. **Pomodoro**’da 15 dk seç ve başlat → Halka dolmaya başlar; başka sayfaya geçince kalan süre sol menüde Pomodoro satırının yanında görünür. Süre dolunca ses çalar, oturum **Bugünkü oturumlar**’a yazılır ve mola başlar.
2. Çalışma kutusuna 40, Mola kutusuna 7 yaz → Sayaç 40:00 gösterir. Pusula’yı kapatıp aç → Süreler 40 ve 7 olarak durur. Çalışmaya 0 ya da 700 yaz → Uyarı çıkar, süre değişmez.
3. **Finans → Hesap defteri**’nde bir gelir ve farklı kategorilerde iki gider ekle → Gelir, gider ve kalan güncellenir; kategori dökümü yüzdeleri gösterir. **Son hareketler**’de her işlem ayrı satırdadır: ne olduğu (“Gelir geldi”, “Harcama yapıldı”), kategorisi, tarihi ve saati yazar; kategorisiz kayıtta “Diğer” yazmaz. Önceki aya geç → Üstteki toplamlar o aya döner, liste o ayın sonuna kadarki son işlemleri gösterir.
   - 16 işlem ekle → Listede en yeni 15 kalır, altta kaç işlemin listeden düştüğü yazar; üstteki toplamlar değişmez. Listenin başındaki kutudan (ya da **Ayarlar → Finans**’tan) “Son 30 işlem”i seç → Düşen işlemler yeniden görünür.
4. Bir işlemin satırındaki çöp kutusuna bas → Onay sorulur; onaylayınca kayıt silinir ve toplamlar güncellenir. Birikim hareketlerinde çöp kutusu yoktur; geri almak için **Çek** kullanılır.
5. Bir birikim hedefi ekle → Üstte **Birikime ayrılan** kutusu belirir. **Ekle** ile 200 gir → Yüzde ve çubuk güncellenir, **Birikime ayrılan** 200 olur ve **Kalan** 200 azalır (gider değişmez). **Çek** ile 50 gir → Kalan 50 artar; birikimde olandan fazlası çekilemez. İki hareket de Son hareketler’de “Birikime ayrıldı” ve “Birikimden çekildi” diye saatiyle görünür. Hedefin satırındaki silme düğmesi onay sorar; silinince biriken para kalana geri döner.
6. **+ Yeni cüzdan** ile ikinci bir cüzdan aç ve içine bir kayıt ekle → Cüzdanlar sekme olarak görünür; her birinin kayıtları ve özeti ayrıdır. **Yeniden adlandır** adı değiştirir. Beş cüzdan varken altıncıyı eklemeyi dene → “En fazla 5 cüzdan” uyarısı çıkar.
   - İki cüzdan varken **+ Birikim hedefi**’ne bas → “Bu hedef kimin?” sorusu çıkar; varsayılan “Yalnızca bu cüzdanın”dır. “Ortak”ı seçip kaydet → Hedef her cüzdanda **Ortak** rozetiyle görünür. İkinci cüzdandayken ortak hedefe 300 ekle → Yalnızca o cüzdanın kalanı 300 azalır; hedefin altında “Bu cüzdandan: ₺300” yazar.
7. İçinde kayıt olan bir cüzdanda **Cüzdanı sil**’e bas → Kaç kaydın silineceği yazılır ve onay istenir. Tek cüzdan kaldığında silme düğmesi görünmez.
8. **Finans → Abonelik ve faturalar**’da hazır önerilerden birine (örneğin Netflix) bas, tutar ve gün gir → Liste vade sırasına dizilir; üstte aylık gider, aylık gelir ve yıllık toplam görünür.
9. Vadesi üç gün içinde olan bir ödeme ekle → Sekmede ve sol menüde Finans’ın yanında sayı, Bugün sayfasında “Yaklaşan bir ödemen var” uyarısı çıkar. Vadesi geçmiş ödeme kırmızı rozet alır.
10. Bir faturada **Ödendi**’ye bas → Gerçek tutar sorulur; onaylayınca seçili cüzdana gider kaydı yazılır ve vade bir dönem ilerler. Abonelikte tutar sorulmaz. **Bu dönemi atla** kayıt yazmadan ilerletir. Düzenli gelirde düğme **Geldi** olur ve gelir kaydı yazar.
11. **Finans → Varlıklar**’da 10 gram altın (birim fiyatı sen yazarsın) ve bir borç ekle → Net değer varlıklar eksi borçlardır; dağılım çubuğu ve türlere göre liste güncellenir. Bir varlığın değerini değiştir → “Net değerin seyri” grafiğine bugünün noktası yazılır.
12. **İstatistik**’i aç → Haftalık özet bu haftanın sayılarını (rutin tutma oranı dahil) geçen haftayla karşılaştırır; iki grafik son 14 günü gösterir.

## Notlar

1. Notlar’ı aç → Solda sayfa ağacı, sağda “Kaldığın yerden devam et” ekranı, son düzenlenen sayfalar ve şablonlar görünür. Eski sürümden gelen sayfalarını tek tek aç → İçerikleri eksiksiz ve aynı biçimde durur.
2. **Yeni sayfa**’ya bas, başlık yaz, Enter’a bas ve birkaç satır yaz → Üstte “Kaydediliyor…”, ardından “Kaydedildi · son düzenleme …” yazar; imleç yerinden oynamaz. Başka bölüme gidip dön → Sayfa açık ve yazdıkların yerinde.
3. Boş satırda `/` yaz → Blok menüsü açılır; yazdıkça süzülür, ok tuşları ve Enter ile seçilir. Başlık, yapılacak listesi, alıntı, bilgi kutusu, açılır blok, kod ve tablo ekle; bir görseli Ctrl+V ile yapıştır → Sayfadan çıkıp dönünce hepsi durur.
4. Satır başına `# `, `## `, `- `, `1. `, `[] `, `> `, `---` yaz → Sırasıyla başlık, orta başlık, madde, numaralı liste, yapılacak, alıntı ve ayırıcı oluşur. Listede Tab iç maddeye çevirir, Shift+Tab geri alır; boş maddede Enter listeden çıkar.
5. Bir satırın üstüne gel → Solunda “+” ve tutamaç görünür. Tutamacı sürükle → Blok yeni yerine taşınır. Tutamaca tıkla → Sil, Çoğalt, taşıma ve “Şuna dönüştür” seçenekleri çıkar.
6. Bir sözcüğü seç → Biçim çubuğu çıkar; kalın, italik, altı çizili, üstü çizili, kod, renk ve vurgu uygulanır. Ctrl+Z geri alır.
7. Başlığın üstündeki **Simge ekle** ile bir simge seç; **Etiket ekle**’ye bir etiket yaz; iğneye bas → Simge ağaçta görünür, sayfa Sabitlenenler’e çıkar.
8. Ağaçta bir sayfanın yanındaki “+” ile alt sayfa ekle → Alt sayfa girintili görünür; üstteki yol “üst sayfa / alt sayfa” olur ve üst sayfanın altında listelenir.
9. Ağaçta bir sayfayı başka bir sayfanın ortasına, önüne ve bir klasörün üstüne sürükle → Sırasıyla alt sayfa olur, sırası değişir, klasöre taşınır. Yeni yer Pusula’yı kapatıp açınca da korunur.
10. Arama kutusuna sayfanın içinde geçen bir sözcük yaz → Eşleşen sayfalar listelenir; Esc aramayı temizler. Etiket düğmesinden bir etiket seç → Yalnızca o etiketli sayfalar kalır.
11. İçeriği değiştir, sağ üstteki “…” menüsünden **Sayfa geçmişi**’ni aç → Önceki hal listelenir; **Bu hale dön** sayfayı geri getirir.
12. “…” menüsünden **PDF olarak dışa aktar** ve **Markdown olarak dışa aktar** → PDF beyaz sayfada başlık ve içerikten oluşur (ağaç ve düğmeler yoktur); Markdown dosyasında başlıklar, listeler ve tablo okunur.
13. Alt sayfası olan bir sayfayı sil → Kaç alt sayfanın birlikte gideceği sorulur; alt sayfalar da Çöp Kutusu’na gider, geri alınca birlikte döner.
14. Giriş ekranındaki bir şablona bas → Sayfa, şablonun başlıkları ve simgesiyle açılır.
15. Ayarlar’dan Gündüz temasına geç ve Notlar’a bak → Ağaç, sayfa, menüler ve biçim çubuğu okunaklıdır.

## Kelimeler ve test

1. Bugün’deki kelime kartında **Türkçesini göster**’e bas, sonra **Ezberledim** ya da **Ezberleyemedim** de → Yeni kart gelir, “Bugün n / hedef” sayacı artar.
2. Günlük hedef dolunca → “Bugünkü kelime hedefini tamamladın” yazar ve **Beş kart daha çalış** çıkar.
3. Ezberlenen bir kelime ertesi gün “Tekrar” etiketiyle gelir. **Hatırladım** aralığı uzatır (1, 3, 7, 16, 35 gün), **Unutmuşum** baştan başlatır.
4. **Test**’te yönü, soru sayısını ve kaynağı seç; yazmalı ve çoktan seçmeli testi bitir → Puan, doğrular ve yanlışlar görünür. Yanlışlar “yanlış yaptıklarım” kaynağında toplanır.
5. **Kelime dosyası içe aktar** ile README’deki biçimde bir dosya seç → Eklenen, tekrarlanan ve hatalı kayıtlar ayrı sayılır.

## Şifre kasası

1. **Şifreler**’e gir ve PIN’i yaz → Kayıtlar maskeli listelenir. Yazmaya başlayınca imleç tıklamadan arama kutusuna gider.
2. **+ Yeni kayıt**’ta **Güçlü şifre üret**’e bas → 20 karakterlik şifre yazılır. Adres ve grup ekleyip kaydet.
3. Kısa bir şifreyle ve aynı şifreyi kullanan iki kayıt ekle → “Zayıf” ve “Tekrar kullanılmış” rozetleri görünür.
4. **Kopyala**’ya bas → Şifre panoya gider ve 30 saniye sonra panodan silinir.
5. PIN’i beş kez yanlış gir → Kasa 60 saniye yeni girişe kapanır.
6. Bir kasa kaydının adını genel aramaya yaz → Kasa kayıtları sonuçlarda görünmez.

## Arama, kısayollar, hızlı ekleme

1. Ctrl+F ile (ya da üst şeritteki arama kutusuyla) yapılacak, görev, not, kelime, hedef, rutin, ders ve geri sayım ara → Sonuçlar gruplar halinde çıkar, tıklayınca ilgili öğe açılır.
2. **Kısayollar**’da bir kısayolu **Değiştir** ile yenile → Yeni tuşlar çalışır. Ctrl+C gibi ayrılmış ya da kullanılan bir birleşim reddedilir. **Varsayılan** eskiye döndürür.
3. Pusula arkadayken Ctrl+Alt+Boşluk’a bas → Küçük pencere açılır. Yazıp Enter’a basınca madde Yapılacaklar’a (ya da seçersen bugünün görevlerine) eklenir. Pusula kilitliyken de ekler ama hiçbir veri göstermez.

## Çöp kutusu, tamamlananlar ve yedek

1. Bir görev ve bir not sil → Çöp Kutusu’nda görünür, **Geri al** ile döner. Silinme süresi Ayarlar’daki seçime (1, 7 veya 30 gün) uyar.
2. **Tamamlananlar**’da bitirdiğin işler durur; tek tek geri alınabilir ya da temizlenebilir.
3. **Şimdi yedekle** → Yedek klasöründe bugünün tarihli yedeği oluşur. **Yedek klasörünü değiştir** ile başka bir klasör seç → Sonraki yedek oraya yazılır.
4. Bir görevi değiştir, **Yedekten geri yükle** ile yedeği seç → Görev, notlar, görseller, ayarlar ve kasa yedekteki haline döner.
5. **Tek dosyaya aktar** ile bir dosya kaydet; boş bir profilde **Dosyadan içe aktar** ile aç → Bütün veriler gelir, kasa aynı PIN ile açılır.

## Yapay zekâ bağlantısı (MCP)

1. **Ayarlar → Yapay zekâ bağlantısı** varsayılan olarak kapalıdır. Aç → “Çalışıyor” rozeti ve üç araç için komutlar görünür.
2. Komutlardan birini ilgili araca gir ve “Pusula’da bugün ne var?” diye sor → Bugünün görevleri ve yapılacakları gelir. Bir görev eklemesini iste → Görev Takvim’de görünür. “Bugün su rutinime 2 bardak ekle” de → Rutin’de değer artar. “Bu ay aboneliklerime ne ödüyorum?” diye sor → Düzenli ödemeleri ve aylık toplamı söyler.
3. Araçtan bir şifre göstermesini iste → Kasaya erişemediğini söyler.
4. Pusula’yı kilitle ve yeniden sor → Araç Pusula’nın kilitli olduğunu bildirir.
5. **Anahtarı yenile** → Eski komutla kurulan bağlantı reddedilir. Bağlantıyı kapat → Araç artık bağlanamaz.
