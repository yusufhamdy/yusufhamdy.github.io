export function initCursor() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const halo = document.querySelector<HTMLElement>('.cursor-halo');
  const dot = document.querySelector<HTMLElement>('.cursor-dot');
  const label = dot?.querySelector<HTMLElement>('.cursor-label');
  if (!halo || !dot || !label) return;

  document.documentElement.classList.add('has-cursor');
  const dotLabel = dot.dataset.label ?? 'View';

  let x = innerWidth / 2, y = innerHeight / 2;
  let haloX = x, haloY = y;
  let raf = 0;

  const render = () => {
    haloX += (x - haloX) * (reduced ? 1 : 0.12);
    haloY += (y - haloY) * (reduced ? 1 : 0.12);
    halo.style.transform = `translate3d(${haloX}px, ${haloY}px, 0) translate(-50%, -50%)`;
    raf = Math.abs(x - haloX) + Math.abs(y - haloY) > 0.5 ? requestAnimationFrame(render) : 0;
  };

  addEventListener('pointermove', (e) => {
    x = e.clientX;
    y = e.clientY;
    dot.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    dot.classList.add('is-visible');
    halo.classList.add('is-visible');
    if (!raf) raf = requestAnimationFrame(render);

    const target = (e.target as Element).closest('a, button, [data-cursor]');
    dot.classList.toggle('is-active', Boolean(target));
    label.textContent = target ? ((target as HTMLElement).dataset.cursorLabel ?? dotLabel) : '';
  }, { passive: true });

  document.addEventListener('pointerleave', () => {
    dot.classList.remove('is-visible');
    halo.classList.remove('is-visible');
  });
}
