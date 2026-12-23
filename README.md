# Pusula

Pusula, Windows için Türkçe ve tamamen çevrimdışı bir kişisel çalışma alanıdır. Günün görevlerini, takvimi, notları, hedefleri, günlük rutinleri, kelime çalışmasını, para işlerini ve şifre kasasını tek pencerede toplar. Veriler yalnızca senin bilgisayarında durur; hesap açmak gerekmez.

![Pusula’nın Bugün ekranı](docs/bugun.png)

## Neler var

- **Bugün:** günün görevleri, rutinlerin, yaklaşan ödemeler, önümüzdeki günler, geri sayım, günün kelimesi ve her gün değişen bir söz.
- **Rutin:** her gün yapmak istediklerin ve takip ettiklerin. Üç tür rutin vardır: işaretlenen (kitap oku), sayılan (8 bardak su, 8 saat uyku, 8.000 adım) ve sınırı olan (2.000 kalori, 1 saat sosyal medya). Seri, tutma oranı, aylık ısı haritası, haftalık şerit ve 14 günlük grafik; 70’ten fazla hazır şablon ve tek tıkla eklenen paketler; kendi rutinini simge, renk, gün ve bölüm seçerek kurarsın.
- **Yapılacaklar ve Takvim:** gruplar, öncelik, son tarih, alt maddeler; ay, hafta ve gün görünümü; tekrarlayan görevler; hatırlatıcı ve alarm. Yapılacağı takvimde bir güne sürükleyip göreve çevirebilirsin.
- **Hedefler ve Geri Sayım:** alt adımlı ve sayısal hedefler, ilerleme çubuğu.
- **Pomodoro:** hazır sürelerle ya da kendi yazdığın çalışma ve mola süresiyle oturumlar; seçtiğin süre hatırlanır.
- **Notlar:** solda sayfa ağacı, sağda geniş bir yazı sayfası. İç içe sayfalar, klasörler, sayfa simgesi ve etiketler; `/` menüsü, Markdown kısayolları, sürüklenebilen bloklar (başlık, liste, yapılacak, alıntı, bilgi kutusu, açılır blok, kod, tablo, görsel), seçince çıkan biçim çubuğu ve şablonlar; otomatik kayıt, sayfa geçmişi, PDF ve Markdown olarak dışa aktarma.
- **Kelimeler ve Test:** 3000 İngilizce kelime, günlük hedef, aralıklı tekrar, yazmalı ve çoktan seçmeli test.
- **Finans:** üç sekme. **Hesap defteri:** en fazla beş cüzdan; her cüzdanın kendi aylık özeti, kategori dökümü ve birikim hedefleri olur; birikime ayırdığın para o ayın kalanından düşer. İstersen bütün cüzdanların para eklediği ortak bir hedef de açarsın. **Son hareketler** listesi banka dökümü gibidir: her gelir, gider ve birikim hareketi tarihi ve saatiyle ayrı satırda durur; listede son 15 işlem tutulur (sayı Ayarlar’dan artırılır). **Abonelik ve faturalar:** tekrar eden ödemeler ve düzenli gelirler, vade sırası, aylık karşılık, “Ödendi” ile cüzdana kayıt; yaklaşan ödeme Bugün’de ve menüde görünür. **Varlıklar:** altın, döviz, hisse, banka, borç gibi kalemlerle net değer, dağılım ve zaman içindeki seyir. Fiyatları sen girersin; Pusula internete bağlanmaz.
- **İstatistik:** haftalık özet (rutin tutma oranı dahil) ve son 14 günün grafikleri.
- **Şifreler:** PIN veya parolayla şifrelenen kasa, güçlü şifre üretici, zayıf ve tekrar kullanılan şifre uyarısı.
- **Hızlı ekleme:** Ctrl+Alt+Boşluk ile Pusula arkadayken bile yapılacak ya da görev ekle.
- **Yapay zekâ bağlantısı (MCP):** istersen Claude, Codex veya Gemini görevlerini ve notlarını okuyup yenisini ekleyebilir. Varsayılan olarak kapalıdır.

## Ekran görüntüleri

| Rutin | Genel bakış |
| --- | --- |
| ![Rutin: bugünün listesi](docs/rutin.png) | ![Rutin: aylık ısı haritası ve seriler](docs/rutin-genel-bakis.png) |

| Finans | Gündüz teması |
| --- | --- |
| ![Finans: hesap defteri](docs/finans.png) | ![Bugün ekranı, aydınlık tema](docs/bugun-acik.png) |

Görüntülerdeki ad ve kayıtlar örnektir.

## Kurulum

Bu sayfanın **Releases** bölümünden en son sürümün `Pusula Setup.exe` dosyasını indir ve çalıştır (Windows 10 veya 11, 64 bit). Kurulum yalnızca senin Windows kullanıcın içindir ve imzasızdır; Windows “bilinmeyen yayıncı” uyarısı gösterebilir. İlk açılışta Pusula adını sorar ve bir PIN belirlemeni ister.

## Kaynak koddan çalıştırma

[Node.js LTS](https://nodejs.org) kurulu olmalı. Proje klasöründe:

```powershell
npm ci
```

```powershell
npm start
```

İlk kurulum Electron’u indirdiği için internet gerektirir. Sonrasında Pusula internetsiz çalışır. Ana pencereyi kapatınca Pusula tepside çalışmaya devam eder; tamamen kapatmak için tepsi menüsünden **Çıkış** seç.

## Windows kurulum dosyasını üretme

```powershell
npm run build:win
```

Komut `dist/Pusula Setup.exe` dosyasını üretir (Windows x64).

## Veriler, kilit ve yedekler

- Görevler, notlar, ayarlar ve ilerleme Electron’un kullanıcı veri klasöründe (`%APPDATA%\pusula`) durur. Not görselleri aynı klasörün `images` alt klasöründedir.
- Şifre kasası `vault.json` dosyasında AES-256-GCM ile şifreli saklanır. PIN ya da parolanı unutursan kasadaki şifreler kurtarılamaz.
- Pusula açılışta PIN sorar. Dokunulmayınca Pusula 15, kasa 5 dakikada kilitlenir; süreler Ayarlar’dan değişir.
- Pusula günde bir yedek alır ve en yeni 14 yedeği saklar. Varsayılan klasör Belgeler içindeki **Pusula Yedekler**’dir; Ayarlar’dan başka bir klasör seçebilirsin.
- **Tek dosyaya aktar** tüm verileri tek bir dosyaya yazar, **Dosyadan içe aktar** geri yükler. Kasa bu dosyada da şifrelidir.
- Bu depoda hiçbir kişisel veri yoktur; her kurulum boş başlar.

## Alarm ve hatırlatıcılar

Hatırlatıcılar ve alarmlar yalnızca Pusula açıkken ya da tepside çalışırken çalar. Pusula kilitliyken alarm çalar ve PIN ister. Pusula kapalıyken saati geçen alarmlar bir sonraki açılışta “kaçırıldı” olarak gösterilir.

## Yapay zekâ bağlantısı (MCP)

**Ayarlar → Yapay zekâ bağlantısı** bölümünden açılır. Açıldığında Pusula yalnızca bu bilgisayardan (`127.0.0.1`) ve kendi ürettiği anahtarla erişilebilen bir bağlantı sunar; aynı kartta Claude Code, Gemini CLI ve Codex için hazır komutlar bulunur.

- Bağlı araç görevleri, yapılacakları, notları, hedefleri, rutinleri ve finans özetini (cüzdanlar, düzenli ödemeler, net değer) okuyabilir; görev, yapılacak, not ve gelir-gider kaydı ekleyebilir; görev ve yapılacağı tamamlayabilir, bir rutini işaretleyebilir.
- Şifre kasasına erişemez ve hiçbir şeyi silemez.
- Yalnızca Pusula açık ve kilidi açıkken çalışır.
- Bağlı aracın okuduğu içerik, o aracın hizmetine gider. Bunu istemiyorsan bağlantıyı kapalı bırak.

## Kelime ekleme

**Kelimeler → Kelime dosyası içe aktar** ile bir veya daha fazla JSON dosyası seç. Pusula yeni kelimeleri ekler, tekrarları ve hatalı kayıtları ayrı sayar; ilerlemen korunur.

Kaynak sürümde `data` klasörüne `words-ek.json` gibi adı `words` ile başlayan yeni bir dosya da ekleyebilirsin. Her dosya UTF-8 kodlamasında bir JSON dizisidir; Türkçe anlamlar virgülle ayrılır.

```json
[
  {
    "id": 21,
    "en": "return",
    "tr": "dönmek, iade etmek",
    "level": "A2",
    "example_en": "I will return tomorrow.",
    "example_tr": "Yarın döneceğim."
  }
]
```

## Test

```powershell
npm test
```

```powershell
npm start -- --smoke-test
```

Duman testi ana pencerenin yüklendiğini doğrular ve ayrı bir test profili kullanır. Uygulamayı kendi verilerine dokunmadan denemek için `PUSULA_PROFILE_DIR` ortam değişkenine boş bir klasör ver. Elle deneme adımları `TEST_REHBERI.md` dosyasındadır.
