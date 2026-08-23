/**
 * Tubelive i18n Manager
 * Multi-language support (Indonesian & English)
 */
'use strict';

const fs = require('fs');
const path = require('path');

class I18nManager {
  constructor() {
    this.currentLanguage = 'id'; // Default to Indonesian
    this.translations = {};
    this.fallbackLanguage = 'en';
    this.supportedLanguages = ['id', 'en'];
  }

  /**
   * Initialize i18n system
   * @param {string} localesDir - Path to locales directory
   */
  async init(localesDir) {
    this.localesDir = localesDir;
    
    // Load all translation files
    for (const lang of this.supportedLanguages) {
      await this.loadLanguage(lang);
    }

    // Detect system language
    const systemLang = this.detectSystemLanguage();
    this.currentLanguage = systemLang;
  }

  /**
   * Load translation file for a language
   * @param {string} lang - Language code (id, en)
   */
  async loadLanguage(lang) {
    try {
      const filePath = path.join(this.localesDir, `${lang}.json`);
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf8');
        this.translations[lang] = JSON.parse(content);
      } else {
        console.warn(`Translation file not found: ${filePath}`);
        this.translations[lang] = {};
      }
    } catch (error) {
      console.error(`Error loading language ${lang}:`, error);
      this.translations[lang] = {};
    }
  }

  /**
   * Detect system language
   * @returns {string} Language code
   */
  detectSystemLanguage() {
    const systemLocale = Intl.DateTimeFormat().resolvedOptions().locale;
    
    // Check if system language is Indonesian
    if (systemLocale.startsWith('id')) {
      return 'id';
    }
    
    // Default to English
    return 'en';
  }

  /**
   * Get current language
   * @returns {string} Current language code
   */
  getLanguage() {
    return this.currentLanguage;
  }

  /**
   * Set current language
   * @param {string} lang - Language code
   * @returns {boolean} Success status
   */
  setLanguage(lang) {
    if (!this.supportedLanguages.includes(lang)) {
      console.warn(`Unsupported language: ${lang}`);
      return false;
    }
    
    this.currentLanguage = lang;
    return true;
  }

  /**
   * Get translation for a key
   * @param {string} key - Translation key (dot notation supported)
   * @param {object} params - Parameters for interpolation
   * @returns {string} Translated text
   */
  t(key, params = {}) {
    // Get translation from current language
    let text = this.getNestedValue(this.translations[this.currentLanguage], key);
    
    // Fallback to English if not found
    if (!text && this.currentLanguage !== this.fallbackLanguage) {
      text = this.getNestedValue(this.translations[this.fallbackLanguage], key);
    }
    
    // If still not found, return the key itself
    if (!text) {
      console.warn(`Translation missing for key: ${key}`);
      return key;
    }
    
    // Interpolate parameters
    return this.interpolate(text, params);
  }

  /**
   * Get nested value from object using dot notation
   * @param {object} obj - Object to search
   * @param {string} path - Dot notation path
   * @returns {any} Value or undefined
   */
  getNestedValue(obj, path) {
    if (!obj) return undefined;
    
    const keys = path.split('.');
    let value = obj;
    
    for (const key of keys) {
      if (value && typeof value === 'object' && key in value) {
        value = value[key];
      } else {
        return undefined;
      }
    }
    
    return value;
  }

  /**
   * Interpolate parameters in text
   * @param {string} text - Text with placeholders
   * @param {object} params - Parameters to interpolate
   * @returns {string} Interpolated text
   */
  interpolate(text, params) {
    return text.replace(/\{(\w+)\}/g, (match, key) => {
      return params[key] !== undefined ? params[key] : match;
    });
  }

  /**
   * Get all translations for current language
   * @returns {object} All translations
   */
  getTranslations() {
    return this.translations[this.currentLanguage] || {};
  }

  /**
   * Get all translations for a specific language
   * @param {string} lang - Language code
   * @returns {object} All translations
   */
  getTranslationsForLanguage(lang) {
    return this.translations[lang] || {};
  }

  /**
   * Get list of supported languages
   * @returns {array} Array of language codes
   */
  getSupportedLanguages() {
    return this.supportedLanguages;
  }

  /**
   * Get language name
   * @param {string} lang - Language code
   * @returns {string} Language name
   */
  getLanguageName(lang) {
    const names = {
      id: 'Bahasa Indonesia',
      en: 'English'
    };
    return names[lang] || lang;
  }
}

// Export singleton instance
const i18n = new I18nManager();
module.exports = i18n;

// Made with Bob
