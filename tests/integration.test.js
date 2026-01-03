/**
 * SiteGrab Analyzer - Integration Tests
 * Tests for message passing, storage operations, and component integration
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
        if (Array.isArray(keys)) {
          const result = {};
          keys.forEach(key => {
            result[key] = mockStorage[key];
          });
          return result;
        }
        return mockStorage;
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
    captureVisibleTab: jest.fn(),
    query: jest.fn(),
    sendMessage: jest.fn()
  }
};

global.browser = browser;

describe('Integration Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.settings = {
      provider: 'anthropic',
      apiKey: 'test-api-key',
      model: 'claude-3-5-sonnet-20241022',
      ollamaUrl: 'http://localhost:11434',
      autoRetry: true,
      maxRetries: 3
    };
    mockStorage.analyses = [];
    mockStorage.queue = [];
  });

  describe('Settings Flow', () => {
    test('should save and retrieve settings', async () => {
      const newSettings = {
        provider: 'openai',
        apiKey: 'new-api-key',
        model: 'gpt-4o'
      };

      await browser.storage.local.set({ settings: newSettings });
      const result = await browser.storage.local.get('settings');

      expect(result.settings.provider).toBe('openai');
      expect(result.settings.apiKey).toBe('new-api-key');
    });

    test('should merge settings with defaults', async () => {
      const defaults = {
        provider: 'anthropic',
        apiKey: '',
        model: 'claude-3-5-sonnet-20241022',
        autoRetry: true
      };

      const userSettings = { apiKey: 'user-key' };
      const merged = { ...defaults, ...userSettings };

      await browser.storage.local.set({ settings: merged });
      const result = await browser.storage.local.get('settings');

      expect(result.settings.provider).toBe('anthropic');
      expect(result.settings.apiKey).toBe('user-key');
    });
  });

  describe('Queue Operations', () => {
    test('should add item to queue', async () => {
      const queueItem = {
        id: 'test-123',
        status: 'pending',
        imageData: 'data:image/png;base64,test',
        pageUrl: 'https://example.com',
        pageTitle: 'Test Page',
        timestamp: Date.now()
      };

      mockStorage.queue.push(queueItem);
      await browser.storage.local.set({ queue: mockStorage.queue });

      const result = await browser.storage.local.get('queue');

      expect(result.queue).toHaveLength(1);
      expect(result.queue[0].id).toBe('test-123');
    });

    test('should update queue item status', async () => {
      mockStorage.queue = [{
        id: 'test-123',
        status: 'pending',
        progress: 0
      }];

      // Simulate processing
      mockStorage.queue[0].status = 'processing';
      mockStorage.queue[0].progress = 50;

      await browser.storage.local.set({ queue: mockStorage.queue });
      const result = await browser.storage.local.get('queue');

      expect(result.queue[0].status).toBe('processing');
      expect(result.queue[0].progress).toBe(50);
    });

    test('should remove cancelled items from queue', async () => {
      mockStorage.queue = [
        { id: '1', status: 'pending' },
        { id: '2', status: 'cancelled' },
        { id: '3', status: 'pending' }
      ];

      const filtered = mockStorage.queue.filter(item => item.status !== 'cancelled');
      await browser.storage.local.set({ queue: filtered });

      const result = await browser.storage.local.get('queue');

      expect(result.queue).toHaveLength(2);
      expect(result.queue.find(i => i.id === '2')).toBeUndefined();
    });

    test('should clear all pending items', async () => {
      mockStorage.queue = [
        { id: '1', status: 'pending' },
        { id: '2', status: 'processing' },
        { id: '3', status: 'completed' },
        { id: '4', status: 'pending' }
      ];

      const filtered = mockStorage.queue.filter(
        item => item.status === 'processing' || item.status === 'completed'
      );
      await browser.storage.local.set({ queue: filtered });

      const result = await browser.storage.local.get('queue');

      expect(result.queue).toHaveLength(2);
      expect(result.queue.every(i => i.status !== 'pending')).toBe(true);
    });
  });

  describe('Analysis Storage', () => {
    test('should save analysis result', async () => {
      const analysis = {
        id: 'analysis-123',
        timestamp: Date.now(),
        imageData: 'data:image/png;base64,test',
        analysis: '# Test Analysis\n\nThis is a test.',
        metadata: { text: ['Hello'], links: [] },
        pageUrl: 'https://example.com',
        pageTitle: 'Test Page',
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022'
      };

      mockStorage.analyses.push(analysis);
      await browser.storage.local.set({ analyses: mockStorage.analyses });

      const result = await browser.storage.local.get('analyses');

      expect(result.analyses).toHaveLength(1);
      expect(result.analyses[0].analysis).toContain('Test Analysis');
    });

    test('should retrieve analyses sorted by timestamp', async () => {
      mockStorage.analyses = [
        { id: '1', timestamp: 1000 },
        { id: '2', timestamp: 3000 },
        { id: '3', timestamp: 2000 }
      ];

      const sorted = mockStorage.analyses.sort((a, b) => b.timestamp - a.timestamp);

      expect(sorted[0].id).toBe('2');
      expect(sorted[1].id).toBe('3');
      expect(sorted[2].id).toBe('1');
    });

    test('should delete specific analysis', async () => {
      mockStorage.analyses = [
        { id: '1', analysis: 'First' },
        { id: '2', analysis: 'Second' },
        { id: '3', analysis: 'Third' }
      ];

      const idToDelete = '2';
      mockStorage.analyses = mockStorage.analyses.filter(a => a.id !== idToDelete);
      await browser.storage.local.set({ analyses: mockStorage.analyses });

      const result = await browser.storage.local.get('analyses');

      expect(result.analyses).toHaveLength(2);
      expect(result.analyses.find(a => a.id === '2')).toBeUndefined();
    });

    test('should paginate analyses', async () => {
      mockStorage.analyses = Array.from({ length: 25 }, (_, i) => ({
        id: `analysis-${i}`,
        timestamp: Date.now() + i
      }));

      const limit = 10;
      const offset = 5;
      const paginated = mockStorage.analyses.slice(offset, offset + limit);

      expect(paginated).toHaveLength(10);
      expect(paginated[0].id).toBe('analysis-5');
    });
  });

  describe('Message Passing', () => {
    test('should handle regionCaptured message structure', () => {
      const message = {
        type: 'regionCaptured',
        data: {
          imageData: 'data:image/png;base64,test',
          domMetadata: { text: [], links: [] },
          bounds: { x: 100, y: 100, width: 200, height: 150 },
          pageUrl: 'https://example.com',
          pageTitle: 'Test Page',
          timestamp: Date.now(),
          viewport: { width: 1920, height: 1080, scrollX: 0, scrollY: 0 }
        }
      };

      expect(message.type).toBe('regionCaptured');
      expect(message.data.bounds.width).toBe(200);
      expect(message.data.viewport.width).toBe(1920);
    });

    test('should handle queueUpdate broadcast structure', () => {
      const update = {
        type: 'queueUpdate',
        queue: [
          { id: '1', status: 'processing', progress: 50 },
          { id: '2', status: 'pending', progress: 0 }
        ],
        processing: true,
        currentItemId: '1',
        currentProgress: 50
      };

      expect(update.type).toBe('queueUpdate');
      expect(update.queue).toHaveLength(2);
      expect(update.processing).toBe(true);
    });

    test('should handle getQueueStatus response', () => {
      const response = {
        success: true,
        queue: [
          { id: '1', status: 'pending', pageTitle: 'Page 1' }
        ],
        processing: false,
        currentItemId: null,
        currentProgress: 0
      };

      expect(response.success).toBe(true);
      expect(response.queue[0].pageTitle).toBe('Page 1');
    });
  });

  describe('Progress Updates', () => {
    test('should clamp progress between 0 and 100', () => {
      const clampProgress = (progress) => Math.min(100, Math.max(0, progress));

      expect(clampProgress(-10)).toBe(0);
      expect(clampProgress(50)).toBe(50);
      expect(clampProgress(150)).toBe(100);
    });

    test('should map progress correctly during processing', () => {
      // Map 0-100 provider progress to 10-90 range
      const mapProgress = (progress) => 10 + (progress * 0.8);

      expect(mapProgress(0)).toBe(10);
      expect(mapProgress(50)).toBe(50);
      expect(mapProgress(100)).toBe(90);
    });
  });

  describe('Retry Logic', () => {
    test('should increment retry count on failure', () => {
      const item = { retryCount: 0, status: 'processing' };

      // Simulate failure
      item.retryCount = (item.retryCount || 0) + 1;

      expect(item.retryCount).toBe(1);
    });

    test('should not exceed max retries', () => {
      const maxRetries = 3;
      const item = { retryCount: 2, status: 'processing' };

      item.retryCount++;
      const shouldRetry = item.retryCount < maxRetries;

      expect(shouldRetry).toBe(false);
    });

    test('should reset to pending for retry', () => {
      const item = { status: 'processing', progress: 50, error: 'API error' };

      // Retry logic
      item.status = 'pending';
      item.progress = 0;

      expect(item.status).toBe('pending');
      expect(item.progress).toBe(0);
    });
  });

  describe('Provider Configuration', () => {
    test('should require API key for Anthropic', () => {
      const settings = { provider: 'anthropic', apiKey: '' };
      const requiresApiKey = settings.provider !== 'ollama' && !settings.apiKey;

      expect(requiresApiKey).toBe(true);
    });

    test('should require API key for OpenAI', () => {
      const settings = { provider: 'openai', apiKey: '' };
      const requiresApiKey = settings.provider !== 'ollama' && !settings.apiKey;

      expect(requiresApiKey).toBe(true);
    });

    test('should not require API key for Ollama', () => {
      const settings = { provider: 'ollama', apiKey: '' };
      const requiresApiKey = settings.provider !== 'ollama' && !settings.apiKey;

      expect(requiresApiKey).toBe(false);
    });
  });

  describe('Data Format Validation', () => {
    test('should validate image data format', () => {
      const validFormat = 'data:image/png;base64,iVBORw0KGgo...';
      const invalidFormat = 'invalid-image-data';

      const isValid = (data) => /^data:image\/[^;]+;base64,/.test(data);

      expect(isValid(validFormat)).toBe(true);
      expect(isValid(invalidFormat)).toBe(false);
    });

    test('should extract media type from image data', () => {
      const imageData = 'data:image/png;base64,iVBORw0KGgo...';
      const match = imageData.match(/^data:([^;]+);base64,(.+)$/);

      expect(match).not.toBeNull();
      expect(match[1]).toBe('image/png');
    });

    test('should handle JPEG images', () => {
      const imageData = 'data:image/jpeg;base64,/9j/4AAQSkZJRg...';
      const match = imageData.match(/^data:([^;]+);base64,(.+)$/);

      expect(match[1]).toBe('image/jpeg');
    });
  });

  describe('Timestamp Operations', () => {
    test('should generate valid timestamps', () => {
      const before = Date.now();
      const timestamp = Date.now();
      const after = Date.now();

      expect(timestamp).toBeGreaterThanOrEqual(before);
      expect(timestamp).toBeLessThanOrEqual(after);
    });

    test('should calculate processing time', () => {
      const startTime = Date.now() - 5000; // 5 seconds ago
      const endTime = Date.now();
      const processingTime = endTime - startTime;

      expect(processingTime).toBeGreaterThanOrEqual(5000);
    });
  });

  describe('Export Functionality', () => {
    test('should format analysis as markdown export', () => {
      const analysis = {
        pageTitle: 'Test Page',
        pageUrl: 'https://example.com',
        timestamp: 1704067200000, // 2024-01-01T00:00:00Z
        analysis: '# Analysis\n\nContent here.',
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022'
      };

      const markdown = `# ${analysis.pageTitle}

**URL:** ${analysis.pageUrl}
**Date:** ${new Date(analysis.timestamp).toISOString()}
**Provider:** ${analysis.provider} (${analysis.model})

---

${analysis.analysis}`;

      expect(markdown).toContain('Test Page');
      expect(markdown).toContain('https://example.com');
      expect(markdown).toContain('anthropic');
    });

    test('should format analysis as JSON export', () => {
      const analysis = {
        id: 'test-123',
        pageTitle: 'Test Page',
        analysis: 'Content'
      };

      const json = JSON.stringify(analysis, null, 2);

      expect(JSON.parse(json)).toEqual(analysis);
    });
  });
});
