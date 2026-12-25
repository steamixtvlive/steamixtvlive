# LUMİNA · Tanıtım ve indirme sitesi

Node.js 22 veya üzeriyle npm ci, npm test, npm run build ve npm start komutlarını çalıştırın. Yerel sunucu 3000 numaralı portta açılır.

Render servisi main dalındaki değişiklikleri alır. Sunucuda SHOPIER_API_TOKEN ortam değişkenini tanımlayın ve ürünü SHOPIER_PRODUCT_IDS=51676164 olarak ayarlayın. Ek ürünler virgülle ayrılabilir. Anahtarları repoya veya ön yüz derlemesine eklemeyin. Daha önce yayımlanmış anahtarları Shopier üzerinden iptal edin.

- /indir/windows ve /download/windows her istekte GitHub’daki güncel kararlı LUMINA sürümünün luminasetup.exe dosyasına yönlendirir.
- /api/health yapılandırma durumunu gösterir. shopierOrders alanı yalnızca anahtarın tanımlı olduğunu belirtir. Geçerli sipariş kontrolü ayrıca yapılmalıdır.
- /pat.php ve /api/activate POST ile sipariş doğrular. Unutulan anahtarlar doğrulama hatası döndürür.
- /assets/guide klasöründe 90 saniyelik MP4, Türkçe altyazı, poster ve arayüz önizlemeleri bulunur.
- Bakım ekranı için MAINTENANCE=true kullanın. Normal yayında kapalı tutun.
