import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAllowedAudioContentType,
  isPrivateOrReservedIp,
  isValidAudiusId,
  validatePublicHttpUrl,
} from './urlSafety.ts';

test('isPrivateOrReservedIp blocks loopback, private, link-local, and mapped IPv4', () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
  assert.equal(isPrivateOrReservedIp('172.16.0.1'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('fe80::1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  assert.equal(isPrivateOrReservedIp('1.1.1.1'), false);
});

test('validatePublicHttpUrl rejects non-http schemes, creds, and local hosts', () => {
  assert.equal(validatePublicHttpUrl('file:///etc/passwd'), null);
  assert.equal(validatePublicHttpUrl('javascript:alert(1)'), null);
  assert.equal(validatePublicHttpUrl('https://user:pass@example.com/a.mp3'), null);
  assert.equal(validatePublicHttpUrl('http://localhost:3000/a.mp3'), null);
  assert.equal(validatePublicHttpUrl('http://169.254.169.254/latest/meta-data'), null);
  assert.equal(validatePublicHttpUrl('https://media.internal/song.mp3'), null);
  const ok = validatePublicHttpUrl('https://cdn.example.com/audio/track.mp3');
  assert.ok(ok);
  assert.equal(ok.hostname, 'cdn.example.com');
});

test('isValidAudiusId and isAllowedAudioContentType validate strictly', () => {
  assert.equal(isValidAudiusId('Za2x8Yg'), true);
  assert.equal(isValidAudiusId('../secret'), false);
  assert.equal(isValidAudiusId('abc?x=1'), false);
  assert.equal(isAllowedAudioContentType('audio/mpeg', '/stream'), true);
  assert.equal(isAllowedAudioContentType('audio/mp4; codecs="mp4a.40.2"', '/track'), true);
  assert.equal(isAllowedAudioContentType('application/octet-stream', '/song.mp3'), true);
  assert.equal(isAllowedAudioContentType('text/html', '/song.mp3'), false);
  assert.equal(isAllowedAudioContentType('application/octet-stream', '/file.exe'), false);
});
