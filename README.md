# 🚀 OSSIQN - Gelişmiş E-Ticaret Fiyat ve Rakip Analiz Botu

**OSSIQN E-Ticaret Botu**, Trendyol, Hepsiburada, Amazon gibi önde gelen pazaryerlerindeki ürünlerinizi ve rakiplerinizi anlık olarak izleyen, **"Fırsat Skorlama"** algoritmasıyla çalışan gelişmiş bir otomasyon aracıdır.

Sıradan "fiyat düştü" bildirimlerinin ötesine geçerek; rakip stok durumlarını, Buybox kayıplarını ve kâr marjı risklerini analiz eder ve size Telegram üzerinden doğrudan aksiyon alabileceğiniz stratejik uyarılar sunar.

![OSSIQN Bot Demo](https://via.placeholder.com/800x400?text=OSSIQN+E-Ticaret+Bot+Gorseli_Buraya_Eklenebilir) ## ✨ Öne Çıkan Özellikler

* **🎯 Dinamik Fırsat Skorlaması:** Olayların ciddiyetine göre (Kritik, Yüksek, Orta, Düşük) akıllı alarm seviyeleri.
* **📦 Kapsamlı Takip:** Fiyat değişiklikleri, stok durumları, Buybox kazanım/kayıp durumları ve en düşük satıcı fiyatı takibi.
* **🛡️ Anti-Ban ve Proxy Mimarisi:** Otomatik User-Agent rotasyonu, rastgele gecikmeler (delay) ve proxy desteği ile pazaryerlerinin güvenlik sistemlerine takılmaz.
* **📱 Anlık Telegram Bildirimleri:** Tüm uyarılar, analiz detayları ve hızlı "Pazaryerine Git" butonlarıyla birlikte doğrudan Telegram'ınıza iletilir.
* **🧹 Temiz ve Bağımsız Kod (Zero Dependency):** Gereksiz kütüphanelerden arındırılmış, maksimum performans, hız ve güvenlik odaklı saf mimari.
* **🔄 Kendi Kendini İyileştirme:** Hatalı proxy'leri veya zaman aşımına uğrayan bağlantıları tespit edip yeniden dener (Retry & Fallback mekanizması).

## 🛠️ Desteklenen Platformlar

* Trendyol
* Hepsiburada
* Amazon (TR/DE vb.)
* *(Modüler yapı sayesinde yeni pazaryerleri kolayca eklenebilir)*

## 🚀 Kurulum ve Kullanım

Sistem, çalışma ortamınıza göre üç farklı dilde (Python, Node.js, PHP) hazırlanmıştır. Size en uygun olanı seçerek hemen kullanmaya başlayabilirsiniz.

### 1. Python Versiyonu (Tavsiye Edilen)
Gelişmiş asenkron yapısı ve sonsuz döngü yönetimi ile sunucularda stabil çalışma için idealdir.

```bash
# Gerekli kütüphaneyi kurun (Eğer sistemde yoksa)
pip install requests

# Config ayarlarını (Telegram Token, Ürün Linkleri) bot.py içinden güncelleyin.
# Botu başlatın:
python bot.py
2. Node.js Versiyonu
VDS veya sunucularda pm2 gibi process yöneticileri ile 7/24 kesintisiz çalıştırmak için uygundur.

Bash
# Gerekli paketleri yükleyin
npm install axios

# Config ayarlarını (Telegram Token, Ürün Linkleri) bot.js içinden güncelleyin.
# Botu başlatın:
node bot.js
3. PHP Versiyonu (Web Sunucuları İçin)
Standart cPanel/Plesk paylaşımlı hostinglerde veya Cron Job ile çalıştırmak için optimize edilmiştir.

Bash
# Dosyayı sunucunuza yükleyin.
# Config ayarlarını (Telegram Token, Ürün Linkleri) bot.php içinden güncelleyin.

# SSH üzerinden çalıştırmak için:
php bot.php

# Veya cPanel Cron Job üzerinden 5 dakikada bir çalışacak şekilde ayarlayın:
*/5 * * * * /usr/local/bin/php /home/kullanici/public_html/bot.php
⚙️ Yapılandırma (Config) Ayarları
Sistemi başlatmadan önce bot dosyası içindeki config bloğunu kendi bilgilerinize göre düzenlemelisiniz:

JavaScript
// Örnek Yapılandırma Bloğu
const config = {
    telegram: {
        token: 'BURAYA_TELEGRAM_BOT_TOKEN_GIRILECEK', // @BotFather'dan alınan token
        chat_id: 'BURAYA_CHAT_ID_GIRILECEK' // Kendi Telegram ID'niz
    },
    alert_threshold: 40, // Hangi skor ve üzerinde bildirim alınacağı (Varsayılan: 40)
    check_interval: 5, // Kaç dakikada bir kontrol edileceği
    products: [
        {
            id: 'TY-001',
            platform: 'trendyol',
            name: 'Apple AirPods Pro 2',
            url: '[https://www.trendyol.com/urun-linki](https://www.trendyol.com/urun-linki)',
            my_price: 1500, // Sizin satış fiyatınız
            cost_price: 1100, // Maliyetiniz (Margin hesaplaması için - Opsiyonel)
            target_margin: 20 // Hedef kâr marjınız (%)
        }
        // Diğer ürünler...
    ]
};
⚠️ Önemli Uyarı: İmza Koruması (OSSIQN Seal)
Bu projenin kaynak kod dosyalarının en üst satırında bulunan // CODE BY OSSIQN - DO NOT REMOVE veya # CODE BY OSSIQN - DO NOT REMOVE imza satırı silindiği veya değiştirildiği takdirde sistem kendini güvenlik amacıyla kilitleyecek ve çalışmayacaktır. ## 📞 İletişim ve Özel Geliştirmeler

Bu projenin altyapısını kullanarak kendi işinize özel, daha gelişmiş modüller ekletmek isterseniz veya tamamen farklı bir otomasyon/bot fikriniz varsa benimle iletişime geçebilirsiniz.

💼 Kişiye özel, bütçeyi yormayacak ve abartı olmayan bot/script/otomasyon istekleriniz için bana DM üzerinden ulaşabilirsiniz.

Demo & Portfolyo: ossiqn.com.tr

İletişim: R10, Itemsatis veya sitemdeki iletişim kanalları üzerinden ulaşabilirsiniz.

Clean Code. Max Performance. Built by OSSIQN.
