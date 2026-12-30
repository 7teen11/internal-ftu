import sanitizeHtml from 'sanitize-html';

const ALLOWED_TAGS = [
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'a',
  'h1',
  'h2',
  'h3',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td'
];

const SANITIZE_OPTIONS = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: {
    a: ['href', 'target', 'rel']
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowProtocolRelative: false,
  transformTags: {
    a: (tagName, attribs) => {
      if (!attribs.href) {
        return { tagName: 'span', attribs: {} };
      }
      return {
        tagName,
        attribs: {
          href: attribs.href,
          target: '_blank',
          rel: 'noopener noreferrer'
        }
      };
    }
  }
};

export function sanitizeMessageHtml(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') {
    return { html: null, plainText: '' };
  }

  const cleaned = sanitizeHtml(rawHtml, SANITIZE_OPTIONS).trim();
  const plainText = sanitizeHtml(
    cleaned
      .replace(/<\/(p|div|li|h1|h2|h3|tr|blockquote|pre)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n'),
    { allowedTags: [], allowedAttributes: {} }
  )
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!plainText) {
    return { html: null, plainText: '' };
  }

  return { html: cleaned, plainText };
}
