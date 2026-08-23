/**
 * Quality Presets Module
 * Provides predefined stream quality configurations and recommendations
 */

const os = require('os');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

class QualityPresets {
    constructor() {
        this.presets = this.initializePresets();
        this.platformPresets = this.initializePlatformPresets();
    }

    /**
     * Initialize quality presets
     */
    initializePresets() {
        return {
            low: {
                name: 'Low',
                key: 'low',
                resolution: { width: 854, height: 480 },
                bitrate: 1500,
                fps: 30,
                encoder: 'libx264',
                encoderPreset: 'fast',
                audioBitrate: 96,
                audioSampleRate: 44100,
                keyframeInterval: 2,
                bufferSize: 3000,
                useCase: 'quality.preset.low.usecase',
                description: 'quality.preset.low.description',
                minUploadSpeed: 2.5, // Mbps
                recommendedCPU: 2,
                recommendedRAM: 4
            },
            medium: {
                name: 'Medium',
                key: 'medium',
                resolution: { width: 1280, height: 720 },
                bitrate: 3000,
                fps: 30,
                encoder: 'libx264',
                encoderPreset: 'medium',
                audioBitrate: 128,
                audioSampleRate: 44100,
                keyframeInterval: 2,
                bufferSize: 6000,
                useCase: 'quality.preset.medium.usecase',
                description: 'quality.preset.medium.description',
                minUploadSpeed: 5,
                recommendedCPU: 4,
                recommendedRAM: 8
            },
            high: {
                name: 'High',
                key: 'high',
                resolution: { width: 1920, height: 1080 },
                bitrate: 6000,
                fps: 60,
                encoder: 'libx264',
                encoderPreset: 'slow',
                audioBitrate: 160,
                audioSampleRate: 48000,
                keyframeInterval: 2,
                bufferSize: 12000,
                useCase: 'quality.preset.high.usecase',
                description: 'quality.preset.high.description',
                minUploadSpeed: 10,
                recommendedCPU: 6,
                recommendedRAM: 16,
                alternativeEncoder: 'h264_nvenc'
            },
            ultra: {
                name: 'Ultra',
                key: 'ultra',
                resolution: { width: 1920, height: 1080 },
                bitrate: 9000,
                fps: 60,
                encoder: 'h264_nvenc',
                encoderPreset: 'p7',
                audioBitrate: 192,
                audioSampleRate: 48000,
                keyframeInterval: 2,
                bufferSize: 18000,
                useCase: 'quality.preset.ultra.usecase',
                description: 'quality.preset.ultra.description',
                minUploadSpeed: 15,
                recommendedCPU: 8,
                recommendedRAM: 16,
                requiresGPU: true,
                alternativeEncoder: 'libx264',
                alternativePreset: 'slower'
            },
            '4k': {
                name: '4K',
                key: '4k',
                resolution: { width: 3840, height: 2160 },
                bitrate: 20000,
                fps: 60,
                encoder: 'h264_nvenc',
                encoderPreset: 'p7',
                audioBitrate: 192,
                audioSampleRate: 48000,
                keyframeInterval: 2,
                bufferSize: 40000,
                useCase: 'quality.preset.4k.usecase',
                description: 'quality.preset.4k.description',
                minUploadSpeed: 35,
                recommendedCPU: 8,
                recommendedRAM: 32,
                requiresGPU: true
            },
            custom: {
                name: 'Custom',
                key: 'custom',
                resolution: { width: 1920, height: 1080 },
                bitrate: 4500,
                fps: 30,
                encoder: 'libx264',
                encoderPreset: 'medium',
                audioBitrate: 128,
                audioSampleRate: 44100,
                keyframeInterval: 2,
                bufferSize: 9000,
                useCase: 'quality.preset.custom.usecase',
                description: 'quality.preset.custom.description',
                isCustom: true
            }
        };
    }

    /**
     * Initialize platform-specific presets
     */
    initializePlatformPresets() {
        return {
            youtube: {
                name: 'YouTube',
                key: 'youtube',
                presets: {
                    '480p': {
                        resolution: { width: 854, height: 480 },
                        bitrate: 1500,
                        fps: 30,
                        audioBitrate: 128
                    },
                    '720p': {
                        resolution: { width: 1280, height: 720 },
                        bitrate: 2500,
                        fps: 30,
                        audioBitrate: 128
                    },
                    '720p60': {
                        resolution: { width: 1280, height: 720 },
                        bitrate: 4000,
                        fps: 60,
                        audioBitrate: 128
                    },
                    '1080p': {
                        resolution: { width: 1920, height: 1080 },
                        bitrate: 4500,
                        fps: 30,
                        audioBitrate: 128
                    },
                    '1080p60': {
                        resolution: { width: 1920, height: 1080 },
                        bitrate: 9000,
                        fps: 60,
                        audioBitrate: 128
                    },
                    '1440p60': {
                        resolution: { width: 2560, height: 1440 },
                        bitrate: 18000,
                        fps: 60,
                        audioBitrate: 128
                    },
                    '4k60': {
                        resolution: { width: 3840, height: 2160 },
                        bitrate: 51000,
                        fps: 60,
                        audioBitrate: 128
                    }
                },
                maxBitrate: 51000,
                recommendedKeyframe: 2
            },
            facebook: {
                name: 'Facebook Live',
                key: 'facebook',
                presets: {
                    '480p': {
                        resolution: { width: 854, height: 480 },
                        bitrate: 1500,
                        fps: 30,
                        audioBitrate: 128
                    },
                    '720p': {
                        resolution: { width: 1280, height: 720 },
                        bitrate: 4000,
                        fps: 30,
                        audioBitrate: 128
                    },
                    '1080p': {
                        resolution: { width: 1920, height: 1080 },
                        bitrate: 6000,
                        fps: 30,
                        audioBitrate: 128
                    }
                },
                maxBitrate: 6000,
                maxFPS: 30,
                recommendedKeyframe: 2
            },
            twitch: {
                name: 'Twitch',
                key: 'twitch',
                presets: {
                    '480p': {
                        resolution: { width: 854, height: 480 },
                        bitrate: 1500,
                        fps: 30,
                        audioBitrate: 128
                    },
                    '720p': {
                        resolution: { width: 1280, height: 720 },
                        bitrate: 3000,
                        fps: 30,
                        audioBitrate: 160
                    },
                    '720p60': {
                        resolution: { width: 1280, height: 720 },
                        bitrate: 4500,
                        fps: 60,
                        audioBitrate: 160
                    },
                    '1080p': {
                        resolution: { width: 1920, height: 1080 },
                        bitrate: 4500,
                        fps: 30,
                        audioBitrate: 160
                    },
                    '1080p60': {
                        resolution: { width: 1920, height: 1080 },
                        bitrate: 6000,
                        fps: 60,
                        audioBitrate: 160
                    }
                },
                maxBitrate: 6000,
                recommendedKeyframe: 2
            },
            generic: {
                name: 'Generic RTMP',
                key: 'generic',
                presets: {
                    '480p': {
                        resolution: { width: 854, height: 480 },
                        bitrate: 1500,
                        fps: 30,
                        audioBitrate: 128
                    },
                    '720p': {
                        resolution: { width: 1280, height: 720 },
                        bitrate: 3000,
                        fps: 30,
                        audioBitrate: 128
                    },
                    '1080p': {
                        resolution: { width: 1920, height: 1080 },
                        bitrate: 6000,
                        fps: 60,
                        audioBitrate: 160
                    }
                },
                recommendedKeyframe: 2
            }
        };
    }

    /**
     * Get all presets
     */
    getAllPresets() {
        return this.presets;
    }

    /**
     * Get specific preset by key
     */
    getPreset(key) {
        return this.presets[key] || null;
    }

    /**
     * Get platform-specific presets
     */
    getPlatformPresets(platform) {
        return this.platformPresets[platform] || this.platformPresets.generic;
    }

    /**
     * Detect hardware capabilities
     */
    async detectHardwareCapabilities() {
        const capabilities = {
            cpu: {
                cores: os.cpus().length,
                model: os.cpus()[0].model,
                speed: os.cpus()[0].speed
            },
            memory: {
                total: os.totalmem(),
                free: os.freemem(),
                totalGB: Math.round(os.totalmem() / (1024 ** 3))
            },
            gpu: await this.detectGPU(),
            platform: os.platform(),
            arch: os.arch()
        };

        return capabilities;
    }

    /**
     * Detect GPU capabilities
     */
    async detectGPU() {
        try {
            if (process.platform === 'win32') {
                const { stdout } = await execAsync('wmic path win32_VideoController get name');
                const gpuName = stdout.split('\n')[1]?.trim();
                
                return {
                    available: !!gpuName,
                    name: gpuName || 'Unknown',
                    nvencSupport: gpuName?.toLowerCase().includes('nvidia') || false,
                    quicksyncSupport: gpuName?.toLowerCase().includes('intel') || false,
                    amfSupport: gpuName?.toLowerCase().includes('amd') || false
                };
            } else if (process.platform === 'darwin') {
                // macOS - VideoToolbox available
                return {
                    available: true,
                    name: 'Apple GPU',
                    videotoolboxSupport: true
                };
            } else {
                // Linux - try to detect
                try {
                    const { stdout } = await execAsync('lspci | grep -i vga');
                    const gpuName = stdout.trim();
                    return {
                        available: !!gpuName,
                        name: gpuName || 'Unknown',
                        nvencSupport: gpuName?.toLowerCase().includes('nvidia') || false,
                        vaapiSupport: true
                    };
                } catch {
                    return { available: false };
                }
            }
        } catch (error) {
            return { available: false, error: error.message };
        }
    }

    /**
     * Calculate bandwidth requirements
     */
    calculateBandwidth(preset) {
        const presetData = typeof preset === 'string' ? this.getPreset(preset) : preset;
        if (!presetData) return null;

        const videoBitrate = presetData.bitrate;
        const audioBitrate = presetData.audioBitrate || 128;
        const totalBitrate = videoBitrate + audioBitrate;
        
        // Add 20% overhead for protocol and network fluctuations
        const recommendedBandwidth = totalBitrate * 1.2;

        return {
            videoBitrate,
            audioBitrate,
            totalBitrate,
            recommendedBandwidth: Math.ceil(recommendedBandwidth),
            recommendedUploadSpeed: Math.ceil(recommendedBandwidth / 1000), // in Mbps
            minUploadSpeed: presetData.minUploadSpeed || Math.ceil(totalBitrate / 1000)
        };
    }

    /**
     * Recommend preset based on system capabilities and bandwidth
     */
    async recommendPreset(uploadSpeed = null) {
        const capabilities = await this.detectHardwareCapabilities();
        const recommendations = [];

        // Check each preset against system capabilities
        for (const [key, preset] of Object.entries(this.presets)) {
            if (preset.isCustom) continue;

            const score = this.calculatePresetScore(preset, capabilities, uploadSpeed);
            recommendations.push({
                preset: key,
                score,
                reasons: this.getRecommendationReasons(preset, capabilities, uploadSpeed)
            });
        }

        // Sort by score (highest first)
        recommendations.sort((a, b) => b.score - a.score);

        return {
            recommended: recommendations[0].preset,
            alternatives: recommendations.slice(1, 3).map(r => r.preset),
            allRecommendations: recommendations,
            capabilities
        };
    }

    /**
     * Calculate preset compatibility score
     */
    calculatePresetScore(preset, capabilities, uploadSpeed) {
        let score = 100;

        // CPU check
        if (preset.recommendedCPU && capabilities.cpu.cores < preset.recommendedCPU) {
            score -= 30;
        }

        // RAM check
        if (preset.recommendedRAM && capabilities.memory.totalGB < preset.recommendedRAM) {
            score -= 20;
        }

        // GPU check
        if (preset.requiresGPU && !capabilities.gpu.available) {
            score -= 40;
        }

        // Bandwidth check
        if (uploadSpeed && preset.minUploadSpeed && uploadSpeed < preset.minUploadSpeed) {
            score -= 25;
        }

        // Encoder availability
        if (preset.encoder === 'h264_nvenc' && !capabilities.gpu.nvencSupport) {
            score -= 15;
        }

        return Math.max(0, score);
    }

    /**
     * Get recommendation reasons
     */
    getRecommendationReasons(preset, capabilities, uploadSpeed) {
        const reasons = [];

        if (preset.recommendedCPU && capabilities.cpu.cores >= preset.recommendedCPU) {
            reasons.push('quality.reason.cpu_sufficient');
        } else if (preset.recommendedCPU && capabilities.cpu.cores < preset.recommendedCPU) {
            reasons.push('quality.reason.cpu_insufficient');
        }

        if (preset.recommendedRAM && capabilities.memory.totalGB >= preset.recommendedRAM) {
            reasons.push('quality.reason.ram_sufficient');
        } else if (preset.recommendedRAM && capabilities.memory.totalGB < preset.recommendedRAM) {
            reasons.push('quality.reason.ram_insufficient');
        }

        if (preset.requiresGPU && capabilities.gpu.available) {
            reasons.push('quality.reason.gpu_available');
        } else if (preset.requiresGPU && !capabilities.gpu.available) {
            reasons.push('quality.reason.gpu_required');
        }

        if (uploadSpeed && preset.minUploadSpeed) {
            if (uploadSpeed >= preset.minUploadSpeed) {
                reasons.push('quality.reason.bandwidth_sufficient');
            } else {
                reasons.push('quality.reason.bandwidth_insufficient');
            }
        }

        return reasons;
    }

    /**
     * Apply preset to stream configuration
     */
    applyPreset(presetKey, currentConfig = {}) {
        const preset = this.getPreset(presetKey);
        if (!preset) {
            throw new Error(`Preset '${presetKey}' not found`);
        }

        return {
            ...currentConfig,
            resolution: preset.resolution,
            bitrate: preset.bitrate,
            fps: preset.fps,
            encoder: preset.encoder,
            encoderPreset: preset.encoderPreset,
            audioBitrate: preset.audioBitrate,
            audioSampleRate: preset.audioSampleRate,
            keyframeInterval: preset.keyframeInterval,
            bufferSize: preset.bufferSize,
            preset: presetKey
        };
    }

    /**
     * Create custom preset
     */
    createCustomPreset(name, config) {
        const customKey = `custom_${Date.now()}`;
        this.presets[customKey] = {
            name,
            key: customKey,
            ...config,
            isCustom: true
        };
        return customKey;
    }

    /**
     * Export preset
     */
    exportPreset(presetKey) {
        const preset = this.getPreset(presetKey);
        if (!preset) return null;

        return JSON.stringify(preset, null, 2);
    }

    /**
     * Import preset
     */
    importPreset(presetData) {
        try {
            const preset = typeof presetData === 'string' ? JSON.parse(presetData) : presetData;
            const customKey = `custom_${Date.now()}`;
            
            this.presets[customKey] = {
                ...preset,
                key: customKey,
                isCustom: true
            };

            return customKey;
        } catch (error) {
            throw new Error('Invalid preset data');
        }
    }

    /**
     * Get preset comparison data
     */
    getPresetComparison() {
        const comparison = [];

        for (const [key, preset] of Object.entries(this.presets)) {
            if (preset.isCustom) continue;

            const bandwidth = this.calculateBandwidth(preset);
            
            comparison.push({
                key,
                name: preset.name,
                resolution: `${preset.resolution.width}x${preset.resolution.height}`,
                fps: preset.fps,
                bitrate: preset.bitrate,
                encoder: preset.encoder,
                audioBitrate: preset.audioBitrate,
                minUploadSpeed: bandwidth.minUploadSpeed,
                recommendedCPU: preset.recommendedCPU,
                recommendedRAM: preset.recommendedRAM,
                requiresGPU: preset.requiresGPU || false,
                useCase: preset.useCase
            });
        }

        return comparison;
    }

    /**
     * Test bandwidth
     */
    async testBandwidth() {
        // This is a placeholder - actual implementation would use a bandwidth testing service
        // For now, return a simulated result
        return new Promise((resolve) => {
            setTimeout(() => {
                resolve({
                    downloadSpeed: 50, // Mbps
                    uploadSpeed: 10, // Mbps
                    latency: 25, // ms
                    jitter: 5, // ms
                    timestamp: Date.now()
                });
            }, 2000);
        });
    }
}

module.exports = QualityPresets;

// Made with Bob
