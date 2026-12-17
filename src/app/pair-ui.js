// 配对流程界面（拍摄端 = host，观看端 = guest）。返回连上的 PeerLink。
import { PeerLink } from '../link/peer.js';
import { renderQr, openRearCamera, scanQr } from '../link/qr.js';

const CSS = `
.pair{padding:16px;color:#eee;font-family:system-ui,sans-serif}
.pair button{font-size:18px;padding:14px 18px;border-radius:10px;border:0;background:#2e7d4f;color:#fff;margin:8px 0;width:100%}
.pair video{width:100%;max-height:45vh;background:#000;border-radius:8px}
.pair canvas{display:block;margin:12px auto;background:#fff;border-radius:8px}
.pair .msg{margin:8px 0;line-height:1.5}
.pair .code{font:11px monospace;color:#888;word-break:break-all}
`;

function el(tag, attrs = {}, parent) {
  const e = Object.assign(document.createElement(tag), attrs);
  parent?.appendChild(e);
  return e;
}

function setup(root) {
  el('style', { textContent: CSS }, document.head);
  const box = el('div', { className: 'pair' }, root);
  return {
    box,
    msg: el('div', { className: 'msg' }, box),
    btn: el('button', {}, box),
    qr: el('canvas', { hidden: true }, box),
    video: el('video', { hidden: true }, box),
    code: el('div', { className: 'code' }, box),
    diag: el('div', { className: 'code' }, box),
  };
}

const showDiag = (ui) => (d) => {
  ui.diag.textContent = `诊断：${d.mode} · 画面 ${d.w}×${d.h} · 状态 ${d.ready}${d.paused ? ' 暂停' : ''} · 已识别 ${d.tries} 帧`;
};

function clickOnce(btn, text) {
  btn.hidden = false;
  btn.textContent = text;
  return new Promise((r) => { btn.onclick = () => { btn.hidden = true; r(); }; });
}

/** 拍摄端：先开摄像头（拿到权限后浏览器才会给出真实局域网地址），再生成邀请码，再扫回执。 */
function checkSupport(ui) {
  if (!PeerLink.isSupported()) {
    ui.btn.hidden = true;
    ui.msg.innerHTML = '<b style="color:#f66">当前浏览器不支持手机直连（WebRTC）。</b><br>请不要在微信 / QQ 里打开，改用 Chrome、Edge、Safari 或手机自带浏览器打开本网址。';
    throw new Error('浏览器不支持 WebRTC');
  }
}

export async function pairAsHost(root, video) {
  const ui = setup(root);
  checkSupport(ui);
  ui.msg.textContent = '第 1 步：点击开始，允许使用摄像头。';
  await clickOnce(ui.btn, '开始配对');
  await openRearCamera(video);
  ui.msg.textContent = '正在生成邀请码…';
  const { link, offerCode } = await PeerLink.host();
  ui.code.textContent = `邀请码 ${offerCode.length} 字符：${offerCode}`;
  ui.qr.hidden = false;
  await renderQr(ui.qr, offerCode);
  ui.msg.textContent = '第 2 步：用手机 B（观看端）扫描下面的码。手机 B 出现回执码后，点下面按钮扫描它。';
  await clickOnce(ui.btn, '扫描手机 B 的回执码');
  ui.qr.hidden = true;
  ui.video.hidden = false;
  ui.video.srcObject = video.srcObject;
  ui.video.muted = true;
  ui.video.playsInline = true;
  await ui.video.play();
  ui.msg.textContent = '对准手机 B 上的回执码…';
  const answer = await scanQr(ui.video, undefined, showDiag(ui));
  ui.video.hidden = true;
  ui.msg.textContent = '正在连接…';
  await link.acceptAnswer(answer);
  await waitOpen(link, ui);
  ui.box.remove();
  return link;
}

/** 观看端：扫邀请码，显示回执码，等待连接。 */
export async function pairAsGuest(root) {
  const ui = setup(root);
  checkSupport(ui);
  ui.msg.textContent = '第 1 步：点击后对准手机 A（拍摄端）上的邀请码。';
  await clickOnce(ui.btn, '扫描邀请码');
  ui.video.hidden = false;
  await openRearCamera(ui.video, { width: 640 });
  const offer = await scanQr(ui.video, undefined, showDiag(ui));
  ui.video.srcObject.getTracks().forEach((t) => t.stop());
  ui.video.srcObject = null;
  ui.video.hidden = true;
  ui.msg.textContent = '正在生成回执码…';
  const { link, answerCode } = await PeerLink.guest(offer);
  ui.code.textContent = `回执码 ${answerCode.length} 字符：${answerCode}`;
  ui.qr.hidden = false;
  await renderQr(ui.qr, answerCode);
  ui.msg.textContent = '第 2 步：在手机 A 上点「扫描手机 B 的回执码」，对准下面的码。';
  await waitOpen(link, ui);
  ui.box.remove();
  return link;
}

function waitOpen(link, ui) {
  return new Promise((resolve) => {
    const t = setTimeout(() => {
      ui.msg.textContent = '15 秒内没连上。请确认两台手机在同一个热点 / Wi‑Fi 下，然后刷新页面重试。';
    }, 15000);
    link.onState((s) => { if (s === 'open') { clearTimeout(t); resolve(); } });
  });
}
