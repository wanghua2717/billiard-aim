// Task 2 临时界面：配对后互发文本，用于真机验证直连。
export function mountChat(root, link, label) {
  const box = document.createElement('div');
  box.style.cssText = 'padding:16px;color:#eee;font-family:system-ui';
  box.innerHTML = `<div style="color:#6f6;margin-bottom:8px">✅ 已连接（${label}）</div>
    <input style="font-size:18px;width:65%;padding:8px"> <button style="font-size:18px;padding:8px">发送</button>
    <div class="log" style="margin-top:12px;line-height:1.6"></div>`;
  root.appendChild(box);
  const input = box.querySelector('input');
  const log = box.querySelector('.log');
  const add = (t) => { log.insertAdjacentHTML('afterbegin', `<div>${t.replace(/</g, '&lt;')}</div>`); };
  box.querySelector('button').onclick = () => {
    link.send(input.value);
    add(`我：${input.value}`);
    input.value = '';
  };
  link.onMessage((m) => add(`对方：${m}`));
  link.onState((s) => { if (s === 'closed') add('⚠️ 已断开'); });
}
