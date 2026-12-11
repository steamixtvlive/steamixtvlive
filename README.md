# LUMİNA — Tanıtım Sitesi

LUMİNA masaüstü uygulamasının tek sayfalık tanıtım sitesi. Koyu tema, kumanda/oyun odaklı
arayüz ve uygulamanın gerçek ekran görüntüleri kullanılır.

## Yapı

```
index.html              # tek sayfa (hero, özellikler, canlı çeviri, ekranlar, planlar, indir, SSS)
assets/css/styles.css   # tasarım sistemi + responsive
assets/js/main.js       # splash, menü, scroll spy, reveal, SSS
assets/img/app/         # uygulamadan alınan ekran görüntüleri
assets/img/logo.svg     # LUMİNA logosu
assets/img/favicon.svg  # favicon
server.js               # statik sunucu + Windows setup indirme akışı
render.yaml             # Render web servisi
robots.txt / sitemap.xml
```

## Deploy (Render)

`steamixtvlive/steamixtvlive` deposu Render'daki `luminatranslator` servisine bağlıdır.
`main` dalına push yapıldığında site otomatik yeniden deploy edilir.

- Site: `https://luminatranslator.onrender.com`
- Start: `node server.js`
- Build: `npm install`

## İndirme

`/indir/windows` adresi, Windows setup dosyasını sunucu tarafında `LUM-NA` deposunun
son sürümünden çeker. Tarayıcı adres çubuğunda GitHub adresi görünmez; dosya
`Lumina-Setup-1.0.0.exe` adıyla indirilir.

## Marka

© **RENDIR MEDİA 2027** — TÜM HAKLARI SAKLIDIR
