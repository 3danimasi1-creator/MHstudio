import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApiUrl, normalizeApiBaseUrl } from './api';

test('normalizeApiBaseUrl strips trailing slashes and validates scheme', () => {
  assert.equal(normalizeApiBaseUrl(''), '');
  assert.equal(normalizeApiBaseUrl('   '), '');
  assert.equal(normalizeApiBaseUrl('https://sona.example.com/'), 'https://sona.example.com');
  assert.equal(normalizeApiBaseUrl('https://sona.example.com/app///'), 'https://sona.example.com/app');
  assert.equal(normalizeApiBaseUrl('javascript:alert(1)'), '');
  assert.equal(normalizeApiBaseUrl('not-a-url'), '');
});

test('buildApiUrl handles relative and absolute base URLs', () => {
  assert.equal(buildApiUrl('/api/youtube/search?q=lofi', ''), '/api/youtube/search?q=lofi');
  assert.equal(buildApiUrl('api/youtube/search?q=lofi', ''), '/api/youtube/search?q=lofi');
  assert.equal(
    buildApiUrl('/api/youtube/search?q=lofi', 'https://sona.example.com/'),
    'https://sona.example.com/api/youtube/search?q=lofi'
  );
  assert.equal(
    buildApiUrl('/api/youtube/oembed?url=abc', 'https://sona.example.com/sub/'),
    'https://sona.example.com/sub/api/youtube/oembed?url=abc'
  );
  assert.equal(buildApiUrl('/api/youtube/oembed?url=abc', 'invalid-url'), '/api/youtube/oembed?url=abc');
});
