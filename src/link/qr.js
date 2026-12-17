// 二维码生成与扫描。扫描优先用浏览器自带 BarcodeDetector，不支持时（如 iOS Safari）用 jsQR。
import QRCode from 'qrcode';
import jsQR from 'jsqr';

export function renderQr(canvas, text) {
  const width = Math.min(window.innerWidth - 32, 360);
  return QRCode.toCanvas(canvas, text, { errorCorrectionLevel: 'L', margin: 2, width });
}

/** 打开后置摄像头并在 video 中播放。重复调用复用同一路流。 */
export async function openRearCamera(video, opts = {}) {
  if (video.srcObject) return video.srcObject;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: 'environment', width: { ideal: opts.width || 1280 } },
  });
  video.srcObject = stream;
  video.playsInline = true;
  video.muted = true;
  await video.play();
  return stream;
}

/** 从正在播放的 video 中持续识别，直到读到二维码。 */
export async function scanQr(video, signal, onTick) {
  const detector =
    'BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats?.())?.includes('qr_code')
      ? new window.BarcodeDetector({ formats: ['qr_code'] })
      : null;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let tries = 0;
  for (;;) {
    if (signal?.aborted) throw new Error('已取消扫描');
    await new Promise((r) => requestAnimationFrame(r));
    onTick?.({ mode: detector ? 'BarcodeDetector' : 'jsQR', tries, ready: video.readyState, w: video.videoWidth, h: video.videoHeight, paused: video.paused });
    if (video.readyState < 2) continue;
    tries++;
    if (detector) {
      const codes = await detector.detect(video).catch(() => []);
      if (codes.length) return codes[0].rawValue;
    } else {
      const w = video.videoWidth;
      const h = video.videoHeight;
      const s = Math.min(1, 640 / w);
      canvas.width = Math.round(w * s);
      canvas.height = Math.round(h * s);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
      if (code?.data) return code.data;
    }
  }
}
