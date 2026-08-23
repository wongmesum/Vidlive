/**
 * Tubelive Onboarding System
 * Provides first-time user setup and tutorial experience
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { app } = require('electron');

class OnboardingManager {
  constructor(userDataPath = null) {
    // Use JSON file for storage instead of electron-store
    // Allow passing userDataPath for deferred initialization
    if (userDataPath) {
      this.storePath = path.join(userDataPath, 'onboarding.json');
    } else if (app && app.getPath) {
      this.storePath = path.join(app.getPath('userData'), 'onboarding.json');
    } else {
      // Defer initialization until app is ready
      this.storePath = null;
    }
    
    this.data = this.storePath ? this.loadData() : this.getDefaultData();

    this.steps = [
      {
        id: 'welcome',
        title: 'onboarding.steps.welcome.title',
        description: 'onboarding.steps.welcome.description',
        target: null,
        position: 'center'
      },
      {
        id: 'platform',
        title: 'onboarding.steps.platform.title',
        description: 'onboarding.steps.platform.description',
        target: '#channel-select',
        position: 'bottom'
      },
      {
        id: 'quality',
        title: 'onboarding.steps.quality.title',
        description: 'onboarding.steps.quality.description',
        target: '#quality-preset-select',
        position: 'bottom'
      },
      {
        id: 'settings',
        title: 'onboarding.steps.settings.title',
        description: 'onboarding.steps.settings.description',
        target: '[data-page="settings"]',
        position: 'right'
      },
      {
        id: 'test',
        title: 'onboarding.steps.test.title',
        description: 'onboarding.steps.test.description',
        target: '#start-stream-btn',
        position: 'top'
      }
    ];

    this.currentStepIndex = 0;
    this.isActive = false;
  }

  /**
   * Initialize store path (call when app is ready)
   */
  initStorePath(userDataPath) {
    if (!this.storePath) {
      this.storePath = path.join(userDataPath, 'onboarding.json');
      // Reload data from file now that we have the path
      this.data = this.loadData();
    }
  }

  /**
   * Get default data
   */
  getDefaultData() {
    return {
      completed: false,
      currentStep: 0,
      skipped: false,
      completedDate: null,
      tutorialProgress: {
        welcome: false,
        platform: false,
        quality: false,
        settings: false,
        test: false
      }
    };
  }

  /**
   * Load data from JSON file
   */
  loadData() {
    if (!this.storePath) {
      return this.getDefaultData();
    }
    
    try {
      if (fs.existsSync(this.storePath)) {
        const content = fs.readFileSync(this.storePath, 'utf8');
        return JSON.parse(content);
      }
    } catch (error) {
      console.error('Error loading onboarding data:', error);
    }
    
    return this.getDefaultData();
  }

  /**
   * Save data to JSON file
   */
  saveData() {
    if (!this.storePath) {
      // Can't save yet, app not ready
      return;
    }
    
    try {
      fs.writeFileSync(this.storePath, JSON.stringify(this.data, null, 2), 'utf8');
    } catch (error) {
      console.error('Error saving onboarding data:', error);
    }
  }

  /**
   * Check if onboarding has been completed
   * @returns {boolean}
   */
  isCompleted() {
    return this.data.completed || false;
  }

  /**
   * Check if onboarding was skipped
   * @returns {boolean}
   */
  isSkipped() {
    return this.data.skipped || false;
  }

  /**
   * Get current step index
   * @returns {number}
   */
  getCurrentStep() {
    return this.data.currentStep || 0;
  }

  /**
   * Set current step index
   * @param {number} step - Step index
   */
  setCurrentStep(step) {
    this.currentStepIndex = step;
    this.data.currentStep = step;
    this.saveData();
  }

  /**
   * Mark onboarding as completed
   * @param {boolean} completed - Completion status
   */
  setCompleted(completed = true) {
    this.data.completed = completed;
    if (completed) {
      this.data.completedDate = new Date().toISOString();
      this.data.skipped = false;
    }
    this.saveData();
  }

  /**
   * Mark onboarding as skipped
   */
  setSkipped() {
    this.data.skipped = true;
    this.data.completed = false;
    this.saveData();
  }

  /**
   * Reset onboarding status (for testing)
   */
  reset() {
    this.data = {
      completed: false,
      currentStep: 0,
      skipped: false,
      completedDate: null,
      tutorialProgress: {
        welcome: false,
        platform: false,
        quality: false,
        settings: false,
        test: false
      }
    };
    this.currentStepIndex = 0;
    this.isActive = false;
    this.saveData();
  }

  /**
   * Get tutorial progress
   * @returns {object}
   */
  getTutorialProgress() {
    return this.data.tutorialProgress || {};
  }

  /**
   * Mark a tutorial step as completed
   * @param {string} stepId - Step identifier
   */
  markStepCompleted(stepId) {
    if (!this.data.tutorialProgress) {
      this.data.tutorialProgress = {};
    }
    this.data.tutorialProgress[stepId] = true;
    this.saveData();
  }

  /**
   * Get all steps
   * @returns {array}
   */
  getSteps() {
    return this.steps;
  }

  /**
   * Get specific step by index
   * @param {number} index - Step index
   * @returns {object|null}
   */
  getStep(index) {
    return this.steps[index] || null;
  }

  /**
   * Get total number of steps
   * @returns {number}
   */
  getTotalSteps() {
    return this.steps.length;
  }

  /**
   * Check if should show onboarding
   * @returns {boolean}
   */
  shouldShow() {
    return !this.isCompleted() && !this.isSkipped();
  }

  /**
   * Start onboarding
   */
  start() {
    this.isActive = true;
    this.currentStepIndex = this.getCurrentStep();
  }

  /**
   * Stop onboarding
   */
  stop() {
    this.isActive = false;
  }

  /**
   * Go to next step
   * @returns {object|null} Next step or null if finished
   */
  nextStep() {
    if (this.currentStepIndex < this.steps.length - 1) {
      this.currentStepIndex++;
      this.setCurrentStep(this.currentStepIndex);
      return this.getStep(this.currentStepIndex);
    }
    return null;
  }

  /**
   * Go to previous step
   * @returns {object|null} Previous step or null if at start
   */
  previousStep() {
    if (this.currentStepIndex > 0) {
      this.currentStepIndex--;
      this.setCurrentStep(this.currentStepIndex);
      return this.getStep(this.currentStepIndex);
    }
    return null;
  }

  /**
   * Get onboarding status
   * @returns {object}
   */
  getStatus() {
    return {
      completed: this.isCompleted(),
      skipped: this.isSkipped(),
      currentStep: this.getCurrentStep(),
      totalSteps: this.getTotalSteps(),
      progress: this.getTutorialProgress(),
      completedDate: this.data.completedDate || null,
      isActive: this.isActive
    };
  }

  /**
   * Get quick start guide content
   * @returns {object}
   */
  getQuickStartGuide() {
    return {
      sections: [
        {
          id: 'getting-started',
          title: 'onboarding.guide.gettingStarted.title',
          items: [
            'onboarding.guide.gettingStarted.item1',
            'onboarding.guide.gettingStarted.item2',
            'onboarding.guide.gettingStarted.item3',
            'onboarding.guide.gettingStarted.item4'
          ]
        },
        {
          id: 'platform-setup',
          title: 'onboarding.guide.platformSetup.title',
          items: [
            'onboarding.guide.platformSetup.item1',
            'onboarding.guide.platformSetup.item2',
            'onboarding.guide.platformSetup.item3'
          ]
        },
        {
          id: 'quality-settings',
          title: 'onboarding.guide.qualitySettings.title',
          items: [
            'onboarding.guide.qualitySettings.item1',
            'onboarding.guide.qualitySettings.item2',
            'onboarding.guide.qualitySettings.item3'
          ]
        },
        {
          id: 'basic-streaming',
          title: 'onboarding.guide.basicStreaming.title',
          items: [
            'onboarding.guide.basicStreaming.item1',
            'onboarding.guide.basicStreaming.item2',
            'onboarding.guide.basicStreaming.item3',
            'onboarding.guide.basicStreaming.item4'
          ]
        },
        {
          id: 'advanced-features',
          title: 'onboarding.guide.advancedFeatures.title',
          items: [
            'onboarding.guide.advancedFeatures.item1',
            'onboarding.guide.advancedFeatures.item2',
            'onboarding.guide.advancedFeatures.item3',
            'onboarding.guide.advancedFeatures.item4'
          ]
        },
        {
          id: 'troubleshooting',
          title: 'onboarding.guide.troubleshooting.title',
          items: [
            'onboarding.guide.troubleshooting.item1',
            'onboarding.guide.troubleshooting.item2',
            'onboarding.guide.troubleshooting.item3'
          ]
        }
      ]
    };
  }

  /**
   * Export onboarding data
   * @returns {object}
   */
  exportData() {
    return {
      completed: this.isCompleted(),
      skipped: this.isSkipped(),
      currentStep: this.getCurrentStep(),
      progress: this.getTutorialProgress(),
      completedDate: this.data.completedDate || null,
      exportDate: new Date().toISOString()
    };
  }

  /**
   * Import onboarding data
   * @param {object} data - Onboarding data
   */
  importData(data) {
    if (data.completed !== undefined) {
      this.data.completed = data.completed;
    }
    if (data.skipped !== undefined) {
      this.data.skipped = data.skipped;
    }
    if (data.currentStep !== undefined) {
      this.data.currentStep = data.currentStep;
    }
    if (data.progress) {
      this.data.tutorialProgress = data.progress;
    }
    if (data.completedDate) {
      this.data.completedDate = data.completedDate;
    }
    this.saveData();
  }
}

// Export singleton instance
const onboarding = new OnboardingManager();
module.exports = onboarding;

// Made with Bob