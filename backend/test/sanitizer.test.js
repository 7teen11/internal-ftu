import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeMessageHtml } from '../src/utils/htmlSanitizer.js';

describe('sanitizeMessageHtml', () => {
  it('strips script tags, inline event handlers, iframes, and javascript: links', () => {
    const dirty =
      '<p>Hello <script>alert(1)</script><img src="x" onerror="alert(2)"><iframe src="https://evil.test"></iframe><a href="javascript:alert(3)">bad</a></p>';
    const { html, plainText } = sanitizeMessageHtml(dirty);
    assert.ok(html);
    assert.equal(html.includes('<script'), false);
    assert.equal(html.includes('onerror'), false);
    assert.equal(html.includes('<iframe'), false);
    assert.equal(html.includes('javascript:'), false);
    assert.equal(plainText.includes('Hello'), true);
    assert.equal(plainText.includes('bad'), true);
  });

  it('preserves safe formatting tags and adds target=_blank rel=noopener noreferrer on links', () => {
    const input =
      '<h2>Shift Summary</h2><p><strong>Done</strong> and <em>verified</em></p><ul><li>Item 1</li><li><code>npm test</code></li></ul><a href="https://example.com/report">Report</a>';
    const { html, plainText } = sanitizeMessageHtml(input);
    assert.equal(html.includes('<h2>Shift Summary</h2>'), true);
    assert.equal(html.includes('<strong>Done</strong>'), true);
    assert.equal(html.includes('<ul><li>Item 1</li>'), true);
    assert.equal(html.includes('<code>npm test</code>'), true);
    assert.equal(html.includes('target="_blank"'), true);
    assert.equal(html.includes('rel="noopener noreferrer"'), true);
    assert.equal(plainText.includes('Shift Summary'), true);
    assert.equal(plainText.includes('Item 1'), true);
  });

  it('preserves tables and blockquotes safely', () => {
    const input =
      '<blockquote>Note</blockquote><table><thead><tr><th>Shift</th></tr></thead><tbody><tr><td>Morning</td></tr></tbody></table>';
    const { html } = sanitizeMessageHtml(input);
    assert.equal(html.includes('<blockquote>Note</blockquote>'), true);
    assert.equal(html.includes('<table>'), true);
    assert.equal(html.includes('<td>Morning</td>'), true);
  });

  it('returns null html and empty plainText for empty or whitespace-only markup', () => {
    assert.deepEqual(sanitizeMessageHtml(''), { html: null, plainText: '' });
    assert.deepEqual(sanitizeMessageHtml('<p><br></p><div>   </div>'), { html: null, plainText: '' });
  });
});
