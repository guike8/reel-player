const { app, BrowserWindow, globalShortcut, ipcMain, Menu, net, protocol, session, WebContentsView } = require('electron');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { sites, allowedPage } = require('./sites.cjs');
const { pinOverlay } = require('./overlay.cjs');

const controlsURL = 'reel-player://app/';
const controlsHeight = 113;
const shortcutKey = 'Ctrl+Shift+R';
const world = 1024;
const playback = readFileSync(join(__dirname, 'playback.js'), 'utf8');
const webPreferences = { sandbox: true, contextIsolation: true, nodeIntegration: false };
const controlsFiles = new Map([
    ['/', 'controls.html'], ['/controls.css', 'controls.css'], ['/controls.js', 'controls.js'],
]);

protocol.registerSchemesAsPrivileged([{ scheme: 'reel-player', privileges: { standard: true, secure: true } }]);
if (process.platform === 'linux' && process.env.DISPLAY && !app.commandLine.hasSwitch('ozone-platform')) {
    app.commandLine.appendSwitch('ozone-platform', 'x11');
}

function createPlayer() {
    const window = new BrowserWindow({
        title: 'Reel Player', width: 480, height: 780, minWidth: 380, minHeight: 435,
        alwaysOnTop: true, show: false, backgroundColor: '#181a1f', autoHideMenuBar: true,
        webPreferences: { ...webPreferences, preload: join(__dirname, 'controls-preload.cjs') },
    });
    const web = new WebContentsView({ webPreferences: { ...webPreferences, partition: 'persist:reel-player-sites' } });
    const contents = web.webContents;
    window.contentView.addChildView(web);
    window.menuBarVisible = false;

    let site = sites.instagram;
    let automatic = false;
    let hotkey = false;
    let feedback = '';

    function publish(message = feedback) {
        feedback = message;
        if (window.isDestroyed() || contents.isDestroyed() || window.webContents.getURL() !== controlsURL) return;
        const url = contents.getURL();
        window.webContents.send('player:state', {
            host: allowedPage(site, url) ? new URL(url).hostname : '',
            feedback,
        });
    }

    function invokePlayback(code) {
        if (contents.isDestroyed() || !allowedPage(site, contents.getURL())) return Promise.resolve();
        const source = `if (!globalThis.reelPlayer) { ${playback}\n }\n${code}`;
        return contents.executeJavaScriptInIsolatedWorld(world, [{ code: source }]);
    }

    function syncPlayback() {
        if (window.isDestroyed() || contents.isDestroyed()) return;
        const visible = window.isVisible() && !window.isMinimized();
        contents.setAudioMuted(!visible);
        contents.setBackgroundThrottling(!visible);
        void invokePlayback(`globalThis.reelPlayer?.setVisible(${visible}); globalThis.reelPlayer?.setEnabled(${automatic && visible});`)
            .catch(() => {}); // A navigation can replace the target document during evaluation.
    }

    function load(url) {
        publish(`Loading ${site.title}…`);
        void contents.loadURL(url).catch(error => {
            if (error.code !== 'ERR_ABORTED' && !contents.isDestroyed()) publish('Page failed to load. Try Feed again.');
        });
    }

    async function nextClip() {
        try {
            const result = await invokePlayback('globalThis.reelPlayer?.next()');
            const messages = {
                moving: '', 'no-video': 'Start a clip on the feed first.',
                unavailable: 'No next clip found. Try scrolling the feed once.',
            };
            publish(messages[result] ?? 'Open the feed to advance.');
        } catch {
            publish('The feed is still loading.');
        }
    }

    function handleAction(event, action, value) {
        if (window.isDestroyed() || event.sender !== window.webContents || event.senderFrame?.url !== controlsURL) return;
        switch (action) {
            case 'site':
                if (typeof value === 'string' && Object.hasOwn(sites, value) && sites[value] !== site) {
                    site = sites[value];
                    load(site.feed);
                }
                break;
            case 'login': load(site.login); break;
            case 'feed': load(site.feed); break;
            case 'pin': if (typeof value === 'boolean') pinOverlay(window, value); break;
            case 'auto':
                if (typeof value === 'boolean') {
                    automatic = value;
                    syncPlayback();
                    publish(value ? 'Play a clip to start auto-advance.' : 'Auto-advance is off.');
                }
                break;
            case 'next': void nextClip(); break;
        }
    }

    function layout() {
        const [width, height] = window.getContentSize();
        web.setBounds({ x: 0, y: controlsHeight, width, height: Math.max(0, height - controlsHeight) });
    }

    function registerShortcut() {
        if (hotkey) return;
        try {
            hotkey = globalShortcut.register(shortcutKey, () => {
                if (window.isDestroyed()) return;
                if (window.isMinimized()) window.restore();
                else if (window.isVisible()) window.hide();
                else {
                    window.showInactive();
                    if (window.isAlwaysOnTop()) window.moveTop();
                }
            });
        } catch {
            hotkey = false;
        }
    }

    const blockUnknownNavigation = event => {
        if (!allowedPage(site, event.url)) {
            publish(`Use the ${site.title} sign-in page for your account.`);
            event.preventDefault();
        }
    };
    contents.on('will-navigate', blockUnknownNavigation);
    contents.on('will-redirect', event => {
        if (event.isMainFrame) blockUnknownNavigation(event);
    });
    contents.setWindowOpenHandler(({ url }) => {
        if (allowedPage(site, url)) setImmediate(() => {
            if (!contents.isDestroyed() && allowedPage(site, url)) load(url);
        });
        else publish(`Use the ${site.title} sign-in page for your account.`);
        return { action: 'deny' };
    });
    contents.on('did-finish-load', () => {
        syncPlayback();
        if (!feedback.includes('sign-in page')) publish(hotkey ? 'Ctrl+Shift+R shows or hides the player.' : 'Start a clip in the feed.');
    });
    contents.on('did-navigate-in-page', (_event, _url, mainFrame) => {
        if (mainFrame) {
            syncPlayback();
            publish();
        }
    });
    contents.on('render-process-gone', () => publish('The feed closed. Click Feed to reopen it.'));

    window.webContents.on('will-navigate', event => event.preventDefault());
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.on('resize', layout);
    for (const event of ['show', 'hide', 'minimize', 'restore']) window.on(event, syncPlayback);
    window.on('closed', () => {
        ipcMain.off('player:action', handleAction);
        if (hotkey) globalShortcut.unregister(shortcutKey);
        if (!contents.isDestroyed()) contents.close();
    });

    ipcMain.on('player:action', handleAction);
    window.once('ready-to-show', () => {
        layout();
        pinOverlay(window, true);
        registerShortcut();
        window.show();
        load(site.feed);
    });
    void window.loadURL(controlsURL);
}

app.whenReady().then(() => {
    protocol.handle('reel-player', request => {
        const url = new URL(request.url);
        const name = url.hostname === 'app' && controlsFiles.get(url.pathname);
        return name ? net.fetch(pathToFileURL(join(__dirname, name)).href) : new Response(null, { status: 404 });
    });
    const remote = session.fromPartition('persist:reel-player-sites');
    remote.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    remote.setPermissionCheckHandler(() => false);
    remote.on('will-download', (_event, item) => item.cancel());
    Menu.setApplicationMenu(Menu.buildFromTemplate([
        ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
        { role: 'editMenu' },
        { role: 'windowMenu' },
    ]));
    createPlayer();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createPlayer(); });
});

app.on('window-all-closed', () => app.quit());
