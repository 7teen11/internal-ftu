import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validatePendingFiles, MAX_FILE_BYTES, MAX_FILES_PER_MESSAGE } from './uploadHelper.js';

describe('validatePendingFiles', () => {
  it('accepts valid images and arbitrary file types under 50MB', () => {
    const files = [
      { name: 'screen.png', size: 1024, type: 'image/png' },
      { name: 'report.pdf', size: 20480, type: 'application/pdf' },
      { name: 'archive.zip', size: 500000, type: 'application/zip' }
    ];
    const { valid, errors } = validatePendingFiles(files);
    assert.equal(valid.length, 3);
    assert.equal(errors.length, 0);
  });

  it('rejects 0-byte and >50MB files while preserving valid sibling files', () => {
    const files = [
      { name: 'empty.txt', size: 0, type: 'text/plain' },
      { name: 'ok.docx', size: 4096, type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
      { name: 'huge.bin', size: MAX_FILE_BYTES + 1, type: 'application/octet-stream' }
    ];
    const { valid, errors } = validatePendingFiles(files);
    assert.equal(valid.length, 1);
    assert.equal(valid[0].name, 'ok.docx');
    assert.equal(errors.length, 2);
  });

  it('caps total files per message at MAX_FILES_PER_MESSAGE', () => {
    const many = Array.from({ length: MAX_FILES_PER_MESSAGE + 3 }, (_, i) => ({
      name: `f${i}.txt`,
      size: 100,
      type: 'text/plain'
    }));
    const { valid, errors } = validatePendingFiles(many, 0);
    assert.equal(valid.length, MAX_FILES_PER_MESSAGE);
    assert.equal(errors.length, 1);
  });
});
