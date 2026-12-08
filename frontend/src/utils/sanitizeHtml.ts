const ALLOWED_TAGS = new Set([
  'b',
  'strong',
  'i',
  'em',
  'u',
  'br',
  'p',
  'div',
  'ul',
  'ol',
  'li',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'img',
]);

const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed']);

function isSafeImageSrc(src: string): boolean {
  const trimmed = src.trim();
  return /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/');
}

function cleanNode(node: Node, doc: Document): Node | null {
  if (node.nodeType === Node.TEXT_NODE) {
    return doc.createTextNode(node.textContent ?? '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  if (DROP_WITH_CONTENT.has(tag)) {
    return null;
  }

  if (!ALLOWED_TAGS.has(tag)) {
    const frag = doc.createDocumentFragment();
    for (const child of Array.from(el.childNodes)) {
      const cleaned = cleanNode(child, doc);
      if (cleaned) frag.appendChild(cleaned);
    }
    return frag;
  }

  const safeEl = doc.createElement(tag);
  if (tag === 'img') {
    const src = el.getAttribute('src') ?? '';
    if (isSafeImageSrc(src)) {
      safeEl.setAttribute('src', src.trim());
    }
    const alt = el.getAttribute('alt');
    if (alt !== null) {
      safeEl.setAttribute('alt', alt);
    }
  }

  for (const child of Array.from(el.childNodes)) {
    const cleaned = cleanNode(child, doc);
    if (cleaned) safeEl.appendChild(cleaned);
  }
  return safeEl;
}

export function sanitizeHtml(html: string): string {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');
  const container = outDoc.createElement('div');

  for (const child of Array.from(parsed.body.childNodes)) {
    const cleaned = cleanNode(child, outDoc);
    if (cleaned) container.appendChild(cleaned);
  }
  return container.innerHTML;
}