# ZNK ile Dünyayı Geziyorum

Ücretsiz, çevrimdışı çalışan mobil gezi uygulaması (PWA).
Created by Ufuk Metehan Kurucu 2026

## İçerik
- Dönen 3B dünya küresi (çevir, iki parmakla yakınlaştır, ülkeye dokun)
- Ülke arama ve "Tüm Ülkeler" listesi
- 176 ülke: başkent, nüfus, dil, para birimi, demografik yapı, kısa tarih
- 467 şehir ve 1.817 gidilecek yer
- Güvenlik nedeniyle 24 ülke kapsam dışı (ABD Dışişleri Seviye 4 veya İngiltere FCDO "tüm seyahat" uyarısı, Aralık 2026)

## Yayınlama (GitHub Pages)
1. Bu klasördeki tüm dosyaları bir GitHub deposunun köküne yükle.
2. Settings → Pages → "Deploy from a branch" → `main` / `root` seç.
3. Verilen adresi telefonda aç, "Ana Ekrana Ekle" ile kur.

## Çevrimdışı çalışma
- İlk açılışta uygulama dosyaları ve tüm ülke içerikleri telefona kaydedilir.
- Kürenin sınır haritası (`world-atlas`, ~100 KB) ilk açılışta jsDelivr'den bir kez indirilir ve saklanır.
- Sonraki açılışlar internetsiz çalışır.

## İçerik güncelleme
- Ülke içerikleri `data/<bölge>.js` dosyalarındadır.
- Ülke dizini ve kapsam dışı liste `data/ulkeler.js` dosyasındadır (son sütun `0` = kapsam dışı).
- Bir dosyayı değiştirdikten sonra `sw.js` içindeki `VERSION` değerini artır (örn. `znk-v2`) ki telefonlar yeni sürümü alsın.
