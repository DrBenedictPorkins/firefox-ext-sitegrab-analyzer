#!/usr/bin/env node
/**
 * Firefox Extension Debugger - Minimal RDP client
 *
 * Evaluates JS in extension background script context
 *
 * Usage: node ff-eval.js [port] [javascript]
 * Example: node ff-eval.js 6000 "state.queue"
 */

const net = require('net');

const PORT = parseInt(process.argv[2]) || 6000;
const JS_CODE = process.argv[3] || 'Object.keys(this)';

class RDP {
  constructor(port) {
    this.port = port;
    this.buffer = '';
    this.resolvers = [];
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.socket = net.createConnection({ port: this.port }, resolve);
      this.socket.on('data', d => this.onData(d));
      this.socket.on('error', reject);
    });
  }

  onData(data) {
    this.buffer += data.toString();
    while (true) {
      const match = this.buffer.match(/^(\d+):/);
      if (!match) break;
      const len = parseInt(match[1]);
      const start = match[0].length;
      if (this.buffer.length < start + len) break;
      const json = this.buffer.slice(start, start + len);
      this.buffer = this.buffer.slice(start + len);
      try {
        const msg = JSON.parse(json);
        if (this.resolvers.length) this.resolvers.shift()(msg);
      } catch (e) { }
    }
  }

  send(msg) {
    return new Promise(resolve => {
      this.resolvers.push(resolve);
      const json = JSON.stringify(msg);
      this.socket.write(`${json.length}:${json}`);
    });
  }

  close() { this.socket.end(); }
}

async function main() {
  const rdp = new RDP(PORT);
  await rdp.connect();

  // 1. Get server hello
  const hello = await rdp.send({ to: 'root', type: 'listTabs' });
  console.log('Connected to Firefox');

  // 2. List addons
  const addons = await rdp.send({ to: 'root', type: 'listAddons' });

  if (addons.addons && addons.addons.length > 0) {
    console.log('\nExtensions found:');
    for (const addon of addons.addons) {
      console.log(`  - ${addon.name} (${addon.id})`);
      console.log(`    Actor: ${addon.actor}`);
    }

    // 3. Get target for first addon
    const target = await rdp.send({ to: addons.addons[0].actor, type: 'getTarget' });
    console.log('\nTarget:', JSON.stringify(target, null, 2).substring(0, 500));

    if (target.target?.consoleActor) {
      // 4. Evaluate JS
      console.log(`\nEvaluating: ${JS_CODE}`);
      const result = await rdp.send({
        to: target.target.consoleActor,
        type: 'evaluateJSAsync',
        text: JS_CODE
      });
      console.log('Result:', JSON.stringify(result, null, 2));
    }
  } else {
    // Fallback: list processes and try parent process
    console.log('\nNo addons in response. Trying processes...');
    const procs = await rdp.send({ to: 'root', type: 'listProcesses' });
    console.log('Processes:', procs.processes?.length);

    // Get parent process target
    const parent = procs.processes?.find(p => p.isParent);
    if (parent) {
      const target = await rdp.send({ to: parent.actor, type: 'getTarget' });
      console.log('Parent process consoleActor:', target.process?.consoleActor);

      if (target.process?.consoleActor) {
        console.log(`\nEvaluating in browser context: ${JS_CODE}`);
        const result = await rdp.send({
          to: target.process.consoleActor,
          type: 'evaluateJSAsync',
          text: JS_CODE
        });
        console.log('Result:', JSON.stringify(result, null, 2));
      }
    }
  }

  rdp.close();
}

main().catch(e => { console.error(e); process.exit(1); });
