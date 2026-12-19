export function initWordScroll() {
  document.querySelectorAll<HTMLElement>('[data-wordscroll]').forEach((el) => {
    const words = (el.textContent ?? '').trim().match(/«[^»]*»|(?:\u00A0|\S)+/g) ?? [];
    el.textContent = '';
    const spans = words.map((word, i) => {
      const span = document.createElement('span');
      span.className = 'ws-word';
      span.textContent = word;
      el.append(span, i < words.length - 1 ? ' ' : '');
      return span;
    });

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      spans.forEach((s) => s.style.setProperty('--p', '1'));
      return;
    }

    let ticking = false;
    const update = () => {
      ticking = false;
      const rect = el.getBoundingClientRect();
      const start = innerHeight * 0.9;
      const end = innerHeight * 0.25;
      const progress = Math.min(1, Math.max(0, (start - rect.top) / (start - end + rect.height)));
      spans.forEach((s, i) => {
        const p = Math.min(1, Math.max(0, progress * (spans.length + 2) - i));
        s.style.setProperty('--p', p.toFixed(3));
      });
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    update();
  });
}
