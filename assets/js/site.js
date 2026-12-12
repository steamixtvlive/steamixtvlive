// LUMİNA — site etkileşimleri
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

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

  // Uygulama görüntüsü: eğik başlar, görününce düzleşir
  const win = document.getElementById('heroWindow');
  if (win) {
    if (reduce) win.classList.add('flat');
    else setTimeout(() => win.classList.add('flat'), 450);
  }

  // Canlı çeviri gösterisi: İngilizce satır gelir, Türkçesi yazılır
  const lines = [
    ['MIRA', "The bridge collapsed last winter. We'll have to wade through the river.", 'Köprü geçen kış çöktü. Nehri yürüyerek geçmemiz gerekecek.'],
    ['ARTHUR', 'We need to reach the wagon before nightfall.', 'Gece olmadan arabaya ulaşmalıyız.'],
    ['Görev', 'Find the old lighthouse keeper.', 'Yaşlı deniz feneri bekçisini bul.'],
    ['KAI', "Stay close to me and keep your weapon ready.", 'Bana yakın dur ve silahını hazır tut.'],
  ];
  const en = document.getElementById('demoEn');
  const tr = document.getElementById('demoTr');
  if (en && tr) {
    let i = 0;
    const show = async () => {
      const [who, e, t] = lines[i++ % lines.length];
      en.textContent = `${who}: ${e}`;
      tr.innerHTML = '';
      const w = document.createElement('span'); w.className = 'who'; w.textContent = `${who}: `;
      const body = document.createElement('span');
      const caret = document.createElement('span'); caret.className = 'caret';
      tr.append(w, body, caret);
      if (reduce) { body.textContent = t; }
      else {
        await new Promise(r => setTimeout(r, 380));
        for (const ch of t) { body.textContent += ch; await new Promise(r => setTimeout(r, 18)); }
      }
      setTimeout(show, 3200);
    };
    show();
  }

  // Uygulama ekranları slaytı
  const stage = document.getElementById('gallery');
  const imgs = stage ? Array.from(stage.querySelectorAll('img')) : [];
  const cap = document.getElementById('galleryCap');
  const shotTitle = document.getElementById('showcaseTitle');
  const counter = document.getElementById('showcaseCount');
  const dotsWrap = document.getElementById('showcaseDots');
  const pad = n => String(n).padStart(2, '0');
  let current = 0, timer;
  const dots = [];
  const apply = i => {
    current = (i + imgs.length) % imgs.length;
    imgs.forEach((im, j) => im.classList.toggle('on', j === current));
    if (cap) cap.textContent = imgs[current].dataset.cap || '';
    if (shotTitle) shotTitle.textContent = imgs[current].alt || '';
    if (counter) counter.textContent = `${pad(current + 1)} / ${pad(imgs.length)}`;
    dots.forEach((d, j) => { d.classList.toggle('on', j === current); d.setAttribute('aria-selected', String(j === current)); });
  };
  const auto = () => {
    clearInterval(timer);
    if (!reduce && !document.hidden && imgs.length > 1) timer = setInterval(() => apply(current + 1), 3500);
  };
  const select = i => { apply(i); auto(); };
  if (stage && imgs.length) {
    imgs.forEach((im, i) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'showcase-dot';
      dot.setAttribute('role', 'tab');
      dot.setAttribute('aria-label', im.alt);
      dot.addEventListener('click', () => select(i));
      dotsWrap?.append(dot);
      dots.push(dot);
    });
    document.getElementById('showcasePrev')?.addEventListener('click', () => select(current - 1));
    document.getElementById('showcaseNext')?.addEventListener('click', () => select(current + 1));
    stage.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); select(current - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); select(current + 1); }
    });
    stage.addEventListener('mouseenter', () => clearInterval(timer));
    stage.addEventListener('mouseleave', auto);
    stage.addEventListener('focusin', () => clearInterval(timer));
    stage.addEventListener('focusout', auto);
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearInterval(timer); else auto(); });
    apply(0);
    auto();
  }

  // Galeri: tıklayınca tam boyut
  const openBox = src => {
    const box = document.createElement('div');
    box.className = 'lightbox';
    box.innerHTML = `<img src="${src}" alt=""><span class="x">Kapat ✕</span><span class="pan">Parmağınla kaydırarak gez</span>`;
    const close = () => { box.classList.remove('on'); setTimeout(() => box.remove(), 300); removeEventListener('keydown', esc); };
    const esc = e => { if (e.key === 'Escape') close(); };
    box.addEventListener('click', close);
    addEventListener('keydown', esc);
    document.body.appendChild(box);
    // Dar ekranda görsel okunur boyutta açılır; parmakla kaydırılarak gezilir (ortadan başlar)
    const im = box.querySelector('img');
    const center = () => { box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2; };
    if (im.complete) center(); else im.addEventListener('load', center);
    requestAnimationFrame(() => box.classList.add('on'));
  };
  document.querySelectorAll('#heroWindow img, .theme-row img').forEach(img => {
    img.style.cursor = 'zoom-in';
    img.addEventListener('click', () => openBox(img.currentSrc || img.src));
  });

  // İngilizce / Türkçe karşılaştırma
  const cmp = document.getElementById('compare');
  if (cmp) {
    const range = cmp.querySelector('input'), after = cmp.querySelector('.after'), handle = cmp.querySelector('.handle');
    const set = v => { after.style.clipPath = `inset(0 0 0 ${v}%)`; handle.style.left = v + '%'; };
    range.addEventListener('input', () => set(range.value));
    // İlk görünüşte kendiliğinden bir kez gidip gelir
    if (!reduce) {
      const o = new IntersectionObserver(es => {
        if (!es[0].isIntersecting) return;
        o.disconnect();
        const t0 = performance.now();
        const step = t => {
          const k = Math.min(1, (t - t0) / 2200);
          const v = 50 + Math.sin(k * Math.PI * 2) * 35;
          set(v); range.value = v;
          if (k < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }, { threshold: .5 });
      o.observe(cmp);
    }
  }
})();
