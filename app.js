// Free File Converter: everything runs in this browser window. Files are never uploaded.
const $ = (id) => document.getElementById(id);

// ---------- what each kind of file can become ----------
const KINDS = {
  image: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'heif', 'avif'],
  pdf: ['pdf'],
  video: ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v'],
  audio: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'],
  sheet: ['xlsx', 'xls', 'csv', 'ods'],
  word: ['docx'],
};
const extOf = (name) => (name.split('.').pop() || '').toLowerCase();
const baseOf = (name) => name.replace(/\.[^.]+$/, '');
const kindOf = (name) => Object.keys(KINDS).find((k) => KINDS[k].includes(extOf(name)));

// value, label, extension of the file you get, optional note
function targetsFor(files) {
  const kinds = [...new Set(files.map((f) => kindOf(f.name)))];
  const many = files.length > 1;
  if (kinds.includes(undefined)) return { error: `Sorry, I can't convert .${extOf(files.find((f) => !kindOf(f.name)).name)} files yet.` };
  if (kinds.length > 1) {
    if (kinds.every((k) => k === 'image' || k === 'pdf')) return { list: [['pdf-merge', 'One PDF (everything joined, in this order)', 'pdf']] };
    return { error: 'Pick files of one kind at a time (for example all photos, or all PDFs).' };
  }
  const k = kinds[0];
  const T = {
    image: [
      ...(many ? [['pdf-merge', 'One PDF (all the images, in this order)', 'pdf']] : []),
      ['jpg', 'JPG', 'jpg'], ['png', 'PNG', 'png'], ['webp', 'WebP', 'webp'],
      ['pdf', many ? 'PDF (one per image)' : 'PDF', 'pdf'],
    ],
    pdf: [
      ...(many ? [['pdf-merge', 'Merge into one PDF', 'pdf']] : []),
      ['pdf-compress', 'Smaller PDF (compress)', 'pdf', 'Compressing turns each page into a picture, so the text can\'t be selected afterwards.'],
      ['jpg', 'JPG (one per page)', 'jpg'], ['png', 'PNG (one per page)', 'png'],
      ['pdf-split', 'Split into single pages', 'pdf'],
      ['txt', 'Text (.txt)', 'txt'],
    ],
    video: [
      ['mp4', 'MP4', 'mp4'], ['mov', 'MOV', 'mov'], ['webm', 'WebM', 'webm'], ['gif', 'GIF', 'gif'],
      ['mp3', 'MP3 (just the sound)', 'mp3'], ['wav', 'WAV (just the sound)', 'wav'],
    ],
    audio: [['mp3', 'MP3', 'mp3'], ['wav', 'WAV', 'wav'], ['m4a', 'M4A', 'm4a'], ['flac', 'FLAC', 'flac'], ['ogg', 'OGG', 'ogg']],
    sheet: [['xlsx', 'Excel (.xlsx)', 'xlsx'], ['csv', 'CSV', 'csv']],
    word: [
      ['pdf', 'PDF (basic)', 'pdf', 'Basic: keeps the words, headings and lists, not the exact layout or pictures.'],
      ['txt', 'Text (.txt)', 'txt'], ['html', 'Web page (.html)', 'html'],
    ],
  }[k];
  const note = k === 'video' || k === 'audio' ? 'Video and sound take a little longer: the converter loads the first time you use it.' : '';
  return { list: T.filter(([v]) => !(v === extOf(files[0].name) && !many && k !== 'pdf')), note };
}

// ---------- loading the converters only when they're needed ----------
const loaded = {};
function script(src) {
  return (loaded[src] ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src));
    document.head.appendChild(s);
  }));
}
const pdfLib = async () => (await script('vendor/pdf-lib.min.js'), window.PDFLib);
const zip = async () => (await script('vendor/jszip.min.js'), window.JSZip);
let pdfjs;
async function pdfJs() {
  if (!pdfjs) {
    pdfjs = await import('./vendor/pdfjs/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', location.href).href;
  }
  return pdfjs;
}
let ffmpeg;
async function ffmpegReady(progress) {
  if (!ffmpeg) {
    await script('vendor/ffmpeg/ffmpeg.js');
    const f = new window.FFmpegWASM.FFmpeg();
    await f.load({
      coreURL: new URL('vendor/ffmpeg/ffmpeg-core.js', location.href).href,
      wasmURL: new URL('vendor/ffmpeg/ffmpeg-core.wasm', location.href).href,
    });
    ffmpeg = f;
  }
  ffmpeg.off?.('progress'); // one listener at a time
  ffmpeg.on('progress', ({ progress: p }) => progress(Math.max(0, Math.min(1, p))));
  return ffmpeg;
}

// ---------- images ----------
async function toBitmap(file) {
  let blob = file;
  if (['heic', 'heif'].includes(extOf(file.name))) {
    await script('vendor/heic2any.min.js');
    const out = await window.heic2any({ blob: file, toType: 'image/png' });
    blob = Array.isArray(out) ? out[0] : out;
  }
  return createImageBitmap(blob);
}
function canvasBlob(canvas, type, quality = 0.92) {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not save the image'))), type, quality));
}
async function bitmapTo(bmp, fmt) {
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext('2d');
  if (fmt === 'jpg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } // JPG has no see-through parts
  g.drawImage(bmp, 0, 0);
  const type = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[fmt];
  return canvasBlob(c, type, fmt === 'png' ? undefined : 0.92);
}
async function addImagePage(doc, file) {
  const jpg = await bitmapTo(await toBitmap(file), 'jpg');
  const img = await doc.embedJpg(await jpg.arrayBuffer());
  const s = Math.min(1, 1200 / Math.max(img.width, img.height)) * 0.75; // px to points, capped near A4-ish size
  const page = doc.addPage([img.width * s, img.height * s]);
  page.drawImage(img, { x: 0, y: 0, width: img.width * s, height: img.height * s });
}

// ---------- PDFs ----------
async function openPdf(file) {
  const lib = await pdfJs();
  return lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
}
async function renderPage(pdf, n, scale) {
  const page = await pdf.getPage(n);
  const vp = page.getViewport({ scale });
  const c = document.createElement('canvas');
  c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: g, viewport: vp }).promise;
  return { canvas: c, base: page.getViewport({ scale: 1 }) };
}
async function pdfToText(file) {
  const pdf = await openPdf(file);
  let out = '';
  for (let n = 1; n <= pdf.numPages; n++) {
    const tc = await (await pdf.getPage(n)).getTextContent();
    out += tc.items.map((i) => i.str + (i.hasEOL ? '\n' : '')).join('') + '\n\n';
  }
  return new Blob([out.trim() + '\n'], { type: 'text/plain' });
}

// ---------- the converter ----------
const bytes = (u8, type) => new Blob([u8], { type });
const MIME = { pdf: 'application/pdf', txt: 'text/plain', html: 'text/html', csv: 'text/csv', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

// returns [{ name, blob }]; `progress(0..1, text)`
async function convert(files, target, progress = () => {}) {
  const out = [];
  const step = (i, text) => progress(i / files.length, text);

  if (target === 'pdf-merge') {
    const { PDFDocument } = await pdfLib();
    const doc = await PDFDocument.create();
    for (const [i, f] of files.entries()) {
      step(i, `Adding ${f.name}`);
      if (kindOf(f.name) === 'pdf') {
        const src = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
        (await doc.copyPages(src, src.getPageIndices())).forEach((p) => doc.addPage(p));
      } else await addImagePage(doc, f);
    }
    return [{ name: baseOf(files[0].name) + '-merged', ext: 'pdf', blob: bytes(await doc.save(), MIME.pdf) }];
  }

  for (const [i, f] of files.entries()) {
    const kind = kindOf(f.name), name = baseOf(f.name);
    step(i, `Converting ${f.name}`);

    if (kind === 'image') {
      if (target === 'pdf') {
        const { PDFDocument } = await pdfLib();
        const doc = await PDFDocument.create();
        await addImagePage(doc, f);
        out.push({ name, ext: 'pdf', blob: bytes(await doc.save(), MIME.pdf) });
      } else out.push({ name, ext: target, blob: await bitmapTo(await toBitmap(f), target) });
    }

    else if (kind === 'pdf') {
      if (target === 'txt') out.push({ name, ext: 'txt', blob: await pdfToText(f) });
      else if (target === 'jpg' || target === 'png') {
        const pdf = await openPdf(f);
        for (let n = 1; n <= pdf.numPages; n++) {
          progress((i + n / pdf.numPages) / files.length, `Page ${n} of ${pdf.numPages}`);
          const { canvas } = await renderPage(pdf, n, 2);
          out.push({ name: pdf.numPages > 1 ? `${name}-page-${n}` : name, ext: target, blob: await canvasBlob(canvas, MIME[target], 0.9) });
        }
      } else if (target === 'pdf-split') {
        const { PDFDocument } = await pdfLib();
        const src = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
        for (const idx of src.getPageIndices()) {
          const doc = await PDFDocument.create();
          doc.addPage((await doc.copyPages(src, [idx]))[0]);
          out.push({ name: `${name}-page-${idx + 1}`, ext: 'pdf', blob: bytes(await doc.save(), MIME.pdf) });
        }
      } else if (target === 'pdf-compress') {
        const { PDFDocument } = await pdfLib();
        const pdf = await openPdf(f);
        const doc = await PDFDocument.create();
        for (let n = 1; n <= pdf.numPages; n++) {
          progress((i + n / pdf.numPages) / files.length, `Squeezing page ${n} of ${pdf.numPages}`);
          const { canvas, base } = await renderPage(pdf, n, 1.6);
          const img = await doc.embedJpg(await (await canvasBlob(canvas, 'image/jpeg', 0.6)).arrayBuffer());
          doc.addPage([base.width, base.height]).drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
        }
        const small = bytes(await doc.save(), MIME.pdf);
        out.push(small.size < f.size
          ? { name: name + '-smaller', ext: 'pdf', blob: small }
          : { name, ext: 'pdf', blob: f, note: 'This PDF was already as small as it gets, so you got the original back.' });
      }
    }

    else if (kind === 'video' || kind === 'audio') {
      const ff = await ffmpegReady((p) => progress((i + p) / files.length, `Converting ${f.name} · ${Math.round(p * 100)}%`));
      const input = 'in.' + extOf(f.name), output = 'out.' + target;
      await ff.writeFile(input, new Uint8Array(await f.arrayBuffer()));
      const args = {
        mp4: ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart'],
        mov: ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k'],
        webm: ['-c:v', 'libvpx', '-b:v', '1500k', '-deadline', 'realtime', '-cpu-used', '8', '-c:a', 'libvorbis'],
        gif: ['-vf', 'fps=12,scale=480:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse', '-loop', '0'],
        mp3: ['-vn', '-c:a', 'libmp3lame', '-q:a', '2'],
        wav: ['-vn'],
        m4a: ['-vn', '-c:a', 'aac', '-b:a', '192k'],
        flac: ['-vn'],
        ogg: ['-vn', '-c:a', 'libvorbis', '-q:a', '5'],
      }[target];
      const code = await ff.exec(['-i', input, ...args, output]);
      if (code !== 0) throw new Error(`Couldn't convert ${f.name} to ${target.toUpperCase()}.`);
      const data = await ff.readFile(output);
      await ff.deleteFile(input); await ff.deleteFile(output);
      out.push({ name, ext: target, blob: bytes(data, kind === 'video' && target !== 'mp3' && target !== 'wav' ? `video/${target}` : `audio/${target}`) });
    }

    else if (kind === 'sheet') {
      await script('vendor/xlsx.full.min.js');
      const wb = window.XLSX.read(await f.arrayBuffer());
      if (target === 'xlsx') out.push({ name, ext: 'xlsx', blob: bytes(window.XLSX.write(wb, { type: 'array', bookType: 'xlsx' }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') });
      else wb.SheetNames.forEach((s) => out.push({
        name: wb.SheetNames.length > 1 ? `${name}-${s}` : name, ext: 'csv',
        blob: new Blob([window.XLSX.utils.sheet_to_csv(wb.Sheets[s])], { type: MIME.csv }),
      }));
    }

    else if (kind === 'word') {
      await script('vendor/mammoth.browser.min.js');
      const arrayBuffer = await f.arrayBuffer();
      if (target === 'txt') out.push({ name, ext: 'txt', blob: new Blob([(await window.mammoth.extractRawText({ arrayBuffer })).value], { type: MIME.txt }) });
      else {
        const html = (await window.mammoth.convertToHtml({ arrayBuffer })).value;
        if (target === 'html') out.push({ name, ext: 'html', blob: new Blob([`<!DOCTYPE html><meta charset="utf-8"><title>${name}</title><body style="font-family:sans-serif;max-width:720px;margin:40px auto;line-height:1.5">${html}</body>`], { type: MIME.html }) });
        else out.push({ name, ext: 'pdf', blob: await htmlToPdf(html) });
      }
    }
  }
  progress(1, 'Saving');
  return out;
}

// Word to PDF, the basic way: headings, paragraphs and lists as text
async function htmlToPdf(html) {
  await script('vendor/jspdf.umd.min.js');
  const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 56;
  let y = M;
  const box = document.createElement('div');
  box.innerHTML = html;
  const blocks = box.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,td');
  for (const el of blocks) {
    const tag = el.tagName.toLowerCase();
    const size = { h1: 22, h2: 18, h3: 15, h4: 13, h5: 12, h6: 12 }[tag] || 11;
    doc.setFont('helvetica', tag.startsWith('h') ? 'bold' : 'normal');
    doc.setFontSize(size);
    const indent = tag === 'li' ? 14 : 0;
    const text = (tag === 'li' ? '• ' : '') + el.textContent.trim();
    if (!text.trim()) { y += size * 0.6; continue; }
    for (const line of doc.splitTextToSize(text, W - M * 2 - indent)) {
      if (y + size > H - M) { doc.addPage(); y = M; }
      doc.text(line, M + indent, y + size);
      y += size * 1.4;
    }
    y += tag.startsWith('h') ? size * 0.5 : size * 0.6;
  }
  return doc.output('blob');
}

// ---------- saving ----------
function save(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const cleanName = (s) => s.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'converted';
const size = (n) => n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1)} MB`;

// ---------- the page ----------
let picked = [], targets = [];
const show = (id) => ['step-pick', 'step-convert', 'step-work', 'step-done'].forEach((s) => ($(s).hidden = s !== id));
const error = (msg) => { $('error').hidden = !msg; $('error').textContent = msg || ''; };

function pick(list) {
  error('');
  picked = [...list];
  if (!picked.length) return;
  const t = targetsFor(picked);
  if (t.error) { error(t.error); return; }
  targets = t.list;
  $('files').innerHTML = picked.map((f) => `<li><span class="n"></span><span class="s">${size(f.size)}</span></li>`).join('');
  [...$('files').children].forEach((li, i) => (li.querySelector('.n').textContent = picked[i].name));
  $('target').innerHTML = targets.map(([v, label]) => `<option value="${v}">${label}</option>`).join('');
  $('target').dispatchEvent(new Event('change'));
  show('step-convert');
}
$('target').addEventListener('change', () => {
  const [v, , ext, note] = targets.find(([x]) => x === $('target').value);
  const k = kindOf(picked[0].name);
  $('note').hidden = !(note || targetsFor(picked).note);
  $('note').textContent = note || targetsFor(picked).note || '';
  const manyOut = (picked.length > 1 && v !== 'pdf-merge') || v === 'pdf-split' || ((v === 'jpg' || v === 'png') && k === 'pdf');
  $('ext').textContent = manyOut ? '.zip (if more than one file)' : '.' + ext;
  $('outname').value = v === 'pdf-merge' ? baseOf(picked[0].name) + '-merged' : picked.length > 1 ? 'converted' : baseOf(picked[0].name) + (v === 'pdf-compress' ? '-smaller' : '');
});

$('file').addEventListener('change', (e) => { pick(e.target.files); e.target.value = ''; });
['dragenter', 'dragover'].forEach((ev) => window.addEventListener(ev, (e) => { e.preventDefault(); $('drop').classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => window.addEventListener(ev, (e) => { e.preventDefault(); $('drop').classList.remove('over'); }));
window.addEventListener('drop', (e) => { if (e.dataTransfer?.files?.length) pick(e.dataTransfer.files); });
$('drop').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('file').click(); } });
$('reset').addEventListener('click', () => { picked = []; error(''); show('step-pick'); });
$('again').addEventListener('click', () => { picked = []; error(''); show('step-pick'); });

$('go').addEventListener('click', async () => {
  error('');
  const target = $('target').value;
  const chosen = cleanName($('outname').value);
  show('step-work');
  const setP = (p, text) => { $('bar-fill').style.width = Math.round(p * 100) + '%'; if (text) $('status').textContent = text; };
  setP(0, 'Starting…');
  try {
    const results = await convert(picked, target, setP);
    if (results.length === 1) {
      const r = results[0];
      save(r.blob, `${chosen}.${r.ext}`);
      $('done-msg').textContent = `Saved ${chosen}.${r.ext} (${size(r.blob.size)}) to your Downloads.` + (r.note ? ' ' + r.note : '');
    } else {
      const Z = await zip();
      const z = new Z();
      const used = new Set();
      for (const r of results) {
        let fn = `${r.name}.${r.ext}`, n = 2;
        while (used.has(fn)) fn = `${r.name}-${n++}.${r.ext}`;
        used.add(fn); z.file(fn, r.blob);
      }
      const blob = await z.generateAsync({ type: 'blob' });
      save(blob, `${chosen}.zip`);
      $('done-msg').textContent = `Saved ${results.length} files in ${chosen}.zip (${size(blob.size)}) to your Downloads.`;
    }
    show('step-done');
  } catch (e) {
    console.error(e);
    show('step-convert');
    error(e.message || 'Something went wrong with that file.');
  }
});

// works offline once opened (and lets it be installed as an app)
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js');

// ---------- install as an app on the computer ----------
const isPhone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent);
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); installPrompt = e;
  if (!installed && !isPhone) { $('install').hidden = false; $('install-btn').hidden = false; $('install-hint').textContent = 'Puts FFC in your Dock or Start menu. Works offline.'; }
});
$('install-btn').addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  const { outcome } = await installPrompt.userChoice;
  if (outcome === 'accepted') $('install').hidden = true;
  installPrompt = null;
});
window.addEventListener('appinstalled', () => ($('install').hidden = true));
// Safari on a Mac has no install prompt: point to its own menu instead
if (!installed && !isPhone && /Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Edg/.test(navigator.userAgent)) {
  $('install').hidden = false; $('install-btn').hidden = true;
  $('install-hint').textContent = 'To keep FFC in your Dock: File → Add to Dock.';
}

if (isPhone) { document.querySelector('.drop-big').textContent = 'Tap to choose files'; document.querySelector('.drop-small').hidden = true; }

// for testing
window.FFC = { convert, targetsFor };
