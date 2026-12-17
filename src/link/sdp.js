// 把 DataChannel 用的 SDP 精简成能放进二维码的短串，并按固定模板还原。
// 格式：ufrag|pwd|fingerprintHex|setup|host,port;host,port
const SETUP = { actpass: 'p', active: 'a', passive: 's' };
const SETUP_BACK = { p: 'actpass', a: 'active', s: 'passive' };

/** @param {string} sdp */
export function minifySdp(sdp) {
  const lines = sdp.split(/\r?\n/);
  const val = (prefix) => {
    const l = lines.find((x) => x.startsWith(prefix));
    if (!l) throw new Error(`SDP 缺少 ${prefix}`);
    return l.slice(prefix.length).trim();
  };
  const ufrag = val('a=ice-ufrag:');
  const pwd = val('a=ice-pwd:');
  const fp = val('a=fingerprint:sha-256 ').replace(/:/g, '');
  const setup = SETUP[val('a=setup:')];
  const cands = lines
    .filter((l) => l.startsWith('a=candidate:'))
    .map((l) => l.split(' '))
    .filter((p) => p[2].toLowerCase() === 'udp')
    .map((p) => `${p[4]},${p[5]}`);
  return [ufrag, pwd, fp, setup, cands.join(';')].join('|');
}

/** @param {string} code @param {'offer'|'answer'} _type */
export function expandSdp(code, _type) {
  const parts = code.split('|');
  if (parts.length !== 5) throw new Error('配对码格式不对');
  const [ufrag, pwd, fpHex, setupCode, candStr] = parts;
  const setup = SETUP_BACK[setupCode];
  if (!setup || !/^[0-9A-F]{64}$/i.test(fpHex)) throw new Error('配对码格式不对');
  const fp = fpHex.toUpperCase().match(/../g).join(':');
  const cands = candStr
    ? candStr.split(';').map((c, i) => {
        const [host, port] = c.split(',');
        return `a=candidate:${i + 1} 1 udp ${2122260223 - i} ${host} ${port} typ host generation 0`;
      })
    : [];
  const sessId = Math.floor(Math.random() * 1e15);
  return [
    'v=0',
    `o=- ${sessId} 2 IN IP4 127.0.0.1`,
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    ...cands,
    `a=ice-ufrag:${ufrag}`,
    `a=ice-pwd:${pwd}`,
    `a=fingerprint:sha-256 ${fp}`,
    `a=setup:${setup}`,
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    '',
  ].join('\r\n');
}
