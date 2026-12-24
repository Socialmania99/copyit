/* Copyit text reader. Runs the bundled Tesseract OCR engine inside this hidden extension page.
   Nothing is downloaded and nothing leaves the device: the engine, its WebAssembly core and the English
   language data are all files inside the extension. */
let worker = null, starting = null, idle = 0;
const url = p => chrome.runtime.getURL(p);

async function getWorker() {
  clearTimeout(idle);
  if (worker) return worker;
  if (!starting) starting = Tesseract.createWorker('eng', 1, {
    workerPath: url('vendor/tesseract/worker.min.js'),
    corePath: url('vendor/tesseract/'),
    langPath: url('vendor/tesseract/lang/'),
    workerBlobURL: false, cacheMethod: 'none', gzip: true
  }).then(w => (worker = w)).finally(() => { starting = null; });
  return starting;
}
const sleepWorker = () => { clearTimeout(idle); idle = setTimeout(async () => { const w = worker; worker = null; try { await w?.terminate(); } catch { } }, 90000); };

let engine = null;
const getEngine = () => engine || (engine = CopyitOCR.create(getWorker));

// the picture to read: either the original pixels of an image / video frame, or a crop of the page screenshot
async function source(msg) {
  if (msg.image) return createImageBitmap(await (await fetch(msg.image)).blob());
  const bmp = await createImageBitmap(await (await fetch(msg.shot)).blob());
  const sx = bmp.width / msg.viewW, sy = bmp.height / msg.viewH, r = msg.rect;
  const x = Math.max(0, Math.round(r.x * sx)), y = Math.max(0, Math.round(r.y * sy));
  const w = Math.max(8, Math.min(bmp.width - x, Math.round(r.w * sx))), h = Math.max(8, Math.min(bmp.height - y, Math.round(r.h * sy)));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  cv.getContext('2d').drawImage(bmp, x, y, w, h, 0, 0, w, h); bmp.close && bmp.close();
  return cv;
}

async function run(msg) {
  const src = await source(msg);
  try {
    const r = await getEngine().read(src);
    return msg.words ? { ok: true, text: r.text, confidence: r.confidence, lines: r.lines || [], size: r.size } : { ok: true, text: r.text, confidence: r.confidence };
  } finally { src.close && src.close(); sleepWorker(); }
}

chrome.runtime.onMessage.addListener((m, _s, send) => {
  if (!m || m.target !== 'offscreen' || m.type !== 'OCR_RUN') return;
  run(m).then(send).catch(e => send({ ok: false, error: 'Could not read text: ' + (e && e.message || e) }));
  return true;
});
