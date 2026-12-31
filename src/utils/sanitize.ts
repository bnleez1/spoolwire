import { parseDurationString } from './format';

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  'a',
  'ul',
  'ol',
  'li',
  'blockquote',
  'code',
  'pre',
  'h1',
  'h2',
  'h3',
  'h4',
  'span',
  'div',
]);

/**
 * Sanitizes RSS show notes HTML into safe markup and turns timestamps like 12:34
 * into clickable buttons with data-seek-seconds attributes.
 */
export function sanitizeShowNotes(rawHtml: string): string {
  if (!rawHtml) return '';

  // If plain text without HTML tags, convert newlines to paragraphs/breaks
  const looksLikeHtml = /<[a-z][\s\S]*>/i.test(rawHtml);
  const prepared = looksLikeHtml
    ? rawHtml
    : rawHtml
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n\n+/g, '</p><p>')
        .replace(/\n/g, '<br/>');

  if (typeof DOMParser === 'undefined') {
    return prepared.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  }

  const doc = new DOMParser().parseFromString(`<div>${prepared}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  const walk = (node: Node): void => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        const tag = el.tagName.toLowerCase();
        if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed') {
          el.remove();
          continue;
        }
        if (!ALLOWED_TAGS.has(tag)) {
          // Unwrap disallowed tags keeping text
          while (el.firstChild) {
            node.insertBefore(el.firstChild, el);
          }
          el.remove();
          continue;
        }

        // Strip unsafe attributes
        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          if (tag === 'a' && name === 'href') {
            const val = attr.value.trim();
            if (!/^https?:\/\//i.test(val) && !/^mailto:/i.test(val)) {
              el.removeAttribute(attr.name);
            } else {
              el.setAttribute('target', '_blank');
              el.setAttribute('rel', 'noopener noreferrer');
            }
          } else {
            el.removeAttribute(attr.name);
          }
        }
        walk(el);
      } else if (child.nodeType === Node.TEXT_NODE && child.textContent) {
        // Convert timestamps like 01:23 or 1:02:33 into seek links
        const text = child.textContent;
        const tsRegex = /\b(\d{1,2}:\d{2}(?::\d{2})?)\b/g;
        if (tsRegex.test(text)) {
          const frag = doc.createDocumentFragment();
          let lastIdx = 0;
          text.replace(tsRegex, (match, ts, offset) => {
            if (offset > lastIdx) {
              frag.appendChild(doc.createTextNode(text.slice(lastIdx, offset)));
            }
            const btn = doc.createElement('button');
            btn.type = 'button';
            btn.className = 'timestamp-link';
            btn.setAttribute('data-seek-seconds', String(parseDurationString(ts)));
            btn.textContent = ts;
            frag.appendChild(btn);
            lastIdx = offset + match.length;
            return match;
          });
          if (lastIdx < text.length) {
            frag.appendChild(doc.createTextNode(text.slice(lastIdx)));
          }
          node.replaceChild(frag, child);
        }
      }
    }
  };

  walk(root);
  return root.innerHTML;
}

export function stripHtml(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
