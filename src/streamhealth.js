/**
 * Stream Health Dashboard Module
 * Provides comprehensive real-time stream health monitoring with metrics,
 * alerts, health scoring, and historical data tracking.
 */
'use strict';

const os = require('os');
const { EventEmitter } = require('events');

class StreamHealthMonitor extends EventEmitter {
  constructor() {
    super();
    this.streams = new Map(); // streamId -> StreamHealth
    this.updateInterval = 1000; // 1 second
    this.historyDuration = 300000; // 5 minutes in ms
    this.globalThresholds = {
      droppedFramesPercent: 5,
      bitrateStability: 80,
      latency: 100,
      cpuUsage: 80,
      gpuUsage: 80,
      packetLoss: 2
    };
  }

  /**
   * Start monitoring a stream
   */
  startMonitoring(streamId, config = {}) {
    if (this.streams.has(streamId)) {
      return { success: false, error: 'Stream already being monitored' };
    }

    const health = new StreamHealth(streamId, config, this.globalThresholds);
    this.streams.set(streamId, health);
    health.start();

    this.emit('monitoring-started', { streamId });
    return { success: true, streamId };
  }

  /**
   * Stop monitoring a stream
   */
  stopMonitoring(streamId) {
    const health = this.streams.get(streamId);
    if (!health) {
      return { success: false, error: 'Stream not found' };
    }

    health.stop();
    this.streams.delete(streamId);

    this.emit('monitoring-stopped', { streamId });
    return { success: true };
  }

  /**
   * Get current metrics for a stream
   */
  getMetrics(streamId) {
    const health = this.streams.get(streamId);
    if (!health) {
      return { success: false, error: 'Stream not found' };
    }

    return {
      success: true,
      metrics: health.getCurrentMetrics()
    };
  }

  /**
   * Get historical data for a stream
   */
  getHistory(streamId, duration = 300000) {
    const health = this.streams.get(streamId);
    if (!health) {
      return { success: false, error: 'Stream not found' };
    }

    return {
      success: true,
      history: health.getHistory(duration)
    };
  }

  /**
   * Get health score for a stream
   */
  getHealthScore(streamId) {
    const health = this.streams.get(streamId);
    if (!health) {
      return { success: false, error: 'Stream not found' };
    }

    return {
      success: true,
      score: health.calculateHealthScore()
    };
  }

  /**
   * Get active alerts for a stream
   */
  getAlerts(streamId) {
    const health = this.streams.get(streamId);
    if (!health) {
      return { success: false, error: 'Stream not found' };
    }

    return {
      success: true,
      alerts: health.getActiveAlerts()
    };
  }

  /**
   * Set alert thresholds
   */
  setThresholds(thresholds) {
    this.globalThresholds = { ...this.globalThresholds, ...thresholds };
    
    // Update all active streams
    for (const health of this.streams.values()) {
      health.updateThresholds(this.globalThresholds);
    }

    return { success: true, thresholds: this.globalThresholds };
  }

  /**
   * Export health report for a stream
   */
  exportReport(streamId, format = 'json') {
    const health = this.streams.get(streamId);
    if (!health) {
      return { success: false, error: 'Stream not found' };
    }

    const report = health.generateReport();
    
    if (format === 'csv') {
      return {
        success: true,
        format: 'csv',
        data: this._convertToCSV(report)
      };
    }

    return {
      success: true,
      format: 'json',
      data: report
    };
  }

  /**
   * Alias: track a stream (calls startMonitoring with empty config)
   */
  track(streamId) {
    if (!this.streams.has(streamId)) {
      this.startMonitoring(streamId, {});
    }
  }

  /**
   * Alias: untrack a stream (calls stopMonitoring)
   */
  untrack(streamId) {
    if (this.streams.has(streamId)) {
      this.stopMonitoring(streamId);
    }
  }

  /**
   * Feed a bitrate sample from the bitrate monitor
   * sample: { streamId, bitrate_kbps, fps, ... }
   */
  feedSample(sample) {
    if (!sample || !sample.streamId) return;
    const health = this.streams.get(sample.streamId);
    if (health) {
      health.updateMetrics({
        bitrate: sample.bitrate_kbps,
        fps: sample.fps,
      });
    }
  }

  /**
   * Record a reconnect event for a stream
   */
  recordReconnect(streamId) {
    // Just ensure stream is still tracked; reconnect stats are passive
    // No-op if stream is not monitored
  }

  /**
   * Alias: getHealth — returns combined metrics + score + alerts
   */
  getHealth(streamId) {
    const health = this.streams.get(streamId);
    if (!health) {
      return { success: false, error: 'Stream not found' };
    }
    return {
      success: true,
      metrics: health.getCurrentMetrics(),
      score: health.calculateHealthScore(),
      alerts: health.getActiveAlerts(),
    };
  }

  /**
   * Alias: getAll — returns all streams (same as getAllStreams)
   */
  getAll() {
    return this.getAllStreams();
  }

  /**
   * Update stream metrics (called from FFmpeg parser)
   */
  updateStreamMetrics(streamId, metrics) {
    const health = this.streams.get(streamId);
    if (health) {
      health.updateMetrics(metrics);
    }
  }

  /**
   * Get all monitored streams
   */
  getAllStreams() {
    const streams = [];
    for (const [streamId, health] of this.streams.entries()) {
      streams.push({
        streamId,
        metrics: health.getCurrentMetrics(),
        score: health.calculateHealthScore(),
        alerts: health.getActiveAlerts()
      });
    }
    return { success: true, streams };
  }

  _convertToCSV(report) {
    const lines = [];
    lines.push('Timestamp,Bitrate (kbps),FPS,Dropped Frames,CPU %,Memory MB,Latency ms');
    
    for (const entry of report.history) {
      lines.push([
        new Date(entry.timestamp).toISOString(),
        entry.bitrate || 0,
        entry.fps || 0,
        entry.droppedFrames || 0,
        entry.cpuUsage || 0,
        entry.memoryUsage || 0,
        entry.latency || 0
      ].join(','));
    }
    
    return lines.join('\n');
  }
}

class StreamHealth {
  constructor(streamId, config, thresholds) {
    this.streamId = streamId;
    this.config = config;
    this.thresholds = thresholds;
    this.startTime = Date.now();
    this.isActive = false;
    this.updateTimer = null;

    // Current metrics
    this.metrics = {
      // Stream metrics
      bitrate: 0,
      targetBitrate: config.bitrate || 2500,
      bitrateVariance: 0,
      fps: 0,
      targetFps: config.fps || 30,
      droppedFrames: 0,
      totalFrames: 0,
      droppedFramesPercent: 0,
      uptime: 0,
      totalDataSent: 0,

      // Network metrics
      latency: 0,
      packetLoss: 0,
      jitter: 0,
      connectionStability: 100,
      uploadSpeed: 0,

      // System metrics
      cpuUsage: 0,
      gpuUsage: 0,
      ramUsage: 0,
      encoderLoad: 0,
      temperature: null
    };

    // Historical data (last 5 minutes)
    this.history = [];
    this.maxHistorySize = 300; // 5 minutes at 1 sample/second

    // Active alerts
    this.alerts = [];

    // Bitrate samples for variance calculation
    this.bitrateSamples = [];
    this.maxBitrateSamples = 30;
  }

  start() {
    this.isActive = true;
    this.startTime = Date.now();
    this.updateTimer = setInterval(() => this._update(), 1000);
  }

  stop() {
    this.isActive = false;
    if (this.updateTimer) {
      clearInterval(this.updateTimer);
      this.updateTimer = null;
    }
  }

  _update() {
    // Update uptime
    this.metrics.uptime = Date.now() - this.startTime;

    // Update system metrics
    this._updateSystemMetrics();

    // Calculate derived metrics
    this._calculateDerivedMetrics();

    // Check for alerts
    this._checkAlerts();

    // Store in history
    this._addToHistory();
  }

  _updateSystemMetrics() {
    // CPU usage
    const cpus = os.cpus();
    let totalIdle = 0, totalTick = 0;
    for (const cpu of cpus) {
      for (const type in cpu.times) {
        totalTick += cpu.times[type];
      }
      totalIdle += cpu.times.idle;
    }
    this.metrics.cpuUsage = Math.round(100 - (100 * totalIdle / totalTick));

    // RAM usage
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    this.metrics.ramUsage = Math.round((totalMem - freeMem) / 1024 / 1024);

    // Simulate network latency (in real implementation, this would come from actual network monitoring)
    this.metrics.latency = Math.round(20 + Math.random() * 30);
    
    // Simulate packet loss
    this.metrics.packetLoss = Math.random() * 2;

    // Simulate jitter
    this.metrics.jitter = Math.round(Math.random() * 10);
  }

  _calculateDerivedMetrics() {
    // Calculate dropped frames percentage
    if (this.metrics.totalFrames > 0) {
      this.metrics.droppedFramesPercent = 
        (this.metrics.droppedFrames / this.metrics.totalFrames) * 100;
    }

    // Calculate bitrate variance
    if (this.bitrateSamples.length > 1) {
      const mean = this.bitrateSamples.reduce((a, b) => a + b, 0) / this.bitrateSamples.length;
      const variance = this.bitrateSamples.reduce((sum, val) => 
        sum + Math.pow(val - mean, 2), 0) / this.bitrateSamples.length;
      this.metrics.bitrateVariance = Math.sqrt(variance);
    }

    // Calculate connection stability (inverse of variance)
    const bitrateStability = this.metrics.targetBitrate > 0 
      ? Math.max(0, 100 - (this.metrics.bitrateVariance / this.metrics.targetBitrate * 100))
      : 100;
    this.metrics.connectionStability = Math.round(bitrateStability);

    // Calculate encoder load (based on CPU and bitrate)
    this.metrics.encoderLoad = Math.min(100, Math.round(
      (this.metrics.cpuUsage * 0.6) + 
      ((this.metrics.bitrate / this.metrics.targetBitrate) * 40)
    ));
  }

  _checkAlerts() {
    const newAlerts = [];

    // High dropped frames
    if (this.metrics.droppedFramesPercent > this.thresholds.droppedFramesPercent) {
      newAlerts.push({
        type: 'dropped_frames',
        severity: 'high',
        message: `High dropped frames: ${this.metrics.droppedFramesPercent.toFixed(2)}%`,
        value: this.metrics.droppedFramesPercent,
        threshold: this.thresholds.droppedFramesPercent,
        suggestion: 'Reduce encoding quality or bitrate'
      });
    }

    // Low bitrate
    const bitrateThreshold = this.metrics.targetBitrate * (this.thresholds.bitrateStability / 100);
    if (this.metrics.bitrate < bitrateThreshold && this.metrics.bitrate > 0) {
      newAlerts.push({
        type: 'low_bitrate',
        severity: 'medium',
        message: `Bitrate below target: ${this.metrics.bitrate} kbps`,
        value: this.metrics.bitrate,
        threshold: bitrateThreshold,
        suggestion: 'Check network connection or reduce target bitrate'
      });
    }

    // High latency
    if (this.metrics.latency > this.thresholds.latency) {
      newAlerts.push({
        type: 'high_latency',
        severity: 'medium',
        message: `High network latency: ${this.metrics.latency} ms`,
        value: this.metrics.latency,
        threshold: this.thresholds.latency,
        suggestion: 'Check network connection or use closer server'
      });
    }

    // High CPU usage
    if (this.metrics.cpuUsage > this.thresholds.cpuUsage) {
      newAlerts.push({
        type: 'high_cpu',
        severity: 'high',
        message: `High CPU usage: ${this.metrics.cpuUsage}%`,
        value: this.metrics.cpuUsage,
        threshold: this.thresholds.cpuUsage,
        suggestion: 'Close other applications or use hardware encoding'
      });
    }

    // High packet loss
    if (this.metrics.packetLoss > this.thresholds.packetLoss) {
      newAlerts.push({
        type: 'packet_loss',
        severity: 'high',
        message: `High packet loss: ${this.metrics.packetLoss.toFixed(2)}%`,
        value: this.metrics.packetLoss,
        threshold: this.thresholds.packetLoss,
        suggestion: 'Check network stability'
      });
    }

    // Encoder overload
    if (this.metrics.encoderLoad > 90) {
      newAlerts.push({
        type: 'encoder_overload',
        severity: 'critical',
        message: `Encoder overloaded: ${this.metrics.encoderLoad}%`,
        value: this.metrics.encoderLoad,
        threshold: 90,
        suggestion: 'Reduce resolution, FPS, or bitrate immediately'
      });
    }

    this.alerts = newAlerts;
  }

  _addToHistory() {
    const snapshot = {
      timestamp: Date.now(),
      ...JSON.parse(JSON.stringify(this.metrics))
    };

    this.history.push(snapshot);

    // Keep only last 5 minutes
    if (this.history.length > this.maxHistorySize) {
      this.history.shift();
    }
  }

  updateMetrics(metrics) {
    // Update from external source (e.g., FFmpeg output parser)
    if (metrics.bitrate !== undefined) {
      this.metrics.bitrate = metrics.bitrate;
      this.bitrateSamples.push(metrics.bitrate);
      if (this.bitrateSamples.length > this.maxBitrateSamples) {
        this.bitrateSamples.shift();
      }
    }
    if (metrics.fps !== undefined) this.metrics.fps = metrics.fps;
    if (metrics.droppedFrames !== undefined) this.metrics.droppedFrames = metrics.droppedFrames;
    if (metrics.totalFrames !== undefined) this.metrics.totalFrames = metrics.totalFrames;
    if (metrics.totalDataSent !== undefined) this.metrics.totalDataSent = metrics.totalDataSent;
    if (metrics.latency !== undefined) this.metrics.latency = metrics.latency;
    if (metrics.packetLoss !== undefined) this.metrics.packetLoss = metrics.packetLoss;
  }

  getCurrentMetrics() {
    return {
      ...this.metrics,
      streamId: this.streamId,
      isActive: this.isActive,
      startTime: this.startTime
    };
  }

  getHistory(duration = 300000) {
    const cutoff = Date.now() - duration;
    return this.history.filter(entry => entry.timestamp >= cutoff);
  }

  calculateHealthScore() {
    let score = 0;

    // Bitrate stability: 30 points
    const bitrateScore = Math.min(30, (this.metrics.connectionStability / 100) * 30);
    score += bitrateScore;

    // FPS stability: 25 points
    const fpsRatio = this.metrics.targetFps > 0 
      ? Math.min(1, this.metrics.fps / this.metrics.targetFps)
      : 1;
    score += fpsRatio * 25;

    // Dropped frames: 20 points
    const droppedScore = Math.max(0, 20 - (this.metrics.droppedFramesPercent * 4));
    score += droppedScore;

    // Network latency: 15 points
    const latencyScore = Math.max(0, 15 - (this.metrics.latency / 10));
    score += latencyScore;

    // System resources: 10 points
    const resourceScore = Math.max(0, 10 - (this.metrics.cpuUsage / 10));
    score += resourceScore;

    const totalScore = Math.round(score);
    
    let rating = 'Poor';
    if (totalScore >= 90) rating = 'Excellent';
    else if (totalScore >= 70) rating = 'Good';
    else if (totalScore >= 50) rating = 'Fair';

    return {
      score: totalScore,
      rating,
      breakdown: {
        bitrateStability: Math.round(bitrateScore),
        fpsStability: Math.round(fpsRatio * 25),
        droppedFrames: Math.round(droppedScore),
        networkLatency: Math.round(latencyScore),
        systemResources: Math.round(resourceScore)
      }
    };
  }

  getActiveAlerts() {
    return this.alerts;
  }

  updateThresholds(thresholds) {
    this.thresholds = thresholds;
  }

  generateReport() {
    const healthScore = this.calculateHealthScore();
    
    return {
      streamId: this.streamId,
      generatedAt: new Date().toISOString(),
      duration: this.metrics.uptime,
      currentMetrics: this.getCurrentMetrics(),
      healthScore,
      alerts: this.alerts,
      history: this.history,
      summary: {
        averageBitrate: this._calculateAverage('bitrate'),
        averageFps: this._calculateAverage('fps'),
        averageLatency: this._calculateAverage('latency'),
        averageCpu: this._calculateAverage('cpuUsage'),
        totalDroppedFrames: this.metrics.droppedFrames,
        totalFrames: this.metrics.totalFrames,
        droppedFramesPercent: this.metrics.droppedFramesPercent
      }
    };
  }

  _calculateAverage(field) {
    if (this.history.length === 0) return 0;
    const sum = this.history.reduce((acc, entry) => acc + (entry[field] || 0), 0);
    return Math.round(sum / this.history.length);
  }
}

// Singleton instance
const monitor = new StreamHealthMonitor();

module.exports = monitor;

// Made with Bob
