/**
 * F7: System Monitor with rolling history for charts
 */
'use strict';

const { EventEmitter } = require('events');
const os = require('os');

class SysMonitor extends EventEmitter {
  constructor() {
    super();
    this._interval  = null;
    this._bufferSize = 120; // 4 min at 2s
    this._samples   = [];
    this._lastIdle  = 0;
    this._lastTotal = 0;
  }

  start(intervalMs = 2000) {
    if (this._interval) return;
    this._interval = setInterval(() => this._collect(), intervalMs);
    this._collect(); // immediate first sample
  }

  stop() {
    if (this._interval) {
      clearInterval(this._interval);
      this._interval = null;
    }
  }

  async _collect() {
    const cpu      = await this._getCpu();
    const totalMem = os.totalmem();
    const freeMem  = os.freemem();
    const usedMem  = totalMem - freeMem;

    const sample = {
      timestamp:   Date.now(),
      cpu:         parseFloat(cpu.toFixed(1)),
      memUsedGB:   parseFloat((usedMem / (1024 ** 3)).toFixed(2)),
      memTotalGB:  parseFloat((totalMem / (1024 ** 3)).toFixed(2)),
      memPercent:  parseFloat(((usedMem / totalMem) * 100).toFixed(1)),
    };

    this._samples.push(sample);
    if (this._samples.length > this._bufferSize) this._samples.shift();
    this.emit('sample', sample);
  }

  _getCpu() {
    return new Promise((resolve) => {
      const cpus = os.cpus();
      let idle = 0, total = 0;
      for (const cpu of cpus) {
        for (const t of Object.values(cpu.times)) total += t;
        idle += cpu.times.idle;
      }
      const idleDiff  = idle  - this._lastIdle;
      const totalDiff = total - this._lastTotal;
      this._lastIdle  = idle;
      this._lastTotal = total;
      const usage = totalDiff === 0 ? 0 : (1 - idleDiff / totalDiff) * 100;
      resolve(Math.max(0, Math.min(100, usage)));
    });
  }

  getSamples(n = 60) {
    return n ? this._samples.slice(-n) : [...this._samples];
  }

  getLatest() {
    return this._samples.length ? this._samples[this._samples.length - 1] : null;
  }

  getStats() {
    if (!this._samples.length) return null;
    const cpuArr = this._samples.map(s => s.cpu);
    const memArr = this._samples.map(s => s.memPercent);
    return {
      cpuAvg: (cpuArr.reduce((a,b) => a+b, 0) / cpuArr.length).toFixed(1),
      cpuMax: Math.max(...cpuArr).toFixed(1),
      memAvg: (memArr.reduce((a,b) => a+b, 0) / memArr.length).toFixed(1),
      memMax: Math.max(...memArr).toFixed(1),
      latest: this.getLatest(),
    };
  }
}

module.exports = new SysMonitor();
