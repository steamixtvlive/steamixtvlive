// LUMİNA — site içerik koruması
// Sağ tık, metin seçimi, kopyala/yapıştır ve geliştirici araçları kısayollarını kapatır.
// Not: Tarayıcı menüsünden geliştirici araçlarını açmak isteyen biri bunu yine yapabilir;
// bu katman günlük kullanımda içerik incelemesini ve kopyalamayı engeller.
(() => {
  const block = event => {
    event.preventDefault();
    event.stopPropagation();
    return false;
  };

  const isEditable = target =>
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('input, textarea, [contenteditable="true"]'));

  document.addEventListener('contextmenu', block, true);
  document.addEventListener('dragstart', event => { if (!isEditable(event.target)) block(event); }, true);
  document.addEventListener('copy', event => { if (!isEditable(event.target)) block(event); }, true);
  document.addEventListener('cut', event => { if (!isEditable(event.target)) block(event); }, true);
  document.addEventListener('paste', event => { if (!isEditable(event.target)) block(event); }, true);

  document.addEventListener('selectstart', event => {
    if (isEditable(event.target)) return;
    block(event);
  }, true);

  addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    const mod = event.ctrlKey || event.metaKey;
    const devtools =
      event.key === 'F12' ||
      (mod && event.shiftKey && ['i', 'j', 'c', 'k'].includes(key)) ||
      (mod && !event.shiftKey && key === 'u');

    if (devtools) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (isEditable(event.target)) return;

    const clipboard =
      (mod && ['c', 'x', 'v', 'a'].includes(key)) ||
      (mod && key === 'insert') ||
      (event.shiftKey && key === 'insert');

    if (clipboard) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);

  const style = document.createElement('style');
  style.textContent = [
    'html, body { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }',
    'input, textarea, [contenteditable="true"] { -webkit-user-select: text; user-select: text; }',
    'img, svg { -webkit-user-drag: none; }'
  ].join('\n');
  document.head.appendChild(style);
})();
