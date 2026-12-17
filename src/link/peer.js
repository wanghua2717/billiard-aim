// WebRTC DataChannel 直连：不使用任何服务器，只收集局域网候选地址。
import { minifySdp, expandSdp } from './sdp.js';

const GATHER_TIMEOUT_MS = 4000;

function waitGathering(pc) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      if (pc.iceGatheringState !== 'complete') return;
      pc.removeEventListener('icegatheringstatechange', done);
      clearTimeout(timer);
      resolve();
    };
    // 超时也继续：已收集到的局域网候选通常就够用
    const timer = setTimeout(() => {
      pc.removeEventListener('icegatheringstatechange', done);
      resolve();
    }, GATHER_TIMEOUT_MS);
    pc.addEventListener('icegatheringstatechange', done);
  });
}

const UNSUPPORTED =
  '当前浏览器不支持手机直连（WebRTC）。请不要在微信 / QQ 里打开，改用 Chrome、Edge、Safari 或手机自带浏览器打开本网址。';

function newPc() {
  const Ctor = globalThis.RTCPeerConnection || globalThis.webkitRTCPeerConnection;
  if (!Ctor) throw new Error(UNSUPPORTED);
  return new Ctor({ iceServers: [] });
}

export class PeerLink {
  static isSupported() {
    return Boolean(globalThis.RTCPeerConnection || globalThis.webkitRTCPeerConnection);
  }

  constructor(pc) {
    this.pc = pc;
    this.dc = null;
    this.stateCbs = [];
    this.msgCbs = [];
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') this.emitState('closed');
    };
  }

  static async host() {
    const pc = newPc();
    const link = new PeerLink(pc);
    link.attach(pc.createDataChannel('aim', { ordered: true }));
    await pc.setLocalDescription(await pc.createOffer());
    await waitGathering(pc);
    return { link, offerCode: minifySdp(pc.localDescription.sdp) };
  }

  static async guest(offerCode) {
    const pc = newPc();
    const link = new PeerLink(pc);
    pc.ondatachannel = (e) => link.attach(e.channel);
    await pc.setRemoteDescription({ type: 'offer', sdp: expandSdp(offerCode, 'offer') });
    await pc.setLocalDescription(await pc.createAnswer());
    await waitGathering(pc);
    return { link, answerCode: minifySdp(pc.localDescription.sdp) };
  }

  async acceptAnswer(answerCode) {
    await this.pc.setRemoteDescription({ type: 'answer', sdp: expandSdp(answerCode, 'answer') });
  }

  attach(dc) {
    this.dc = dc;
    dc.onopen = () => this.emitState('open');
    dc.onclose = () => this.emitState('closed');
    dc.onmessage = (e) => this.msgCbs.forEach((f) => f(e.data));
  }

  emitState(s) {
    if (this.lastState === s) return;
    this.lastState = s;
    this.stateCbs.forEach((f) => f(s));
  }

  /** @param {string} text */
  send(text) {
    if (this.dc && this.dc.readyState === 'open') this.dc.send(text);
  }

  onMessage(cb) { this.msgCbs.push(cb); }
  onState(cb) { this.stateCbs.push(cb); }

  close() {
    try { this.dc?.close(); } catch { /* ignore */ }
    try { this.pc.close(); } catch { /* ignore */ }
  }
}
