type Card = { item: HTMLElement; video: HTMLVideoElement };

function load(video: HTMLVideoElement) {
  if (video.dataset.loaded) return;
  video.dataset.loaded = '1';
  for (const [attr, type] of [['mp4', 'video/mp4'], ['webm', 'video/webm']] as const) {
    const src = video.dataset[attr];
    if (!src) continue;
    const source = document.createElement('source');
    source.src = src;
    source.type = type;
    video.append(source);
  }
  video.load();
}

export function initPreviews() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cards: Card[] = [...document.querySelectorAll<HTMLElement>('.cards li')].flatMap((item) => {
    const video = item.querySelector('video');
    return video ? [{ item, video }] : [];
  });
  if (!cards.length) return;

  const stop = ({ item, video }: Card) => {
    video.pause();
    video.currentTime = 0;
    item.classList.remove('is-playing');
  };
  const play = ({ item, video }: Card) => {
    load(video);
    video.play().then(() => item.classList.add('is-playing')).catch(() => {});
  };

  const near = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const card = cards.find((c) => c.item === e.target);
      if (card) load(card.video);
      near.unobserve(e.target);
    });
  }, { rootMargin: '600px 0px' });
  cards.forEach((c) => near.observe(c.item));

  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    cards.forEach((card) => {
      card.item.addEventListener('pointerenter', () => play(card));
      card.item.addEventListener('pointerleave', () => stop(card));
    });
    return;
  }

  const ratios = new Map<HTMLElement, number>();
  let current: Card | null = null;
  const pick = () => {
    let best: Card | null = null;
    for (const card of cards) {
      const ratio = ratios.get(card.item) ?? 0;
      if (ratio >= 0.6 && (!best || ratio > (ratios.get(best.item) ?? 0))) best = card;
    }
    if (best === current) return;
    if (current) stop(current);
    current = best;
    if (current) play(current);
  };
  const visible = new IntersectionObserver((entries) => {
    entries.forEach((e) => ratios.set(e.target as HTMLElement, e.intersectionRatio));
    pick();
  }, { threshold: [0, 0.3, 0.6, 0.8, 1] });
  cards.forEach((c) => visible.observe(c.item));
  document.addEventListener('visibilitychange', () => { if (document.hidden && current) { stop(current); current = null; } else pick(); });
}
