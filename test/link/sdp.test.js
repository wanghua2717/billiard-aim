import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { minifySdp, expandSdp } from '../../src/link/sdp.js';

const offer = readFileSync(new URL('../fixtures/chrome-offer.sdp', import.meta.url), 'utf8');
const lines = (s) => s.split(/\r?\n/);
const pick = (s, prefix) => lines(s).find((l) => l.startsWith(prefix));

describe('sdp minify/expand', () => {
  test('minified offer is short enough for a QR code', () => {
    expect(minifySdp(offer).length).toBeLessThan(300);
  });

  test('round trip keeps ufrag, pwd, fingerprint and setup', () => {
    const out = expandSdp(minifySdp(offer), 'offer');
    expect(pick(out, 'a=ice-ufrag:')).toBe('a=ice-ufrag:Oyef');
    expect(pick(out, 'a=ice-pwd:')).toBe('a=ice-pwd:7+bPu3hsTcmB4UGZ5PKQNXub');
    expect(pick(out, 'a=fingerprint:')).toBe(pick(offer, 'a=fingerprint:'));
    expect(pick(out, 'a=setup:')).toBe('a=setup:actpass');
  });

  test('round trip keeps udp host candidates including mDNS names', () => {
    const cands = lines(expandSdp(minifySdp(offer), 'offer')).filter((l) => l.startsWith('a=candidate:'));
    expect(cands).toHaveLength(2);
    expect(cands[0]).toMatch(/ udp \d+ 192\.168\.43\.196 46243 typ host/);
    expect(cands[1]).toMatch(/ udp \d+ 3f9a1c2e-5b7d-4e8f-9a0b-1c2d3e4f5a6b\.local 51234 typ host/);
  });

  test('expanded sdp is a datachannel description with CRLF endings', () => {
    const out = expandSdp(minifySdp(offer), 'answer');
    expect(out).toContain('m=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n');
    expect(out).toContain('a=sctp-port:5000\r\n');
    expect(out).toContain('a=mid:0\r\n');
    expect(out.endsWith('\r\n')).toBe(true);
  });

  test('answer setup role survives', () => {
    const ans = offer.replace('a=setup:actpass', 'a=setup:active');
    expect(pick(expandSdp(minifySdp(ans), 'answer'), 'a=setup:')).toBe('a=setup:active');
  });

  test('malformed code throws', () => {
    expect(() => expandSdp('garbage', 'offer')).toThrow();
  });
});
