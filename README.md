# Ritim

YouTube, Shorts ve doğrudan medya bağlantılarını MP3 veya MP4 dosyalarına dönüştüren Türkçe, yerel web uygulaması.

## Kurulum

Windows x64 ve Node.js 22.14 veya daha yeni bir sürüm gerekir.

1. Depoyu indirip arşivi aç.
2. Proje klasöründe Kurulum.cmd çalıştır. FFmpeg ve ipaddr.js npm üzerinden kurulur. yt-dlp resmi sürümden indirilir ve SHA-256 değeri doğrulanır.
3. Baslat.cmd dosyasını çalıştır ve http://127.0.0.1:3791 adresini aç. Kullanırken terminali açık tut.

## Kullanım

Bağlantıyı yapıştır, MP3 veya MP4 seç ve Dönüştür düğmesine bas. Hazırlık sırasında ilerleme tahminidir. Dosya tarayıcıya ulaştığında indirme düğmesi görünür.

- Kaynak dosya sınırı 100 MB. Canlı yayınlar ve oynatma listeleri desteklenmez.
- MP3 için 192 kb/sn ses üretilir. Uyumlu YouTube MP4 akışları yeniden kodlanmadan birleştirilir.
- En fazla iki farklı işlem aynı anda çalışır. YouTube sonuçları en fazla beş dakika ve toplam 128 MB sınırıyla bellekte saklanır.
- Yalnızca kullanım iznin olan içerikleri işle. Uygulama yerel kullanım içindir.

Arayüz index.html, sunucu server.js dosyasındadır. Ritim-Palet.svg Figma'ya aktarılabilir.
