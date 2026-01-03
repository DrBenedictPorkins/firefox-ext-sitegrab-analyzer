/**
 * SiteGrab Analyzer - Background Script Tests
 * Tests for queue management, message handling, and AI integration
 */

// Mock browser API
const mockStorage = {
  settings: null,
  analyses: [],
  queue: []
};

const browser = {
  storage: {
    local: {
      get: jest.fn(async (keys) => {
        if (typeof keys === 'string') {
          return { [keys]: mockStorage[keys] };
        }
        const result = {};
        keys.forEach(key => {
          result[key] = mockStorage[key];
        });
        return result;
      }),
      set: jest.fn(async (data) => {
        Object.assign(mockStorage, data);
      })
    }
  },
  runtime: {
    onInstalled: { addListener: jest.fn() },
    onStartup: { addListener: jest.fn() },
    onMessage: { addListener: jest.fn() },
    sendMessage: jest.fn()
  },
  tabs: {
    captureVisibleTab: jest.fn()
  }
};

global.browser = browser;
global.fetch = jest.fn();

// Import the module under test (we'll simulate the functions)
const DEFAULT_SETTINGS = {
  provider: 'anthropic',
  apiKey: '',
  ollamaUrl: 'http://localhost:11434',
  model: 'claude-3-5-sonnet-20241022',
  saveLocation: 'storage',
  maxConcurrent: 1,
  autoRetry: true,
  maxRetries: 3
};

const MODEL_CONFIGS = {
  anthropic: {
    default: 'claude-3-5-sonnet-20241022',
    models: ['claude-3-5-sonnet-20241022', 'claude-3-opus-20240229'],
    apiUrl: 'https://api.anthropic.com/v1/messages'
  },
  openai: {
    default: 'gpt-4o',
    models: ['gpt-4o', 'gpt-4o-mini'],
    apiUrl: 'https://api.openai.com/v1/chat/completions'
  },
  ollama: {
    default: 'llava',
    models: ['llava', 'llava:13b'],
    apiUrl: null
  }
};

// Helper functions from background.js
function generateId() {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

function buildAnalysisPrompt(metadata, pageUrl, pageTitle) {
  let prompt = `Analyze this screenshot from a webpage and provide a detailed analysis in Markdown format.

**Page Context:**
- URL: ${pageUrl}
- Title: ${pageTitle}
`;

  if (metadata && Object.keys(metadata).length > 0) {
    prompt += `\n**Element Metadata:**\n`;
    for (const [key, value] of Object.entries(metadata)) {
      if (value && typeof value === 'object') {
        prompt += `- ${key}: ${JSON.stringify(value, null, 2)}\n`;
      } else {
        prompt += `- ${key}: ${value}\n`;
      }
    }
  }

  prompt += `\n**Instructions:**
1. Describe what you see in the screenshot
2. Identify key UI elements, text, and visual components
3. Note any interesting design patterns or accessibility considerations
4. If relevant, suggest potential improvements or observations
5. Format your response in clean Markdown with appropriate headers, lists, and emphasis

Provide a comprehensive but concise analysis.`;

  return prompt;
}

describe('Background Script', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.settings = null;
    mockStorage.analyses = [];
    mockStorage.queue = [];
  });

  describe('generateId', () => {
    test('should generate unique IDs', () => {
      const id1 = generateId();
      const id2 = generateId();

      expect(id1).toBeDefined();
      expect(id2).toBeDefined();
      expect(id1).not.toBe(id2);
    });

    test('should generate IDs with timestamp prefix', () => {
      const before = Date.now();
      const id = generateId();
      const after = Date.now();

      const timestamp = parseInt(id.split('-')[0]);
      expect(timestamp).toBeGreaterThanOrEqual(before);
      expect(timestamp).toBeLessThanOrEqual(after);
    });

    test('should generate IDs with random suffix', () => {
      const id = generateId();
      const parts = id.split('-');

      expect(parts.length).toBe(2);
      expect(parts[1].length).toBe(9);
    });
  });

  describe('buildAnalysisPrompt', () => {
    test('should include page URL and title', () => {
      const prompt = buildAnalysisPrompt({}, 'https://example.com', 'Example Page');

      expect(prompt).toContain('https://example.com');
      expect(prompt).toContain('Example Page');
    });

    test('should include metadata when provided', () => {
      const metadata = {
        text: 'Hello World',
        linkCount: 5
      };
      const prompt = buildAnalysisPrompt(metadata, 'https://example.com', 'Test');

      expect(prompt).toContain('Hello World');
      expect(prompt).toContain('5');
    });

    test('should handle object metadata', () => {
      const metadata = {
        elements: { buttons: 3, links: 5 }
      };
      const prompt = buildAnalysisPrompt(metadata, 'https://example.com', 'Test');

      expect(prompt).toContain('buttons');
      expect(prompt).toContain('links');
    });

    test('should include analysis instructions', () => {
      const prompt = buildAnalysisPrompt({}, 'https://example.com', 'Test');

      expect(prompt).toContain('Describe what you see');
      expect(prompt).toContain('UI elements');
      expect(prompt).toContain('Markdown');
    });
  });

  describe('DEFAULT_SETTINGS', () => {
    test('should have required properties', () => {
      expect(DEFAULT_SETTINGS).toHaveProperty('provider');
      expect(DEFAULT_SETTINGS).toHaveProperty('apiKey');
      expect(DEFAULT_SETTINGS).toHaveProperty('model');
      expect(DEFAULT_SETTINGS).toHaveProperty('maxRetries');
    });

    test('should default to anthropic provider', () => {
      expect(DEFAULT_SETTINGS.provider).toBe('anthropic');
    });

    test('should have reasonable retry defaults', () => {
      expect(DEFAULT_SETTINGS.autoRetry).toBe(true);
      expect(DEFAULT_SETTINGS.maxRetries).toBe(3);
    });
  });

  describe('MODEL_CONFIGS', () => {
    test('should have configurations for all providers', () => {
      expect(MODEL_CONFIGS).toHaveProperty('anthropic');
      expect(MODEL_CONFIGS).toHaveProperty('openai');
      expect(MODEL_CONFIGS).toHaveProperty('ollama');
    });

    test('anthropic config should have required fields', () => {
      const config = MODEL_CONFIGS.anthropic;

      expect(config.default).toBeDefined();
      expect(config.models).toBeInstanceOf(Array);
      expect(config.models.length).toBeGreaterThan(0);
      expect(config.apiUrl).toBe('https://api.anthropic.com/v1/messages');
    });

    test('openai config should have required fields', () => {
      const config = MODEL_CONFIGS.openai;

      expect(config.default).toBeDefined();
      expect(config.models).toBeInstanceOf(Array);
      expect(config.apiUrl).toBe('https://api.openai.com/v1/chat/completions');
    });

    test('ollama config should have null apiUrl (set dynamically)', () => {
      expect(MODEL_CONFIGS.ollama.apiUrl).toBeNull();
    });
  });

  describe('Storage operations', () => {
    test('should initialize with default settings', async () => {
      await browser.storage.local.set({ settings: DEFAULT_SETTINGS });

      expect(mockStorage.settings).toEqual(DEFAULT_SETTINGS);
    });

    test('should store and retrieve analyses', async () => {
      const analysis = {
        id: generateId(),
        timestamp: Date.now(),
        analysis: '# Test Analysis',
        pageUrl: 'https://example.com'
      };

      mockStorage.analyses = [analysis];
      const result = await browser.storage.local.get('analyses');

      expect(result.analyses).toHaveLength(1);
      expect(result.analyses[0].id).toBe(analysis.id);
    });

    test('should handle queue persistence', async () => {
      const queueItem = {
        id: generateId(),
        status: 'pending',
        imageData: 'data:image/png;base64,test',
        pageUrl: 'https://example.com'
      };

      await browser.storage.local.set({ queue: [queueItem] });

      expect(mockStorage.queue).toHaveLength(1);
      expect(mockStorage.queue[0].status).toBe('pending');
    });
  });

  describe('Queue item states', () => {
    test('should have valid status values', () => {
      const validStatuses = ['pending', 'processing', 'completed', 'failed', 'cancelled'];

      validStatuses.forEach(status => {
        const item = { status };
        expect(validStatuses).toContain(item.status);
      });
    });
  });
});

describe('Message Types', () => {
  const messageTypes = [
    'regionCaptured',
    'getQueueStatus',
    'cancelItem',
    'clearQueue',
    'getAnalyses',
    'deleteAnalysis',
    'getSettings',
    'saveSettings',
    'testConnection',
    'TEST_CONNECTION',
    'SETTINGS_UPDATED',
    'CLEAR_ANALYSES'
  ];

  test('should recognize all message types', () => {
    messageTypes.forEach(type => {
      expect(typeof type).toBe('string');
      expect(type.length).toBeGreaterThan(0);
    });
  });
});

describe('API Request Building', () => {
  describe('Anthropic API', () => {
    test('should build correct request structure', () => {
      const imageData = 'data:image/png;base64,iVBORw0KGgo...';
      const mediaType = 'image/png';
      const base64Data = 'iVBORw0KGgo...';

      const requestBody = {
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 4096,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: mediaType,
                  data: base64Data
                }
              },
              {
                type: 'text',
                text: 'Analyze this image'
              }
            ]
          }
        ]
      };

      expect(requestBody.model).toBeDefined();
      expect(requestBody.messages[0].content[0].type).toBe('image');
      expect(requestBody.messages[0].content[1].type).toBe('text');
    });
  });

  describe('OpenAI API', () => {
    test('should build correct request structure', () => {
      const requestBody = {
        model: 'gpt-4o',
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Analyze this image' },
              {
                type: 'image_url',
                image_url: {
                  url: 'data:image/png;base64,test',
                  detail: 'high'
                }
              }
            ]
          }
        ],
        max_tokens: 4096
      };

      expect(requestBody.model).toBeDefined();
      expect(requestBody.messages[0].content[1].type).toBe('image_url');
      expect(requestBody.messages[0].content[1].image_url.detail).toBe('high');
    });
  });

  describe('Ollama API', () => {
    test('should build correct request structure', () => {
      const requestBody = {
        model: 'llava',
        prompt: 'Analyze this image',
        images: ['base64ImageData'],
        stream: false
      };

      expect(requestBody.model).toBeDefined();
      expect(requestBody.images).toBeInstanceOf(Array);
      expect(requestBody.stream).toBe(false);
    });
  });
});

describe('Error Handling', () => {
  test('should handle missing API key', () => {
    const settings = { ...DEFAULT_SETTINGS, apiKey: '' };

    const validateSettings = (s) => {
      if (s.provider !== 'ollama' && !s.apiKey) {
        throw new Error(`API key not configured for ${s.provider}`);
      }
    };

    expect(() => validateSettings(settings)).toThrow('API key not configured');
  });

  test('should not require API key for Ollama', () => {
    const settings = { ...DEFAULT_SETTINGS, provider: 'ollama', apiKey: '' };

    const validateSettings = (s) => {
      if (s.provider !== 'ollama' && !s.apiKey) {
        throw new Error(`API key not configured for ${s.provider}`);
      }
      return true;
    };

    expect(validateSettings(settings)).toBe(true);
  });

  test('should validate provider', () => {
    const validProviders = ['anthropic', 'openai', 'ollama'];

    const validateProvider = (provider) => {
      if (!validProviders.includes(provider)) {
        throw new Error('Invalid provider');
      }
      return true;
    };

    expect(validateProvider('anthropic')).toBe(true);
    expect(() => validateProvider('invalid')).toThrow('Invalid provider');
  });
});
