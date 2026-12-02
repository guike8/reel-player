function pinOverlay(window, pinned) {
    if (process.platform === 'darwin') {
        window.setVisibleOnAllWorkspaces(pinned, { visibleOnFullScreen: pinned });
        window.setAlwaysOnTop(pinned, pinned ? 'pop-up-menu' : 'normal');
    } else {
        window.setAlwaysOnTop(pinned);
    }
}

module.exports = { pinOverlay };
