'use strict';
const { ipcMain, MessageChannelMain } = require('electron');

/**
 * MessagePort IPC for high-frequency data (bitrate samples, chat messages).
 * Avoids serialization overhead of ipcMain.handle for bulk data.
 */
class PortChannel {
  constructor() {
    this.ports = new Map(); // channelName -> port1
  }

  init(mainWindow) {
    ipcMain.handle('port-channel-create', (e, channelName) => {
      const { port1, port2 } = new MessageChannelMain();
      this.ports.set(channelName, port1);
      mainWindow.webContents.postMessage('port-channel-ready', channelName, [port2]);
      return true;
    });
  }

  send(channelName, data) {
    const port = this.ports.get(channelName);
    if (port) port.postMessage(data);
  }

  close(channelName) {
    const port = this.ports.get(channelName);
    if (port) { port.close(); this.ports.delete(channelName); }
  }

  closeAll() {
    for (const [name, port] of this.ports) { port.close(); }
    this.ports.clear();
  }
}

module.exports = new PortChannel();
