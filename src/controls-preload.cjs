const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('player', {
    act: (action, value) => ipcRenderer.send('player:action', action, value),
    onState: callback => ipcRenderer.on('player:state', (_event, state) => callback(state)),
});
