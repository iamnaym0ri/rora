'use strict';

const BUILDER_CONFIG_SCHEMA = {
  name:        { type: 'string', required: true,  maxLength: 40 },
  slug:        { type: 'string', required: true,  maxLength: 40,
                 pattern: /^[a-z0-9-]+$/ },
  tagline:     { type: 'string', required: false, maxLength: 100 },
  description: { type: 'string', required: false, maxLength: 300 },
  hero: {
    type: 'object', required: true,
    shape: {
      type:  { enum: ['palette', 'image'] },
      value: { type: 'string' }
    }
  },
  accent_color: { type: 'string', required: false,
                  pattern: /^#[0-9A-Fa-f]{6}$/ },
  tone: {
    type: 'string', required: true,
    enum: ['intimate', 'expressive', 'archival', 'electric']
  },
  privacy: {
    type: 'string', required: true,
    enum: ['invite_only', 'unlisted', 'public']
  },
  features: {
    type: 'object', required: false,
    shape: {
      boards:         { type: 'boolean', default: true },
      chat_room:      { type: 'boolean', default: true },
      discovery_rail: { type: 'boolean', default: true },
      gathering:      { type: 'boolean', default: false }
    }
  }
};

const TONE_DEFAULTS = {
  intimate: {
    layout: { density: 'comfortable', gap: '1.5rem' },
    feed:   { displayMode: 'stack',   cardWeight: 'heavy',
              contentDensity: 'comfortable' },
    chat:   { atmosphere: 'intimate' }
  },
  expressive: {
    layout: { density: 'normal',      gap: '1rem' },
    feed:   { displayMode: 'grid',    cardWeight: 'medium',
              contentDensity: 'normal' },
    chat:   { atmosphere: 'open' }
  },
  archival: {
    layout: { density: 'compact',     gap: '0.75rem' },
    feed:   { displayMode: 'masonry', cardWeight: 'light',
              contentDensity: 'compact' },
    chat:   { atmosphere: 'announcement' }
  },
  electric: {
    layout: { density: 'dense',       gap: '0.5rem' },
    feed:   { displayMode: 'grid',    cardWeight: 'light',
              contentDensity: 'dense' },
    chat:   { atmosphere: 'open' }
  }
};

const BLOCK_ALLOWLIST = {
  navbar: {
    configurable: ['ui.title', 'ui.subtitle'],
    locked:       ['ui.verseType', 'ui.userSearch']
  },
  feed: {
    configurable: ['ui.displayMode', 'ui.cardWeight',
                   'ui.contentDensity', 'behavior.limit'],
    locked:       ['behavior.endpoint', 'behavior.verseType',
                   'data.verseType']
  },
  chat: {
    configurable: ['behavior.atmosphere', 'ui.title'],
    locked:       ['behavior.verseType', 'behavior.channelKey']
  },
  aestheticDiscovery: {
    configurable: ['ui.density', 'behavior.discoveryLimit'],
    locked:       ['behavior.endpoints', 'data.verseType']
  },
  grungeBoard: {
    configurable: ['ui.title'],
    locked:       ['data.verseType']
  },
  aestheticProfile: {
    configurable: ['ui'],
    locked:       ['data.verseType']
  },
  verseSettings: {
    configurable: [],
    locked:       ['verseType']
  },
  verseIdentity: {
    configurable: ['ui.title', 'ui.tagline', 'ui.heroType',
                   'ui.heroValue', 'ui.accentColor'],
    locked:       ['data.verseId', 'data.verseType']
  }
};

module.exports = { BUILDER_CONFIG_SCHEMA, TONE_DEFAULTS, BLOCK_ALLOWLIST };
