'use strict';

const { BUILDER_CONFIG_SCHEMA, TONE_DEFAULTS, BLOCK_ALLOWLIST } =
  require('./templates/aesthetic_club.cjs');

function compileVersePayload(templateKey, builderConfig) {

  if (templateKey !== 'aesthetic_club') {
    return { valid: false, errors: [`Unknown template: ${templateKey}`] };
  }

  const validation = validateConfig(BUILDER_CONFIG_SCHEMA, builderConfig);
  if (!validation.valid) return { valid: false, errors: validation.errors };

  const features = {
    boards:         true,
    chat_room:      true,
    discovery_rail: true,
    gathering:      false,
    ...builderConfig.features
  };

  const tone = TONE_DEFAULTS[builderConfig.tone];

  const feedRoute = {
    id: builderConfig.slug,
    layout: {
      type:       'grid',
      gap:        tone.layout.gap,
      padding:    '16px',
      maxWidth:   '100%',
      leftWidth:  '300px',
      rightWidth: '320px'
    },
    regions:  { topbar: {}, left: {}, center: {}, right: {} },
    features: [
      {
        type:   'verseIdentity',
        order:  0,
        region: 'topbar',
        props: {
          ui: {
            title:       builderConfig.name,
            tagline:     builderConfig.tagline  || '',
            heroType:    builderConfig.hero.type,
            heroValue:   builderConfig.hero.value,
            accentColor: builderConfig.accent_color || null
          },
          data: {
            verseId:   null,
            verseType: 'aesthetics'
          }
        }
      },
      {
        type:   'navbar',
        order:  1,
        region: 'topbar',
        props: {
          ui: {
            title:      builderConfig.name,
            subtitle:   builderConfig.tagline || null,
            verseType:  'aesthetics',
            userSearch: {
              enabled:     true,
              limit:       8,
              debounceMs:  200,
              placeholder: 'Search members...',
              verseType:   'aesthetics'
            }
          }
        }
      },
      {
        type:   'feed',
        order:  2,
        region: 'center',
        props: {
          data:     { verseType: 'aesthetics' },
          ui: {
            displayMode:    tone.feed.displayMode,
            cardWeight:     tone.feed.cardWeight,
            contentDensity: tone.feed.contentDensity
          },
          behavior: {
            verseType: 'aesthetics',
            endpoint:  '/verses/feed',
            autoFetch: true,
            limit:     20
          }
        }
      },
      ...(features.discovery_rail ? [{
        type:   'aestheticDiscovery',
        order:  3,
        region: 'left',
        props: {
          data: { verseType: 'aesthetics' },
          ui:   { density: tone.layout.density },
          behavior: {
            discoveryLimit: 12,
            endpoints: {
              discovery:     '/verses/aesthetic/discovery',
              historyList:   '/verses/aesthetic/history',
              search:        '/verses/aesthetic/search',
              historyDelete: '/verses/aesthetic/history/delete'
            }
          }
        }
      }] : []),
      ...(features.boards ? [{
        type:   'grungeBoard',
        order:  4,
        region: 'right',
        props: {
          ui:   { title: 'Boards' },
          data: { verseType: 'aesthetics' }
        }
      }] : [])
    ]
  };

  const profileRoute = {
    id:       builderConfig.slug,
    layout:   { type: 'grid', gap: '1rem', padding: '16px',
                maxWidth: '100%', leftWidth: '300px', rightWidth: '320px' },
    regions:  { topbar: {}, left: {}, center: {}, right: {} },
    features: [{
      type: 'aestheticProfile', order: 1, region: 'center',
      props: { data: { verseType: 'aesthetics' }, ui: {} }
    }]
  };

  const settingsRoute = {
    id:       builderConfig.slug,
    layout:   { type: 'stack', gap: '1rem',
                padding: '16px', maxWidth: '680px' },
    regions:  { center: {} },
    features: [{
      type: 'verseSettings', order: 1, region: 'center',
      props: { verseType: 'aesthetics' }
    }]
  };

  const messagesRoute = {
    id:       builderConfig.slug,
    layout:   { type: 'chat', gap: '0', padding: '0' },
    regions:  { topbar: {}, center: {} },
    features: [{
      type: 'chat', order: 1, region: 'center',
      props: {
        data:     { verseType: 'aesthetics', kind: 'room', channelKey: 'main' },
        ui:       { title: builderConfig.name, ...tone.chat },
        behavior: {
          verseType:   'aesthetics',
          kind:        'room',
          channelKey:  'main',
          autoFetch:   true,
          pollMs:      4000,
          heartbeatMs: 30000
        }
      }
    }]
  };

  const payload = {
    id:   builderConfig.slug,
    name: builderConfig.name,
    tone: builderConfig.tone,
    routes: {
      feed:     feedRoute,
      profile:  profileRoute,
      settings: settingsRoute,
      ...(features.chat_room ? { messages: messagesRoute } : {})
    }
  };

  return { valid: true, payload };
}

function validateConfig(schema, config) {
  const errors = [];
  for (const [key, rules] of Object.entries(schema)) {
    const value = config[key];
    if (rules.required && (value === undefined || value === null || value === '')) {
      errors.push(`${key}: required`);
      continue;
    }
    if (value === undefined || value === null) continue;
    if (rules.type === 'string' && typeof value !== 'string') {
      errors.push(`${key}: must be a string`);
    }
    if (rules.type === 'boolean' && typeof value !== 'boolean') {
      errors.push(`${key}: must be a boolean`);
    }
    if (rules.maxLength && typeof value === 'string' && value.length > rules.maxLength) {
      errors.push(`${key}: max length is ${rules.maxLength}`);
    }
    if (rules.pattern && typeof value === 'string' && !rules.pattern.test(value)) {
      errors.push(`${key}: invalid format`);
    }
    if (rules.enum && !rules.enum.includes(value)) {
      errors.push(`${key}: must be one of ${rules.enum.join(', ')}`);
    }
    if (rules.type === 'object' && rules.shape && typeof value === 'object') {
      for (const [shapeKey, shapeRules] of Object.entries(rules.shape)) {
        const shapeValue = value[shapeKey];
        if (shapeRules.enum && shapeValue !== undefined &&
            !shapeRules.enum.includes(shapeValue)) {
          errors.push(`${key}.${shapeKey}: must be one of ${shapeRules.enum.join(', ')}`);
        }
      }
    }
  }
  return errors.length > 0 ? { valid: false, errors } : { valid: true };
}

module.exports = { compileVersePayload };
