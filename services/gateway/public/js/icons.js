/** Re-run Lucide icon rendering after DOM updates. */
export function refreshIcons(root = document) {
  if (typeof globalThis.lucide !== 'undefined') {
    globalThis.lucide.createIcons({
      attrs: { 'stroke-width': 1.75, width: 22, height: 22 },
    });
  }
}
