/**
 * Animation id -> lazy module. Each module's default export mounts itself into
 * the placeholder element. Add a line here when adding `src/anim/<id>.ts`.
 */
type Mount = (el: HTMLElement) => void;

const loaders: Record<string, () => Promise<{ default: Mount }>> = {
  'ch-flow': () => import('./ch-flow'),
  'ch-curl': () => import('./ch-curl'),
  'od-reply': () => import('./od-reply'),
  'od-incident': () => import('./od-incident')
};

export async function mountAnim(el: HTMLElement): Promise<void> {
  const id = el.dataset.anim || '';
  const load = loaders[id];
  if (!load) {
    el.textContent = `[unknown animation: ${id}]`;
    return;
  }
  const mod = await load();
  mod.default(el);
}
