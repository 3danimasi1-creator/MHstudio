import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveTitleFromAudioUrl,
  getOpenAudioStreamPath,
  getTrackSourceLabel,
  isAudioElementTrack,
  isDirectAudioUrl,
} from './openAudio';

test('isDirectAudioUrl allows valid http/https urls and rejects local or invalid ones', () => {
  assert.equal(isDirectAudioUrl('https://archive.org/download/song/test.mp3'), true);
  assert.equal(isDirectAudioUrl('http://localhost/test.mp3'), false);
  assert.equal(isDirectAudioUrl('ftp://example.com/test.mp3'), false);
  assert.equal(isDirectAudioUrl('javascript:alert(1)'), false);
  assert.equal(isDirectAudioUrl(''), false);
});

test('deriveTitleFromAudioUrl extracts readable titles from filenames', () => {
  assert.equal(
    deriveTitleFromAudioUrl('https://example.com/music/nocturne_op-9_piano.mp3'),
    'nocturne op 9 piano'
  );
  assert.equal(
    deriveTitleFromAudioUrl('https://example.com/Senja%20Di%20Studio.m4a'),
    'Senja Di Studio'
  );
  assert.equal(deriveTitleFromAudioUrl('https://example.com/'), 'Trek Audio Langsung');
});

test('getOpenAudioStreamPath returns Audius and proxy routes cleanly', () => {
  assert.equal(
    getOpenAudioStreamPath({ source: 'open', audiusId: 'Za2x8Yg' }, false),
    '/api/open-audio/audius/Za2x8Yg/stream'
  );
  assert.equal(
    getOpenAudioStreamPath({ source: 'open', audiusId: 'Za2x8Yg' }, true),
    '/api/open-audio/audius/Za2x8Yg/stream?download=1'
  );
  assert.equal(
    getOpenAudioStreamPath({ source: 'open', streamUrl: 'https://cdn.example.com/a.mp3' }, true),
    '/api/open-audio/proxy-url?url=https%3A%2F%2Fcdn.example.com%2Fa.mp3&download=1'
  );
  assert.equal(getOpenAudioStreamPath({ source: 'youtube' }), null);
});

test('source helpers classify local and open tracks as audio-element tracks', () => {
  assert.equal(isAudioElementTrack({ id: '1', title: '', artist: '', duration: 0, source: 'local', addedAt: 0 }), true);
  assert.equal(isAudioElementTrack({ id: '2', title: '', artist: '', duration: 0, source: 'open', addedAt: 0 }), true);
  assert.equal(isAudioElementTrack({ id: '3', title: '', artist: '', duration: 0, source: 'youtube', addedAt: 0 }), false);
  assert.equal(
    getTrackSourceLabel({ id: '2', title: '', artist: '', duration: 0, source: 'open', offlineCached: true, addedAt: 0 }),
    'Terbuka · Offline'
  );
});
