import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { PeerLink } from '../../src/link/peer.js';
import { minifySdp } from '../../src/link/sdp.js';

const OFFER = readFileSync(new URL('../fixtures/chrome-offer.sdp', import.meta.url), 'utf8');
const ANSWER = OFFER.replace('a=setup:actpass', 'a=setup:active');

class MockDC {
  readyState = 'connecting';
  sent = [];
  send(x) { this.sent.push(x); }
  close() { this.readyState = 'closed'; this.onclose?.(); }
  open() { this.readyState = 'open'; this.onopen?.(); }
}

let instances;
class MockPC {
  constructor(cfg) {
    this.cfg = cfg;
    this.iceGatheringState = 'new';
    this.listeners = {};
    this.remote = null;
    instances.push(this);
  }
  addEventListener(n, f) { (this.listeners[n] ||= []).push(f); }
  removeEventListener(n, f) { this.listeners[n] = (this.listeners[n] || []).filter((x) => x !== f); }
  createDataChannel() { this.dc = new MockDC(); return this.dc; }
  async createOffer() { return { type: 'offer', sdp: OFFER }; }
  async createAnswer() { return { type: 'answer', sdp: ANSWER }; }
  async setLocalDescription(d) {
    this.localDescription = d;
    this.iceGatheringState = 'gathering';
    setTimeout(() => this.finishGathering(), 10);
  }
  async setRemoteDescription(d) { this.remote = d; }
  finishGathering() {
    this.iceGatheringState = 'complete';
    (this.listeners.icegatheringstatechange || []).forEach((f) => f());
  }
  close() {}
}

beforeEach(() => {
  instances = [];
  globalThis.RTCPeerConnection = MockPC;
});
afterEach(() => { delete globalThis.RTCPeerConnection; });

describe('PeerLink', () => {
  test('host uses no ICE servers and waits for gathering before producing offer code', async () => {
    const { offerCode } = await PeerLink.host();
    expect(instances[0].cfg.iceServers).toEqual([]);
    expect(instances[0].iceGatheringState).toBe('complete');
    expect(offerCode).toBe(minifySdp(OFFER));
  });

  test('guest applies offer and returns answer code', async () => {
    const { answerCode } = await PeerLink.guest(minifySdp(OFFER));
    expect(instances[0].remote.type).toBe('offer');
    expect(instances[0].remote.sdp).toContain('a=ice-ufrag:Oyef');
    expect(answerCode).toBe(minifySdp(ANSWER));
  });

  test('host accepts answer code as remote answer', async () => {
    const { link } = await PeerLink.host();
    await link.acceptAnswer(minifySdp(ANSWER));
    expect(instances[0].remote.type).toBe('answer');
  });

  test('state changes to open and closed follow the data channel', async () => {
    const { link } = await PeerLink.host();
    const states = [];
    link.onState((s) => states.push(s));
    instances[0].dc.open();
    instances[0].dc.close();
    expect(states).toEqual(['open', 'closed']);
  });

  test('send before open is dropped without throwing, after open is delivered', async () => {
    const { link } = await PeerLink.host();
    expect(() => link.send('a')).not.toThrow();
    instances[0].dc.open();
    link.send('b');
    expect(instances[0].dc.sent).toEqual(['b']);
  });

  test('incoming messages reach onMessage as text', async () => {
    const { link } = await PeerLink.host();
    const got = vi.fn();
    link.onMessage(got);
    instances[0].dc.onmessage({ data: 'hello' });
    expect(got).toHaveBeenCalledWith('hello');
  });

  test('guest gets channel via ondatachannel', async () => {
    const { link } = await PeerLink.guest(minifySdp(OFFER));
    const states = [];
    link.onState((s) => states.push(s));
    const dc = new MockDC();
    instances[0].ondatachannel({ channel: dc });
    dc.open();
    expect(states).toEqual(['open']);
  });
});

describe('PeerLink browser support', () => {
  test('falls back to webkitRTCPeerConnection', async () => {
    delete globalThis.RTCPeerConnection;
    globalThis.webkitRTCPeerConnection = MockPC;
    const { offerCode } = await PeerLink.host();
    expect(offerCode).toBe(minifySdp(OFFER));
    delete globalThis.webkitRTCPeerConnection;
  });

  test('throws a readable Chinese error when WebRTC is missing', async () => {
    delete globalThis.RTCPeerConnection;
    await expect(PeerLink.guest('x')).rejects.toThrow(/不支持.*Chrome/);
    expect(PeerLink.isSupported()).toBe(false);
  });
});
