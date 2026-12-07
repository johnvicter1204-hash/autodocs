const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

app.setPath('userData', path.join(app.getPath('appData'), 'AutoDocs'));

let win = null;
let watchers = [];
const seen = new Map();
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function loadSettings() {
  try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch (e) { return {}; }
}
function saveSettings(s) {
  try { fs.mkdirSync(path.dirname(settingsFile()), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(s, null, 2)); } catch (e) {}
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) { app.quit(); }
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

const SHELL_VERSION = 2;
const UPDATE_URL = process.env.AUTODOCS_UPDATE_URL || '';
const UI_MARK = '<!--AUTODOCS-UI-->';

function uiDir() { return path.join(app.getPath('userData'), 'ui'); }
function bundledBuild() { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'ui-version.json'), 'utf8')).build || 0; } catch (e) { return 0; } }
function cachedBuild() { try { return JSON.parse(fs.readFileSync(path.join(uiDir(), 'version.json'), 'utf8')).build || 0; } catch (e) { return 0; } }

function prepareUiDir() {
  const dir = uiDir();
  fs.mkdirSync(path.join(dir, 'vendor'), { recursive: true });
  for (const f of ['pdf.min.js', 'pdf.worker.min.js']) {
    const dst = path.join(dir, 'vendor', f);
    try { if (!fs.existsSync(dst)) fs.writeFileSync(dst, fs.readFileSync(path.join(__dirname, 'vendor', f))); } catch (e) {}
  }
  if (cachedBuild() < bundledBuild()) {
    try {
      fs.writeFileSync(path.join(dir, 'index.html'), fs.readFileSync(path.join(__dirname, 'index.html')));
      fs.writeFileSync(path.join(dir, 'version.json'), JSON.stringify({ build: bundledBuild() }));
    } catch (e) {}
  }
}

async function fetchUpdate(timeoutMs) {
  if (!UPDATE_URL) return { ok: false };
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    const res = await fetch(UPDATE_URL + '?shell=' + SHELL_VERSION + '&have=' + cachedBuild(), { signal: ctl.signal, cache: 'no-store' });
    clearTimeout(t);
    if (!res.ok) return { ok: false };
    const j = await res.json();
    const build = Number(j.build) || 0;
    if ((Number(j.minShell) || 0) > SHELL_VERSION) return { ok: true, updated: false, needInstall: true, build };
    if (build <= cachedBuild()) return { ok: true, updated: false, build };
    if (typeof j.html !== 'string' || j.html.length < 10000 || !j.html.includes(UI_MARK)) return { ok: false };
    const dir = uiDir();
    fs.writeFileSync(path.join(dir, 'index.next.html'), j.html);
    fs.renameSync(path.join(dir, 'index.next.html'), path.join(dir, 'index.html'));
    fs.writeFileSync(path.join(dir, 'version.json'), JSON.stringify({ build, note: j.note || '' }));
    return { ok: true, updated: true, build, note: j.note || '' };
  } catch (e) { return { ok: false }; }
}

function uiEntry() {
  const p = path.join(uiDir(), 'index.html');
  return fs.existsSync(p) ? p : path.join(__dirname, 'index.html');
}

function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 880, minWidth: 1000, minHeight: 680,
    backgroundColor: '#0e1328',
    title: 'AutoDocs 서류정리',
    icon: path.join(__dirname, 'icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#141a33', symbolColor: '#e6e9f2', height: 60 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false }
  });
  win.setMenuBarVisibility(false);
  win.loadFile(uiEntry());
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', e => e.preventDefault());
}

app.whenReady().then(async () => {
  prepareUiDir();
  await fetchUpdate(4000);
  createWindow();
  const s = loadSettings();
  if (s.watchOn && Array.isArray(s.watchDirs)) startWatch(s.watchDirs);
  setInterval(async () => {
    const r = await fetchUpdate(15000);
    if (r.updated && win) win.webContents.send('update-ready', r);
  }, 3 * 60 * 60 * 1000);
});
app.on('window-all-closed', () => app.quit());

let ocrService = null, ocrInit = null, ocrChain = Promise.resolve();
function modelDir() {
  const p = path.join(process.resourcesPath || '', 'models');
  return fs.existsSync(p) ? p : path.join(__dirname, 'models');
}
async function getOcr() {
  if (ocrService) return ocrService;
  if (!ocrInit) ocrInit = (async () => {
    const { PaddleOcrService } = await import('ppu-paddle-ocr');
    const d = modelDir();
    const ab = f => { const b = fs.readFileSync(path.join(d, f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
    const svc = new PaddleOcrService({ model: { detection: ab('PP-OCRv5_mobile_det_infer.onnx'), recognition: ab('korean_PP-OCRv5_mobile_rec_infer.onnx'), charactersDictionary: ab('ppocrv5_korean_dict.txt') } });
    await svc.initialize();
    ocrService = svc;
    return svc;
  })();
  try { return await ocrInit; } catch (e) { ocrInit = null; throw e; }
}
ipcMain.handle('ocr:run', (e, bytes) => {
  const job = ocrChain.then(async () => {
    const svc = await getOcr();
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const ab = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    const r = await svc.recognize(ab, { flatten: true });
    return (r && (r.text || '')) || '';
  });
  ocrChain = job.catch(() => {});
  return job;
});

ipcMain.handle('app:info', () => ({ shell: SHELL_VERSION, build: cachedBuild(), version: app.getVersion() }));
ipcMain.handle('update:check', async () => fetchUpdate(15000));
ipcMain.handle('app:reload', () => { if (win) win.loadFile(uiEntry()); return true; });

const DOC_EXT = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tif', '.tiff', '.hwp', '.hwpx', '.doc', '.docx', '.xls', '.xlsx'];

function stableThenSend(full) {
  if (seen.has(full)) return;
  seen.set(full, Date.now());
  let last = -1, tries = 0;
  const tick = () => {
    tries++;
    fs.stat(full, (err, st) => {
      if (err || !st.isFile()) { seen.delete(full); return; }
      if (st.size > 0 && st.size === last) {
        if (win) win.webContents.send('watch-file', full);
        setTimeout(() => seen.delete(full), 10000);
        return;
      }
      last = st.size;
      if (tries < 60) setTimeout(tick, 1000); else seen.delete(full);
    });
  };
  setTimeout(tick, 800);
}

function startWatch(dirs) {
  stopWatch();
  let ok = 0;
  for (const dir of (dirs || [])) {
    try {
      const w = fs.watch(dir, { persistent: true }, (ev, name) => {
        if (!name) return;
        const ext = path.extname(name).toLowerCase();
        if (!DOC_EXT.includes(ext)) return;
        if (name.startsWith('~$') || name.startsWith('.')) return;
        stableThenSend(path.join(dir, name));
      });
      watchers.push(w); ok++;
    } catch (e) {}
  }
  return ok;
}
function stopWatch() { for (const w of watchers) { try { w.close(); } catch (e) {} } watchers = []; }

function cleanName(s) { return String(s || '').replace(/[\\/:*?"<>|]/g, '').replace(/\s+$/,'').trim(); }

function uniquePath(dir, name) {
  const ext = path.extname(name), base = name.slice(0, name.length - ext.length);
  let p = path.join(dir, name), i = 2;
  while (fs.existsSync(p)) { p = path.join(dir, `${base}(${i})${ext}`); i++; }
  return p;
}

ipcMain.handle('settings:get', () => loadSettings());
ipcMain.handle('settings:set', (e, patch) => { const s = Object.assign(loadSettings(), patch || {}); saveSettings(s); return s; });

ipcMain.handle('folder:pick', async (e, title) => {
  const r = await dialog.showOpenDialog(win, { title: title || '폴더 선택', properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths.length) return null;
  return r.filePaths[0];
});

ipcMain.handle('folder:defaults', () => {
  const out = { downloads: app.getPath('downloads'), desktop: app.getPath('desktop'), root: '' };
  return out;
});

ipcMain.handle('root:dirs', async (e, root) => {
  try { return (await fs.promises.readdir(root, { withFileTypes: true })).filter(d => d.isDirectory()).map(d => d.name); } catch (x) { return []; }
});

ipcMain.handle('root:loose', async (e, root) => {
  try {
    const list = await fs.promises.readdir(root, { withFileTypes: true });
    return list.filter(d => d.isFile() && !d.name.startsWith('~$') && !d.name.startsWith('.') && DOC_EXT.includes(path.extname(d.name).toLowerCase())).map(d => path.join(root, d.name));
  } catch (x) { return []; }
});

ipcMain.handle('file:moveInto', async (e, o) => {
  const dir = path.join(o.root, cleanName(o.folder));
  await fs.promises.mkdir(dir, { recursive: true });
  const dest = uniquePath(dir, path.basename(o.src));
  try { await fs.promises.rename(o.src, dest); }
  catch (err) { await fs.promises.copyFile(o.src, dest); await fs.promises.unlink(o.src).catch(() => {}); }
  return dest;
});

ipcMain.handle('file:read', async (e, p) => {
  const buf = await fs.promises.readFile(p);
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
});

ipcMain.handle('file:exists', (e, p) => { try { return fs.existsSync(p); } catch (x) { return false; } });

ipcMain.handle('file:save', async (e, o) => {
  const root = o.root;
  if (!root || !fs.existsSync(root)) throw new Error('저장 폴더가 없습니다');
  const dir = path.join(root, cleanName(o.folder) || '이름없음');
  await fs.promises.mkdir(dir, { recursive: true });
  const dest = uniquePath(dir, cleanName(o.name) || 'file');
  if (o.src && fs.existsSync(o.src)) {
    if (path.resolve(o.src) === path.resolve(dest)) return dest;
    if (o.move) {
      try { await fs.promises.rename(o.src, dest); }
      catch (err) { await fs.promises.copyFile(o.src, dest); await fs.promises.unlink(o.src).catch(() => {}); }
    } else {
      await fs.promises.copyFile(o.src, dest);
    }
  } else if (o.data) {
    await fs.promises.writeFile(dest, Buffer.from(o.data));
  } else {
    throw new Error('원본 파일을 찾을 수 없습니다');
  }
  return dest;
});

ipcMain.handle('shell:open', (e, p) => shell.openPath(p));
ipcMain.handle('shell:show', (e, p) => { shell.showItemInFolder(p); return true; });

ipcMain.handle('watch:start', (e, dirs) => startWatch(dirs));
ipcMain.handle('watch:stop', () => { stopWatch(); return true; });

ipcMain.handle('watch:scan', async (e, dir) => {
  try {
    const names = await fs.promises.readdir(dir);
    const out = [];
    for (const n of names) {
      const ext = path.extname(n).toLowerCase();
      if (!DOC_EXT.includes(ext) || n.startsWith('~$')) continue;
      const full = path.join(dir, n);
      const st = await fs.promises.stat(full).catch(() => null);
      if (st && st.isFile()) out.push({ path: full, mtime: st.mtimeMs });
    }
    return out;
  } catch (x) { return []; }
});
