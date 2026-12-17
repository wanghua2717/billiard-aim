// 两端之间的消息格式。坐标保留 1 位小数，控制单帧体积。
const r1 = (v) => Math.round(v * 10) / 10;
const pt = (p) => ({ x: r1(p.x), y: r1(p.y) });
const TYPES = new Set(['frame', 'manualDir', 'pickCue']);

/**
 * @typedef {{t:'frame', balls:{id:number,x:number,y:number}[], cueId:number|null,
 *   segments:{kind:'cue'|'object'|'cueAfter', pts:{x:number,y:number}[]}[],
 *   potted:boolean, state:'aim'|'moving'|'noCue'|'noCueBall'}} FrameMsg
 * @typedef {{t:'manualDir', dir:{x:number,y:number}|null} | {t:'pickCue', x:number, y:number}} ControlMsg
 */

/** @param {Omit<FrameMsg,'t'>} s */
export function encodeFrame(s) {
  return JSON.stringify({
    t: 'frame',
    balls: s.balls.map((b) => ({ id: b.id, ...pt(b) })),
    cueId: s.cueId,
    segments: s.segments.map((g) => ({ kind: g.kind, pts: g.pts.map(pt) })),
    potted: s.potted,
    state: s.state,
  });
}

/** @param {ControlMsg} m */
export function encodeControl(m) {
  return JSON.stringify(m);
}

/** @returns {FrameMsg|ControlMsg|null} */
export function decodeMsg(text) {
  try {
    const m = JSON.parse(text);
    return m && TYPES.has(m.t) ? m : null;
  } catch {
    return null;
  }
}
