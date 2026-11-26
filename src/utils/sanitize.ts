const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'ul',
  'ol',
  'li',
  'div',
  'span',
  'font',
  'h1',
  'h2',
  'h3',
  'h4',
  'blockquote',
  'hr',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
]);

const ALLOWED_ALIGN = new Set(['left', 'center', 'right', 'justify']);
const SAFE_COLOR_RE = /^(#[0-9a-f]{3,6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|[a-z]{3,20})$/i;
const SAFE_FONT_SIZE_RE = /^(\d{1,2}(?:\.\d+)?(?:pt|px|rem|em)|x-small|small|medium|large|x-large)$/i;

/**
 * Strict allowlist sanitizer for Word-style formatted print HTML.
 * Strips script/iframe/object tags, event handlers, and unsafe style declarations.
 */
export function sanitizePrintHtml(html: string): string {
  if (!html || typeof html !== 'string') return '';

  // Remove dangerous tags and their inner contents
  let cleaned = html
    .replace(/<\s*(script|style|iframe|object|embed|svg|math|form|input|button|textarea|select)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)[^>]*\/?>/gi, '');

  // Filter every remaining tag to strict allowlist & safe inline properties only
  cleaned = cleaned.replace(/<\/?([a-zA-Z0-9]+)([^>]*)>/g, (full, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return '';
    if (full.startsWith('</')) return `</${tag}>`;

    if (tag === 'br') return '<br />';
    if (tag === 'hr') return '<hr />';

    const styleMatch = /style\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(rawAttrs);
    let safeAttr = '';
    if (styleMatch) {
      const styleVal = styleMatch[1] || styleMatch[2] || '';
      const parts: string[] = [];

      const alignMatch = /text-align\s*:\s*(left|center|right|justify)/i.exec(styleVal);
      if (alignMatch && ALLOWED_ALIGN.has(alignMatch[1].toLowerCase())) {
        parts.push(`text-align: ${alignMatch[1].toLowerCase()}`);
      }

      if (/text-decoration\s*:\s*underline/i.test(styleVal)) {
        parts.push('text-decoration: underline');
      }

      const colorMatch = /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(styleVal);
      if (colorMatch && SAFE_COLOR_RE.test(colorMatch[1].trim())) {
        parts.push(`color: ${colorMatch[1].trim()}`);
      }

      const bgMatch = /background-color\s*:\s*([^;]+)/i.exec(styleVal);
      if (bgMatch && SAFE_COLOR_RE.test(bgMatch[1].trim())) {
        parts.push(`background-color: ${bgMatch[1].trim()}`);
      }

      const fontSizeMatch = /font-size\s*:\s*([^;]+)/i.exec(styleVal);
      if (fontSizeMatch && SAFE_FONT_SIZE_RE.test(fontSizeMatch[1].trim())) {
        parts.push(`font-size: ${fontSizeMatch[1].trim()}`);
      }

      if (tag === 'table') {
        if (/border-collapse\s*:\s*collapse/i.test(styleVal)) {
          parts.push('border-collapse: collapse');
        }
        if (/width\s*:\s*100%/i.test(styleVal)) {
          parts.push('width: 100%');
        }
      }

      if (tag === 'td' || tag === 'th') {
        const borderMatch = /border\s*:\s*1px\s+solid\s+([^;]+)/i.exec(styleVal);
        if (borderMatch && SAFE_COLOR_RE.test(borderMatch[1].trim())) {
          parts.push(`border: 1px solid ${borderMatch[1].trim()}`);
        }
        const padMatch = /padding\s*:\s*(\d{1,2}px(?:\s+\d{1,2}px)?)/i.exec(styleVal);
        if (padMatch) {
          parts.push(`padding: ${padMatch[1]}`);
        }
      }

      if (parts.length > 0) {
        safeAttr = ` style="${parts.join('; ')}"`;
      }
    }

    if (tag === 'ol') {
      const startMatch = /\bstart\s*=\s*"?(\d+)"?/i.exec(rawAttrs);
      if (startMatch) {
        safeAttr += ` start="${startMatch[1]}"`;
      }
    }

    if (tag === 'font') {
      const colorAttr = /\bcolor\s*=\s*"([^"]+)"/i.exec(rawAttrs);
      if (colorAttr && SAFE_COLOR_RE.test(colorAttr[1].trim())) {
        safeAttr += ` color="${colorAttr[1].trim()}"`;
      }
      const sizeAttr = /\bsize\s*=\s*"([1-7])"/i.exec(rawAttrs);
      if (sizeAttr) {
        safeAttr += ` size="${sizeAttr[1]}"`;
      }
    }

    if (tag === 'td' || tag === 'th') {
      const colSpan = /\bcolspan\s*=\s*"?(\d+)"?/i.exec(rawAttrs);
      if (colSpan) safeAttr += ` colspan="${colSpan[1]}"`;
      const rowSpan = /\browspan\s*=\s*"?(\d+)"?/i.exec(rawAttrs);
      if (rowSpan) safeAttr += ` rowspan="${rowSpan[1]}"`;
    }

    return `<${tag}${safeAttr}>`;
  });

  return cleaned.trim();
}
