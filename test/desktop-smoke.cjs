const { app, BrowserWindow, session, WebContentsView } = require('electron');
const assert = require('node:assert/strict');
const { mkdtempSync, readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pinOverlay } = require('../src/overlay.cjs');

app.setPath('userData', mkdtempSync(join(tmpdir(), 'reel-player-smoke-')));
const source = readFileSync(join(__dirname, '../src/playback.js'), 'utf8');
const fixture = `<!doctype html><video width="300" height="420"></video>
    <button aria-label="Next reel" onclick="this.dataset.clicked = 'yes'">Next</button>`;
const fail = setTimeout(() => { console.error('Electron fixture timed out'); app.exit(1); }, 20000);

app.whenReady().then(async () => {
    const testSession = session.fromPartition('fixture');
    testSession.protocol.handle('https', () => new Response(fixture, { headers: { 'Content-Type': 'text/html' } }));
    const window = new BrowserWindow({ show: false, width: 480, height: 680 });
    pinOverlay(window, true);
    assert.equal(window.isAlwaysOnTop(), true);
    if (process.platform === 'darwin') assert.equal(window.isVisibleOnAllWorkspaces(), true);
    pinOverlay(window, false);
    assert.equal(window.isAlwaysOnTop(), false);
    if (process.platform === 'darwin') assert.equal(window.isVisibleOnAllWorkspaces(), false);
    const view = new WebContentsView({ webPreferences: {
        session: testSession, contextIsolation: true, nodeIntegration: false, sandbox: true,
    } });
    window.contentView.addChildView(view);
    view.setBounds({ x: 0, y: 0, width: 480, height: 640 });
    const contents = view.webContents;
    await contents.loadURL('https://www.instagram.com/reels/');
    const result = await contents.executeJavaScriptInIsolatedWorld(1024, [{ code: `${source}\nreelPlayer.next()` }]);
    assert.equal(result, 'moving');
    const page = await contents.executeJavaScript(`[
        typeof globalThis.reelPlayer, typeof globalThis.require, document.querySelector('button').dataset.clicked
    ]`);
    assert.deepEqual(page, ['undefined', 'undefined', 'yes']);
    console.log('Electron fixture passed in a sandboxed, isolated WebContentsView.');
    contents.close();
    window.destroy();
    clearTimeout(fail);
    app.exit(0);
}).catch(error => {
    console.error(error);
    app.exit(1);
});
