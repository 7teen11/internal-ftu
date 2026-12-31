import React, { useMemo } from 'react';
import DOMPurify from 'dompurify';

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

let hookRegistered = false;
function ensureLinkHook() {
  if (hookRegistered || typeof window === 'undefined') return;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') || '';
      if (!/^(https?:|mailto:)/i.test(href)) {
        node.removeAttribute('href');
      } else {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }
  });
  hookRegistered = true;
}

export default function MessageContent({ content, contentHtml, isMe }) {
  const safeHtml = useMemo(() => {
    if (!contentHtml) return null;
    ensureLinkHook();
    return DOMPurify.sanitize(contentHtml, {
      ALLOWED_TAGS,
      ALLOWED_ATTR: ['href', 'target', 'rel']
    });
  }, [contentHtml]);

  if (safeHtml) {
    return (
      <div
        className={`chat-rich-html text-sm leading-relaxed break-words ${
          isMe ? 'chat-rich-html-me' : ''
        }`}
        dangerouslySetInnerHTML={{ __html: safeHtml }}
      />
    );
  }

  if (!content) return null;

  return <p className="whitespace-pre-wrap break-words leading-relaxed text-sm">{content}</p>;
}
