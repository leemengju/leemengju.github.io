import { visit } from 'unist-util-visit';

/**
 * Remark plugin: turns an ```anim fence into an empty animation placeholder.
 *
 *     ```anim
 *     ch-flow
 *     ```
 *
 * (or ```anim ch-flow on one line, followed by a closing fence)
 *
 * becomes `<div class="anim-block" data-anim="ch-flow"></div>`. The fence body
 * is just the animation id; the animation itself lives in `src/anim/<id>.ts`
 * and is registered in `src/anim/registry.ts`. AnimBlocks.astro (included once
 * in BaseLayout) finds the placeholders and dynamically imports only the
 * animations a page actually uses, so pages without one load no extra JS.
 *
 * This runs as a REMARK plugin (before Shiki) on purpose: by the time rehype
 * plugins run, Shiki has already turned the fence into highlighted spans and an
 * unknown language like "anim" may have been rewritten to plaintext.
 */
export default function remarkAnimBlocks() {
  return (tree) => {
    visit(tree, 'code', (node, index, parent) => {
      if (node.lang !== 'anim' || !parent || index === null || index === undefined) return;
      // The id may sit in the body (```anim + newline + id) or on the fence
      // line itself (```anim id); both forms are accepted.
      const id = String(node.value || node.meta || '').trim();
      if (!/^[a-z0-9-]+$/.test(id)) {
        throw new Error(`anim block: invalid animation id "${id}"`);
      }
      parent.children[index] = {
        type: 'html',
        value: `<div class="anim-block" data-anim="${id}"></div>`
      };
    });
  };
}
