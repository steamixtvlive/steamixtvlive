// LUMİNA — site etkileşimleri
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile = matchMedia('(max-width: 760px)').matches;

  // Menü: kaydırınca alt çizgi
  const nav = document.getElementById('nav');
  let revealTick = false;
  const onScroll = () => {
    nav.classList.toggle('scrolled', scrollY > 10);
    // Hızlı kaydırmada (telefonda savurma) atlanan öğeler gizli kalmasın
    if (revealTick) return;
    revealTick = true;
    requestAnimationFrame(() => {
      revealTick = false;
      document.querySelectorAll('.reveal:not(.in)').forEach(el => { if (el.getBoundingClientRect().top < innerHeight) el.classList.add('in'); });
    });
  };

  // Telefonda menü
  const toggle = nav.querySelector('.nav-toggle');
  const setMenu = open => { nav.classList.toggle('open', open); toggle?.setAttribute('aria-expanded', open); toggle?.setAttribute('aria-label', open ? 'Menüyü kapat' : 'Menüyü aç'); };
  toggle?.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  nav.querySelectorAll('.nav-links a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  // Telefondan gelen: bağlantıyı bilgisayara gönder (paylaş ya da kopyala)
  document.querySelectorAll('[data-share]').forEach(b => b.addEventListener('click', async () => {
    const url = 'https://luminatranslator.onrender.com';
    try {
      if (navigator.share) { await navigator.share({ title: 'LUMİNA', text: 'Oyunun dili artık Türkçe. LUMİNA Windows kurulumunu indir:', url }); return; }
      await navigator.clipboard.writeText(url);
      b.textContent = 'Bağlantı kopyalandı ✓';
    } catch { /* paylaşım iptal edildi */ }
  }));
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Kaydırınca beliren öğeler (aynı satırdakiler sırayla)
  const io = new IntersectionObserver(entries => {
    let delay = 0;
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.style.transitionDelay = `${delay}ms`;
      delay += 70;
      e.target.classList.add('in');
      io.unobserve(e.target);
    }
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  // İlk ekrandakiler beklemeden belirir; gerisi kaydırınca.
  let d0 = 0;
  document.querySelectorAll('.reveal').forEach(el => {
    if (el.getBoundingClientRect().top < innerHeight) {
      el.style.transitionDelay = `${d0}ms`; d0 += 80;
      requestAnimationFrame(() => el.classList.add('in'));
    } else io.observe(el);
  });
  // Güvence: gözlemci hiç çalışmazsa (eski tarayıcı vb.) içerik gizli kalmasın.
  setTimeout(() => document.querySelectorAll('.reveal:not(.in)').forEach(el => {
    if (el.getBoundingClientRect().top < innerHeight) el.classList.add('in');
  }), 1500);

  // Lisans sayacı: açılışta 2.880'e sayar
  const sold = document.getElementById('soldCount');
  if (sold) {
    const target = parseInt(sold.dataset.count || '2880', 10);
    const fmt = n => n.toLocaleString('tr-TR');
    if (reduce) {
      sold.textContent = fmt(target);
    } else {
      sold.textContent = '0';
      setTimeout(() => {
        const t0 = performance.now();
        const step = t => {
          const k = Math.min(1, (t - t0) / 1600);
          const eased = 1 - Math.pow(1 - k, 3);
          sold.textContent = fmt(Math.round(target * eased));
          if (k < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }, 300);
    }
  }

  // İngilizce / Türkçe karşılaştırma
  const cmp = document.getElementById('compare');
  if (cmp) {
    const range = cmp.querySelector('input'), after = cmp.querySelector('.after'), handle = cmp.querySelector('.handle');
    const set = v => { after.style.clipPath = `inset(0 0 0 ${v}%)`; handle.style.left = v + '%'; };
    let pauseUntil = 0;
    range.addEventListener('input', () => {
      set(range.value);
      pauseUntil = performance.now() + 4500;
    });
    // Şerit kendiliğinden durmadan İngilizce ile Türkçe arasında gider gelir
    if (!reduce) {
      let visible = false;
      const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; }, { threshold: .35 });
      io.observe(cmp);
      const period = 10000, t0 = performance.now();
      const ease = k => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      let lastPaint = 0;
      const frame = t => {
        // Telefonda ağır clip-path boyamasını ~22 fps'e düşür; masaüstü aynı kalır.
        if (visible && t > pauseUntil && (!mobile || t - lastPaint > 45)) {
          lastPaint = t;
          const k = ((t - t0) % period) / period;
          let v;
          if (k < .12) v = 85;
          else if (k < .42) v = 85 - 70 * ease((k - .12) / .3);
          else if (k < .55) v = 15;
          else if (k < .85) v = 15 + 70 * ease((k - .55) / .3);
          else v = 85;
          set(v); range.value = v;
        }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }
  }
})();
