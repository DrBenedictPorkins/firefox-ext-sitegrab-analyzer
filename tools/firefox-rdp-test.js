#!/usr/bin/env node
/**
 * Firefox Remote Debugging Protocol - Test Script
 *
 * Tests connecting to Firefox RDP and listing addons/extensions
 *
 * Prerequisites:
 * 1. Start Firefox with: firefox -start-debugger-server 6000
 * 2. Or use web-ext: web-ext run --args="-start-debugger-server 6000"
 * 3. Set these prefs in about:config (or they may already be set):
 *    - devtools.debugger.remote-enabled: true
 *    - devtools.chrome.enabled: true
 *    - devtools.debugger.prompt-connection: false
 *
 * Usage: node firefox-rdp-test.js [port]
 */

const net = require('net');

const PORT = process.argv[2] || 6000;
const HOST = 'localhost';

class FirefoxRDP {
  constructor(host, port) {
    this.host = host;
    this.port = port;
    this.socket = null;
    this.buffer = '';
    this.pendingCallbacks = [];
    this.messageId = 0;
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.socket = net.createConnection({ host: this.host, port: this.port }, () => {
        console.log(`Connected to Firefox RDP at ${this.host}:${this.port}`);
        resolve();
      });

      this.socket.on('data', (data) => this.handleData(data));
      this.socket.on('error', (err) => {
        console.error('Connection error:', err.message);
        reject(err);
      });
      this.socket.on('close', () => {
        console.log('Connection closed');
      });
    });
  }

  handleData(data) {
    // Use Buffer for proper byte handling
    this.buffer += data.toString('utf8');

    // Parse length-prefixed JSON messages
    while (this.buffer.length > 0) {
      // Find the colon that separates length from content
      const match = this.buffer.match(/^(\d+):/);
      if (!match) break;

      const length = parseInt(match[1], 10);
      const prefixLen = match[0].length;

      if (isNaN(length)) {
        console.error('Invalid message length');
        this.buffer = '';
        break;
      }

      const messageStart = prefixLen;
      const totalNeeded = prefixLen + length;

      if (this.buffer.length < totalNeeded) break; // Wait for more data

      const jsonStr = this.buffer.substring(messageStart, messageStart + length);
      this.buffer = this.buffer.substring(totalNeeded);

      try {
        const message = JSON.parse(jsonStr);
        this.handleMessage(message);
      } catch (err) {
        // Debug: show what we're trying to parse
        console.error('Failed to parse message:', err.message);
        console.error('First 200 chars:', jsonStr.substring(0, 200));
        console.error('Last 50 chars:', jsonStr.substring(jsonStr.length - 50));
      }
    }
  }

  handleMessage(message) {
    // console.log('Received:', JSON.stringify(message, null, 2));

    if (this.pendingCallbacks.length > 0) {
      const callback = this.pendingCallbacks.shift();
      callback(message);
    }
  }

  send(message) {
    return new Promise((resolve) => {
      this.pendingCallbacks.push(resolve);
      const json = JSON.stringify(message);
      const packet = `${json.length}:${json}`;
      this.socket.write(packet);
    });
  }

  async listTabs() {
    return this.send({ to: 'root', type: 'listTabs' });
  }

  async listAddons() {
    return this.send({ to: 'root', type: 'listAddons' });
  }

  async getProcess() {
    return this.send({ to: 'root', type: 'getProcess' });
  }

  async getTarget(actorId) {
    return this.send({ to: actorId, type: 'getTarget' });
  }

  async attach(actorId) {
    return this.send({ to: actorId, type: 'attach' });
  }

  close() {
    if (this.socket) {
      this.socket.end();
    }
  }
}

async function main() {
  const rdp = new FirefoxRDP(HOST, PORT);

  try {
    await rdp.connect();

    // First response is usually server hello
    console.log('\n=== Server Hello ===');
    const hello = await rdp.listTabs();
    console.log('Hello:', JSON.stringify(hello, null, 2));

    // Try different commands to find extensions
    const commands = [
      { to: 'root', type: 'listAddons' },
      { to: 'root', type: 'getMainProcess' },
      { to: 'root', type: 'listProcesses' },
      { to: 'root', type: 'listServiceWorkerRegistrations' },
    ];

    for (const cmd of commands) {
      console.log(`\n=== ${cmd.type} ===`);
      try {
        const response = await rdp.send(cmd);
        const str = JSON.stringify(response, null, 2);
        console.log(str.substring(0, 3000));
        if (str.length > 3000) console.log('... (truncated)');
      } catch (e) {
        console.log('Error:', e.message);
      }
    }

  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    rdp.close();
  }
}

main();
