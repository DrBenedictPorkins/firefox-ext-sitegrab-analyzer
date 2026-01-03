/**
 * SiteGrab Analyzer - Background Script
 * Manages processing queue, AI provider integration, and storage
 */

'use strict';

// ============================================================================
// STATE MANAGEMENT
// ============================================================================

const state = {
  queue: [],
  processing: false,
  currentItemId: null,
  currentProgress: 0,
  queueStatus: 'idle', // 'idle', 'processing', 'retrying', 'error'
  lastOperation: null,
  retryCountdown: 0,
  nextRetryTime: null,
  countdownInterval: null
};

// Default settings
const DEFAULT_SETTINGS = {
  provider: 'ollama', // 'anthropic', 'openai', 'ollama'
  apiKey: '',
  ollamaUrl: 'http://localhost:11434',
  model: 'mistral-small3.1:latest', // Default Ollama vision model
  saveLocation: 'storage', // Future: 'disk', 'cloud'
  maxConcurrent: 1, // Process one at a time
  autoRetry: true,
  maxRetries: 3,
  maxQueueSize: 3 // Maximum queue capacity
};

// Model configurations for each provider
const MODEL_CONFIGS = {
  anthropic: {
    default: 'claude-3-5-sonnet-20241022',
    models: [
      'claude-3-5-sonnet-20241022',
      'claude-3-opus-20240229',
      'claude-3-sonnet-20240229',
      'claude-3-haiku-20240307'
    ],
    apiUrl: 'https://api.anthropic.com/v1/messages'
  },
  openai: {
    default: 'gpt-4o',
    models: [
      'gpt-4o',
      'gpt-4o-mini',
      'gpt-4-turbo',
      'gpt-4-vision-preview'
    ],
    apiUrl: 'https://api.openai.com/v1/chat/completions'
  },
  ollama: {
    default: 'mistral-small3.1:latest',
    models: [
      'mistral-small3.1:latest',  // Best quality vision
      'llama3.2-vision:11b',
      'llava:7b',
      'minicpm-v:latest',
      'qwen2.5vl:7b',
      'qwen2.5vl:32b',
      'qwen3-vl:8b'
    ],
    apiUrl: null // Set dynamically from settings
  }
};

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Initialize extension on install/update
 */
browser.runtime.onInstalled.addListener(async (details) => {
  console.log('[SiteGrab] Extension installed/updated:', details.reason);

  try {
    // Initialize storage with defaults if not exists
    const storage = await browser.storage.local.get(['settings', 'analyses', 'queue']);

    if (!storage.settings) {
      await browser.storage.local.set({ settings: DEFAULT_SETTINGS });
      console.log('[SiteGrab] Initialized default settings');
    }

    if (!storage.analyses) {
      await browser.storage.local.set({ analyses: [] });
      console.log('[SiteGrab] Initialized analyses storage');
    }

    if (!storage.queue) {
      await browser.storage.local.set({ queue: [] });
      console.log('[SiteGrab] Initialized queue storage');
    } else {
      // Restore queue from storage
      state.queue = storage.queue || [];
      console.log('[SiteGrab] Restored queue from storage:', state.queue.length, 'items');

      // Recovery: Reset any stuck "processing" items back to "pending"
      let recoveredCount = 0;
      for (const item of state.queue) {
        if (item.status === 'processing') {
          item.status = 'pending';
          item.progress = 0;
          recoveredCount++;
        }
      }
      if (recoveredCount > 0) {
        console.log('[SiteGrab] Recovered', recoveredCount, 'stuck processing items');
        await browser.storage.local.set({ queue: state.queue });
      }

      // Initialize queue status
      if (state.queue.length > 0) {
        state.queueStatus = 'idle';
        state.lastOperation = recoveredCount > 0
          ? `Recovered ${recoveredCount} items from interrupted processing`
          : 'Queue restored from storage';
      }

      // Resume processing if there are pending items
      if (state.queue.length > 0 && !state.processing) {
        processQueue();
      }
    }

    // Initialize extension icon
    updateExtensionIcon();
  } catch (error) {
    console.error('[SiteGrab] Initialization error:', error);
  }
});

/**
 * Initialize on browser startup
 */
browser.runtime.onStartup.addListener(async () => {
  console.log('[SiteGrab] Browser started, restoring state');

  try {
    const storage = await browser.storage.local.get(['queue']);
    state.queue = storage.queue || [];

    // Recovery: Reset any stuck "processing" items back to "pending"
    let recoveredCount = 0;
    for (const item of state.queue) {
      if (item.status === 'processing') {
        item.status = 'pending';
        item.progress = 0;
        recoveredCount++;
      }
    }
    if (recoveredCount > 0) {
      console.log('[SiteGrab] Recovered', recoveredCount, 'stuck processing items');
      await browser.storage.local.set({ queue: state.queue });
    }

    // Initialize queue status
    if (state.queue.length > 0) {
      state.queueStatus = 'idle';
      state.lastOperation = recoveredCount > 0
        ? `Recovered ${recoveredCount} items from interrupted processing`
        : 'Queue restored on startup';
    }

    // Initialize extension icon
    updateExtensionIcon();

    if (state.queue.length > 0 && !state.processing) {
      console.log('[SiteGrab] Resuming queue processing');
      processQueue();
    }
  } catch (error) {
    console.error('[SiteGrab] Startup restoration error:', error);
  }
});

// ============================================================================
// MESSAGE HANDLING
// ============================================================================

/**
 * Handle messages from content scripts and popup
 */
browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[SiteGrab] Received message:', message.type, 'from:', sender.tab?.id || 'popup');

  switch (message.type) {
    case 'regionCaptured':
      handleRegionCaptured(message.data, sender).then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error handling regionCaptured:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true; // Keep channel open for async response

    case 'getQueueStatus':
      handleGetQueueStatus().then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error getting queue status:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;

    case 'cancelItem':
      handleCancelItem(message.itemId).then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error canceling item:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;

    case 'clearQueue':
      handleClearQueue().then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error clearing queue:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;

    case 'getAnalyses':
      handleGetAnalyses(message.limit, message.offset).then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error getting analyses:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;

    case 'deleteAnalysis':
      handleDeleteAnalysis(message.analysisId).then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error deleting analysis:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;

    case 'getSettings':
      handleGetSettings().then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error getting settings:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;

    case 'saveSettings':
      handleSaveSettings(message.settings).then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error saving settings:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;

    case 'testConnection':
      handleTestConnection(message.provider, message.settings).then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error testing connection:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;

    case 'TEST_CONNECTION':
      handleTestConnection(message.data.provider, message.data).then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error testing connection:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;

    case 'SETTINGS_UPDATED':
      handleSettingsUpdated(message.data).then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error handling settings update:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;

    case 'CLEAR_ANALYSES':
      handleClearAnalyses().then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error clearing analyses:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;

    case 'markItemForDeletion':
      handleMarkItemForDeletion(message.itemId).then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error marking item for deletion:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;

    case 'getExtendedQueueStatus':
      handleGetExtendedQueueStatus().then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error getting extended queue status:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;

    case 'clearMarkedItems':
      handleClearMarkedItems(message.itemIds).then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error clearing marked items:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;

    case 'generateReport':
      handleGenerateReport(message.analyses).then(sendResponse).catch(error => {
        console.error('[SiteGrab] Error generating report:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;

    default:
      console.warn('[SiteGrab] Unknown message type:', message.type);
      sendResponse({ success: false, error: 'Unknown message type' });
      return false;
  }
});

// ============================================================================
// MESSAGE HANDLERS
// ============================================================================

/**
 * Handle regionCaptured message - add to queue
 */
async function handleRegionCaptured(data, sender) {
  // Check queue size limit
  const storage = await browser.storage.local.get('settings');
  const settings = { ...DEFAULT_SETTINGS, ...storage.settings };

  if (state.queue.length >= settings.maxQueueSize) {
    console.warn('[SiteGrab] Queue is full:', state.queue.length, '>=', settings.maxQueueSize);
    return {
      success: false,
      error: 'Queue is full',
      queueFull: true
    };
  }

  const itemId = generateId();
  const timestamp = Date.now();

  // Capture the visible tab
  let imageData = data.imageData;
  if (!imageData && sender.tab?.id) {
    try {
      const fullScreenshot = await browser.tabs.captureVisibleTab(sender.tab.windowId, {
        format: 'png'
      });

      // Crop to the selected region
      if (data.bounds && fullScreenshot) {
        imageData = await cropImage(fullScreenshot, data.bounds, data.viewport);
      } else {
        imageData = fullScreenshot;
      }
    } catch (error) {
      console.error('[SiteGrab] Screenshot capture error:', error);
      return { success: false, error: 'Failed to capture screenshot: ' + error.message };
    }
  }

  if (!imageData) {
    return { success: false, error: 'No image data available' };
  }

  // Debug: Create hash to track image through pipeline
  const captureMatch = imageData.match(/^data:[^;]+;base64,(.+)$/);
  const captureBase64 = captureMatch ? captureMatch[1] : '';
  const captureHash = captureBase64.length + '-' + captureBase64.substring(0, 20) + '-' + captureBase64.substring(captureBase64.length - 20);
  console.log('[SiteGrab] Captured image hash:', captureHash);

  const queueItem = {
    id: itemId,
    timestamp,
    status: 'pending', // 'pending', 'processing', 'completed', 'failed', 'cancelled'
    progress: 0,
    imageData: imageData,
    metadata: data.domMetadata || data.metadata || {},
    pageUrl: sender.tab?.url || data.pageUrl || '',
    pageTitle: sender.tab?.title || data.pageTitle || '',
    retryCount: 0,
    retryAttempt: 0, // Track retry attempts for exponential backoff
    markedForDeletion: false,
    error: null
  };

  state.queue.push(queueItem);

  // Update state
  state.lastOperation = 'Added item to queue';

  // Persist queue to storage
  await persistQueue();

  // Broadcast queue update
  broadcastQueueUpdate();

  // Start processing if not already processing
  if (!state.processing) {
    processQueue();
  }

  return { success: true, itemId, queuePosition: state.queue.length };
}

/**
 * Crop image to specified bounds
 * bounds are absolute page coordinates, viewport contains scroll offsets
 */
async function cropImage(dataUrl, bounds, viewport) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        // Convert absolute bounds to viewport-relative coordinates
        // since captureVisibleTab captures only the visible viewport
        const viewportX = bounds.x - (viewport?.scrollX || 0);
        const viewportY = bounds.y - (viewport?.scrollY || 0);

        // Calculate scale factor (screenshot might be at device pixel ratio)
        const scaleX = img.width / (viewport?.width || img.width);
        const scaleY = img.height / (viewport?.height || img.height);

        // Create canvas for cropping
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bounds.width * scaleX);
        canvas.height = Math.round(bounds.height * scaleY);

        const ctx = canvas.getContext('2d');

        // Draw cropped region using viewport-relative coordinates
        ctx.drawImage(
          img,
          Math.round(viewportX * scaleX),
          Math.round(viewportY * scaleY),
          Math.round(bounds.width * scaleX),
          Math.round(bounds.height * scaleY),
          0,
          0,
          canvas.width,
          canvas.height
        );

        resolve(canvas.toDataURL('image/png'));
      } catch (error) {
        reject(error);
      }
    };
    img.onerror = () => reject(new Error('Failed to load image for cropping'));
    img.src = dataUrl;
  });
}

/**
 * Handle getQueueStatus message
 */
async function handleGetQueueStatus() {
  return {
    success: true,
    queue: state.queue.map(item => ({
      id: item.id,
      timestamp: item.timestamp,
      status: item.status,
      progress: item.progress,
      pageUrl: item.pageUrl,
      pageTitle: item.pageTitle,
      error: item.error
    })),
    processing: state.processing,
    currentItemId: state.currentItemId,
    currentProgress: state.currentProgress
  };
}

/**
 * Handle getExtendedQueueStatus message
 */
async function handleGetExtendedQueueStatus() {
  return {
    success: true,
    queue: state.queue.map(item => ({
      id: item.id,
      timestamp: item.timestamp,
      status: item.status,
      progress: item.progress,
      pageUrl: item.pageUrl,
      pageTitle: item.pageTitle,
      error: item.error,
      retryAttempt: item.retryAttempt || 0,
      retryCountdown: item.retryCountdown || 0,
      markedForDeletion: item.markedForDeletion || false
    })),
    processing: state.processing,
    currentItemId: state.currentItemId,
    currentProgress: state.currentProgress,
    queueStatus: state.queueStatus,
    lastOperation: state.lastOperation,
    retryCountdown: state.retryCountdown,
    nextRetryTime: state.nextRetryTime,
    queueFull: state.queue.length >= (DEFAULT_SETTINGS.maxQueueSize || 20)
  };
}

/**
 * Handle markItemForDeletion message
 */
async function handleMarkItemForDeletion(itemId) {
  const item = state.queue.find(i => i.id === itemId);

  if (!item) {
    return { success: false, error: 'Item not found in queue' };
  }

  // Toggle deletion flag
  item.markedForDeletion = !item.markedForDeletion;

  state.lastOperation = item.markedForDeletion
    ? `Marked item ${itemId} for deletion`
    : `Unmarked item ${itemId} for deletion`;

  await persistQueue();
  broadcastQueueUpdate();

  return {
    success: true,
    itemId,
    markedForDeletion: item.markedForDeletion
  };
}

/**
 * Handle clearMarkedItems message - remove all items marked for deletion
 */
async function handleClearMarkedItems(itemIds) {
  if (!itemIds || itemIds.length === 0) {
    // If no specific IDs, remove all marked items
    const beforeCount = state.queue.length;
    state.queue = state.queue.filter(item => !item.markedForDeletion);
    const removedCount = beforeCount - state.queue.length;

    if (removedCount > 0) {
      state.lastOperation = `Removed ${removedCount} marked items`;
      await persistQueue();
      broadcastQueueUpdate();
    }

    return { success: true, removedCount };
  }

  // Remove specific items by ID
  const beforeCount = state.queue.length;
  state.queue = state.queue.filter(item => !itemIds.includes(item.id));
  const removedCount = beforeCount - state.queue.length;

  if (removedCount > 0) {
    state.lastOperation = `Removed ${removedCount} items`;
    await persistQueue();
    broadcastQueueUpdate();
  }

  return { success: true, removedCount };
}

/**
 * Handle cancelItem message
 */
async function handleCancelItem(itemId) {
  const itemIndex = state.queue.findIndex(item => item.id === itemId);

  if (itemIndex === -1) {
    return { success: false, error: 'Item not found in queue' };
  }

  const item = state.queue[itemIndex];

  if (item.status === 'completed') {
    return { success: false, error: 'Cannot cancel completed item' };
  }

  // If currently processing, mark for cancellation
  if (item.status === 'processing' && state.currentItemId === itemId) {
    item.status = 'cancelled';
    item.error = 'Cancelled by user';
    await persistQueue();
    broadcastQueueUpdate();
    return { success: true, message: 'Item marked for cancellation' };
  }

  // Remove from queue if pending
  if (item.status === 'pending') {
    state.queue.splice(itemIndex, 1);
    await persistQueue();
    broadcastQueueUpdate();
    return { success: true, message: 'Item removed from queue' };
  }

  return { success: false, error: 'Item cannot be cancelled in current state' };
}

/**
 * Handle clearQueue message
 */
async function handleClearQueue() {
  // Remove all pending and failed items
  const removedCount = state.queue.length;
  state.queue = state.queue.filter(item =>
    item.status === 'processing' || item.status === 'completed'
  );

  await persistQueue();
  broadcastQueueUpdate();

  return {
    success: true,
    message: `Removed ${removedCount - state.queue.length} items from queue`
  };
}

/**
 * Handle getAnalyses message
 */
async function handleGetAnalyses(limit = 50, offset = 0) {
  const storage = await browser.storage.local.get('analyses');
  const analyses = storage.analyses || [];

  // Sort by timestamp descending (newest first)
  const sortedAnalyses = analyses.sort((a, b) => b.timestamp - a.timestamp);

  // Apply pagination
  const paginatedAnalyses = sortedAnalyses.slice(offset, offset + limit);

  return {
    success: true,
    analyses: paginatedAnalyses,
    total: sortedAnalyses.length,
    limit,
    offset
  };
}

/**
 * Handle deleteAnalysis message
 */
async function handleDeleteAnalysis(analysisId) {
  const storage = await browser.storage.local.get('analyses');
  const analyses = storage.analyses || [];

  const index = analyses.findIndex(a => a.id === analysisId);

  if (index === -1) {
    return { success: false, error: 'Analysis not found' };
  }

  analyses.splice(index, 1);
  await browser.storage.local.set({ analyses });

  return { success: true, message: 'Analysis deleted' };
}

/**
 * Handle getSettings message
 */
async function handleGetSettings() {
  const storage = await browser.storage.local.get('settings');
  const settings = { ...DEFAULT_SETTINGS, ...storage.settings };

  return {
    success: true,
    settings,
    modelConfigs: MODEL_CONFIGS
  };
}

/**
 * Handle saveSettings message
 */
async function handleSaveSettings(newSettings) {
  const storage = await browser.storage.local.get('settings');
  const settings = { ...DEFAULT_SETTINGS, ...storage.settings, ...newSettings };

  // Validate settings
  if (!settings.provider || !['anthropic', 'openai', 'ollama'].includes(settings.provider)) {
    return { success: false, error: 'Invalid provider' };
  }

  if (settings.provider !== 'ollama' && !settings.apiKey) {
    return { success: false, error: 'API key required for this provider' };
  }

  await browser.storage.local.set({ settings });

  return { success: true, message: 'Settings saved successfully' };
}

/**
 * Handle testConnection message - verify API connectivity
 */
async function handleTestConnection(provider, settings) {
  try {
    const testSettings = { ...DEFAULT_SETTINGS, ...settings, provider };

    // Create a simple test request (50x50 blue image - small images crash some models)
    const testImageData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADIAAAAyCAIAAACRXR/mAAAAQklEQVR4nO3OQQ0AIAwAsYnFEjLnARnco0kFdM7doPk+0NLS0tLSatDS0irQ0tIq0NLSKtDS0irQ0tIq0NLSKoi2HkDliycSsGbVAAAAAElFTkSuQmCC';

    const result = await analyzeWithAI(
      testImageData,
      { testElement: 'connection test' },
      'https://example.com',
      'Test Page',
      testSettings
    );

    return {
      success: true,
      message: 'Connection successful',
      provider,
      model: testSettings.model
    };
  } catch (error) {
    return {
      success: false,
      error: error.message,
      provider
    };
  }
}

/**
 * Handle settingsUpdated message - refresh cached settings
 */
async function handleSettingsUpdated(newSettings) {
  console.log('[SiteGrab] Settings updated, refreshing configuration');

  try {
    // Settings are already saved by options page, just acknowledge
    return {
      success: true,
      message: 'Settings updated successfully'
    };
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Handle clearAnalyses message - delete all stored analyses
 */
async function handleClearAnalyses() {
  try {
    await browser.storage.local.set({ analyses: [] });
    console.log('[SiteGrab] All analyses cleared');

    return {
      success: true,
      message: 'All analyses cleared successfully'
    };
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Handle generateReport - synthesize selected analyses into a report
 */
async function handleGenerateReport(analyses) {
  if (!analyses || analyses.length === 0) {
    return { success: false, error: 'No analyses provided' };
  }

  console.log('[SiteGrab] Generating report from', analyses.length, 'analyses');

  try {
    // Get settings for LLM provider
    const storage = await browser.storage.local.get('settings');
    const settings = { ...DEFAULT_SETTINGS, ...storage.settings };

    // Build the report prompt
    const prompt = buildReportPrompt(analyses);

    // Call the appropriate provider (text-only, no images)
    let report;
    switch (settings.provider) {
      case 'anthropic':
        report = await generateReportWithAnthropic(prompt, settings);
        break;
      case 'openai':
        report = await generateReportWithOpenAI(prompt, settings);
        break;
      case 'ollama':
      default:
        report = await generateReportWithOllama(prompt, settings);
        break;
    }

    return {
      success: true,
      report: report.markdown,
      provider: settings.provider,
      model: settings.model
    };
  } catch (error) {
    console.error('[SiteGrab] Report generation error:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Build prompt for report synthesis
 */
function buildReportPrompt(analyses) {
  let prompt = `You are synthesizing information from multiple web page snippets into a cohesive report.

**Instructions:**
1. Create a summary that synthesizes the key information across all snippets
2. Identify common themes, patterns, or connections
3. Cite sources using [1], [2], etc. notation
4. Keep the report concise but comprehensive
5. Use markdown formatting

**Snippets to synthesize:**

`;

  analyses.forEach((analysis, index) => {
    const num = index + 1;
    prompt += `---
## Snippet [${num}]
**Source:** ${analysis.pageTitle || 'Untitled'}
**URL:** ${analysis.pageUrl}

${analysis.analysis}

`;
  });

  prompt += `---

**Now write a synthesized report based on these snippets. Include a "Sources" section at the end listing all URLs with their reference numbers.**`;

  return prompt;
}

/**
 * Generate report with Ollama (text-only)
 */
async function generateReportWithOllama(prompt, settings) {
  const ollamaUrl = settings.ollamaUrl || DEFAULT_SETTINGS.ollamaUrl;
  const apiUrl = `${ollamaUrl}/api/generate`;

  const requestBody = {
    model: settings.model || MODEL_CONFIGS.ollama.default,
    prompt: prompt,
    stream: false,
    keep_alive: '5m',
    options: {
      num_ctx: 8192,          // Larger context for multiple snippets
      temperature: 0.3,       // Slightly higher for synthesis
      num_predict: 1500,      // More tokens for report
      repeat_penalty: 1.2
    }
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 120000); // 2 minute timeout for longer generation

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody),
    signal: controller.signal
  }).finally(() => clearTimeout(timeoutId));

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(`Ollama API error: ${response.status} - ${errorData.error || response.statusText}`);
  }

  const data = await response.json();
  return { markdown: data.response || 'No report generated' };
}

/**
 * Generate report with Anthropic (text-only)
 */
async function generateReportWithAnthropic(prompt, settings) {
  const response = await fetch(MODEL_CONFIGS.anthropic.apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': settings.apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: settings.model || MODEL_CONFIGS.anthropic.default,
      max_tokens: 2000,
      messages: [{
        role: 'user',
        content: prompt
      }]
    })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(`Anthropic API error: ${response.status} - ${errorData.error?.message || response.statusText}`);
  }

  const data = await response.json();
  const markdown = data.content?.[0]?.text || 'No report generated';
  return { markdown };
}

/**
 * Generate report with OpenAI (text-only)
 */
async function generateReportWithOpenAI(prompt, settings) {
  const response = await fetch(MODEL_CONFIGS.openai.apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${settings.apiKey}`
    },
    body: JSON.stringify({
      model: settings.model || MODEL_CONFIGS.openai.default,
      max_tokens: 2000,
      messages: [{
        role: 'user',
        content: prompt
      }]
    })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(`OpenAI API error: ${response.status} - ${errorData.error?.message || response.statusText}`);
  }

  const data = await response.json();
  const markdown = data.choices?.[0]?.message?.content || 'No report generated';
  return { markdown };
}

// ============================================================================
// QUEUE PROCESSING
// ============================================================================

/**
 * Calculate exponential backoff delay
 * 1s -> 2s -> 4s -> 8s -> 16s (capped at 16s)
 */
function calculateBackoffDelay(retryAttempt) {
  const baseDelay = 1000; // 1 second
  const maxDelay = 16000; // 16 seconds cap
  const delay = Math.min(baseDelay * Math.pow(2, retryAttempt), maxDelay);
  return delay;
}

/**
 * Clean up items marked for deletion
 * Returns true if queue has items remaining, false if empty
 */
function removeMarkedItems() {
  const beforeCount = state.queue.length;
  state.queue = state.queue.filter(item => !item.markedForDeletion);
  const removedCount = beforeCount - state.queue.length;

  if (removedCount > 0) {
    console.log('[SiteGrab] Removed', removedCount, 'items marked for deletion');
    state.lastOperation = `Removed ${removedCount} marked items`;
    persistQueue();
  }

  return state.queue.length > 0;
}

/**
 * Start countdown timer for retry
 */
function startRetryCountdown(delayMs, retryingItemId) {
  // Clear existing countdown
  if (state.countdownInterval) {
    clearInterval(state.countdownInterval);
  }

  state.nextRetryTime = Date.now() + delayMs;
  state.retryCountdown = Math.ceil(delayMs / 1000);
  state.queueStatus = 'retrying';

  updateExtensionIcon();
  broadcastQueueUpdate();

  // Update countdown every second
  state.countdownInterval = setInterval(() => {
    const remaining = state.nextRetryTime - Date.now();
    if (remaining <= 0) {
      clearInterval(state.countdownInterval);
      state.countdownInterval = null;
      state.retryCountdown = 0;
      state.nextRetryTime = null;
      // Reset ONLY the specific retrying item to pending
      const item = state.queue.find(i => i.id === retryingItemId);
      if (item && item.status === 'retrying') {
        item.status = 'pending';
        item.retryCountdown = 0;
      }
      broadcastQueueUpdate(); // Notify popup countdown finished
    } else {
      state.retryCountdown = Math.ceil(remaining / 1000);
      // Update ONLY the specific retrying item's countdown
      const item = state.queue.find(i => i.id === retryingItemId);
      if (item && item.status === 'retrying') {
        item.retryCountdown = state.retryCountdown;
      }
      broadcastQueueUpdate();
    }
  }, 1000);
}

/**
 * Process queue items sequentially with exponential backoff retry
 */
async function processQueue() {
  if (state.processing) {
    console.log('[SiteGrab] Already processing queue');
    return;
  }

  // Remove items marked for deletion FIRST
  if (!removeMarkedItems()) {
    console.log('[SiteGrab] Queue is empty after removing marked items');
    state.processing = false;
    state.currentItemId = null;
    state.currentProgress = 0;
    state.queueStatus = 'idle';
    state.lastOperation = 'Queue empty';
    updateExtensionIcon();
    broadcastQueueUpdate();
    return;
  }

  state.processing = true;

  // Find next item to process (pending or retrying with countdown expired)
  let nextItem = state.queue.find(item => item.status === 'pending');

  // Also check for 'retrying' items whose countdown may have finished
  if (!nextItem) {
    nextItem = state.queue.find(item => item.status === 'retrying');
    if (nextItem) {
      // Reset to pending so it can be processed
      nextItem.status = 'pending';
      nextItem.retryCountdown = 0;
    }
  }

  if (!nextItem) {
    console.log('[SiteGrab] No pending items in queue');
    state.processing = false;
    state.currentItemId = null;
    state.currentProgress = 0;
    state.queueStatus = 'idle';
    state.lastOperation = 'All items processed';
    updateExtensionIcon();
    broadcastQueueUpdate();
    return;
  }

  // Debug: Log hash at processing time to verify correct image is used
  const procMatch = nextItem.imageData?.match(/^data:[^;]+;base64,(.+)$/);
  const procBase64 = procMatch ? procMatch[1] : '';
  const procHash = procBase64.length + '-' + procBase64.substring(0, 20) + '-' + procBase64.substring(procBase64.length - 20);
  console.log('[SiteGrab] Processing item:', nextItem.id, 'imageHash:', procHash);

  state.currentItemId = nextItem.id;
  state.queueStatus = 'processing';
  nextItem.status = 'processing';
  nextItem.progress = 0;
  state.lastOperation = `Processing item ${nextItem.id}`;

  updateExtensionIcon();
  await persistQueue();
  broadcastQueueUpdate();

  try {
    // Get current settings
    const storage = await browser.storage.local.get('settings');
    const settings = { ...DEFAULT_SETTINGS, ...storage.settings };

    // Validate settings
    if (settings.provider !== 'ollama' && !settings.apiKey) {
      throw new Error(`API key not configured for ${settings.provider}`);
    }

    // Update progress: Starting analysis
    await updateProgress(nextItem, 10);

    // Analyze with AI
    const analysis = await analyzeWithAI(
      nextItem.imageData,
      nextItem.metadata,
      nextItem.pageUrl,
      nextItem.pageTitle,
      settings,
      (progress) => updateProgress(nextItem, 10 + (progress * 0.8)) // Map 0-100 to 10-90
    );

    // Check if item was marked for deletion during processing
    if (nextItem.markedForDeletion) {
      console.log('[SiteGrab] Item completed but marked for deletion, not saving:', nextItem.id);
      state.queue = state.queue.filter(item => item.id !== nextItem.id);
      state.lastOperation = 'Item deleted after completion';
    } else {
      // Update progress: Saving results
      await updateProgress(nextItem, 90);

      // Save analysis
      const analysisId = await saveAnalysis({
        id: generateId(),
        timestamp: Date.now(),
        imageData: nextItem.imageData,
        analysis: analysis.markdown,
        metadata: nextItem.metadata,
        pageUrl: nextItem.pageUrl,
        pageTitle: nextItem.pageTitle,
        provider: settings.provider,
        model: settings.model,
        processingTime: Date.now() - nextItem.timestamp
      });

      // Mark as completed
      nextItem.status = 'completed';
      nextItem.progress = 100;
      nextItem.analysisId = analysisId;
      state.lastOperation = `Completed item ${nextItem.id}`;

      console.log('[SiteGrab] Item completed:', nextItem.id);

      // Notify popup that analysis is complete so it can refresh the list
      browser.runtime.sendMessage({ type: 'analysisComplete', analysisId }).catch(() => {
        // Popup might not be open, ignore error
      });
    }

    // Reset retry count on success
    nextItem.retryAttempt = 0;

    // Remove completed item from queue (it's now in analyses storage)
    state.queue = state.queue.filter(item => item.id !== nextItem.id);

  } catch (error) {
    console.error('[SiteGrab] Processing error:', error);

    nextItem.error = error.message;
    nextItem.retryCount = (nextItem.retryCount || 0) + 1;
    nextItem.retryAttempt = (nextItem.retryAttempt || 0) + 1;

    // Calculate exponential backoff delay
    const delayMs = calculateBackoffDelay(nextItem.retryAttempt - 1);
    const delaySec = Math.ceil(delayMs / 1000);

    console.log(`[SiteGrab] Error on item ${nextItem.id}, retry attempt ${nextItem.retryAttempt}, waiting ${delaySec}s before retry`);

    // Always retry with exponential backoff (infinite retries)
    nextItem.status = 'retrying';
    nextItem.progress = 0;
    nextItem.retryCountdown = delaySec;
    state.queueStatus = 'retrying';
    state.lastOperation = `Error: ${error.message}. Retrying in ${delaySec}s`;

    // Keep processing = true to prevent new items from starting during retry
    // But clear currentItemId so we know we're in retry wait state
    state.currentItemId = null;
    state.currentProgress = 0;

    await persistQueue();
    updateExtensionIcon();
    broadcastQueueUpdate();

    // Start countdown timer for UI updates
    startRetryCountdown(delayMs, nextItem.id);

    // Wait for delay, then retry
    await new Promise(resolve => setTimeout(resolve, delayMs));

    // Clear countdown interval
    if (state.countdownInterval) {
      clearInterval(state.countdownInterval);
      state.countdownInterval = null;
    }
    state.retryCountdown = 0;
    state.nextRetryTime = null;

    // Reset THIS item's status to pending before retrying
    nextItem.status = 'pending';
    nextItem.retryCountdown = 0;
    state.queueStatus = 'idle'; // Will become 'processing' when processQueue starts
    state.processing = false; // Allow processQueue to run

    await persistQueue();
    broadcastQueueUpdate();

    // Process queue again
    processQueue();
    return;
  }

  await persistQueue();
  updateExtensionIcon();
  broadcastQueueUpdate();

  // Continue processing next item
  state.processing = false;
  state.currentItemId = null;
  state.currentProgress = 0;

  // Small delay before processing next item
  setTimeout(() => processQueue(), 500);
}

/**
 * Update progress for a queue item
 */
async function updateProgress(item, progress) {
  item.progress = Math.min(100, Math.max(0, progress));
  state.currentProgress = item.progress;

  await persistQueue();
  broadcastQueueUpdate();
}

// ============================================================================
// AI PROVIDER INTEGRATION
// ============================================================================

/**
 * Analyze image with configured AI provider
 */
async function analyzeWithAI(imageData, metadata, pageUrl, pageTitle, settings, onProgress) {
  console.log('[SiteGrab] Analyzing with provider:', settings.provider);

  switch (settings.provider) {
    case 'anthropic':
      return await analyzeWithAnthropic(imageData, metadata, pageUrl, pageTitle, settings, onProgress);

    case 'openai':
      return await analyzeWithOpenAI(imageData, metadata, pageUrl, pageTitle, settings, onProgress);

    case 'ollama':
      return await analyzeWithOllama(imageData, metadata, pageUrl, pageTitle, settings, onProgress);

    default:
      throw new Error(`Unknown provider: ${settings.provider}`);
  }
}

/**
 * Analyze with Anthropic Claude API
 */
async function analyzeWithAnthropic(imageData, metadata, pageUrl, pageTitle, settings, onProgress) {
  if (onProgress) onProgress(20);

  // Extract base64 image data and media type
  const imageMatch = imageData.match(/^data:([^;]+);base64,(.+)$/);
  if (!imageMatch) {
    throw new Error('Invalid image data format');
  }

  const mediaType = imageMatch[1];
  const base64Data = imageMatch[2];

  // Build prompt
  const prompt = buildAnalysisPrompt(metadata, pageUrl, pageTitle, settings);

  if (onProgress) onProgress(30);

  const requestBody = {
    model: settings.model || MODEL_CONFIGS.anthropic.default,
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
            text: prompt
          }
        ]
      }
    ]
  };

  if (onProgress) onProgress(40);

  const response = await fetch(MODEL_CONFIGS.anthropic.apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': settings.apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify(requestBody)
  });

  if (onProgress) onProgress(80);

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(`Anthropic API error: ${response.status} - ${errorData.error?.message || response.statusText}`);
  }

  const data = await response.json();

  if (onProgress) onProgress(100);

  // Extract markdown from response
  const markdown = data.content?.[0]?.text || 'No analysis generated';

  return {
    markdown,
    rawResponse: data,
    provider: 'anthropic',
    model: settings.model
  };
}

/**
 * Analyze with OpenAI GPT-4 Vision API
 */
async function analyzeWithOpenAI(imageData, metadata, pageUrl, pageTitle, settings, onProgress) {
  if (onProgress) onProgress(20);

  // Build prompt
  const prompt = buildAnalysisPrompt(metadata, pageUrl, pageTitle, settings);

  if (onProgress) onProgress(30);

  const requestBody = {
    model: settings.model || MODEL_CONFIGS.openai.default,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: prompt
          },
          {
            type: 'image_url',
            image_url: {
              url: imageData,
              detail: 'high'
            }
          }
        ]
      }
    ],
    max_tokens: 4096
  };

  if (onProgress) onProgress(40);

  const response = await fetch(MODEL_CONFIGS.openai.apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${settings.apiKey}`
    },
    body: JSON.stringify(requestBody)
  });

  if (onProgress) onProgress(80);

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(`OpenAI API error: ${response.status} - ${errorData.error?.message || response.statusText}`);
  }

  const data = await response.json();

  if (onProgress) onProgress(100);

  // Extract markdown from response
  const markdown = data.choices?.[0]?.message?.content || 'No analysis generated';

  return {
    markdown,
    rawResponse: data,
    provider: 'openai',
    model: settings.model
  };
}

/**
 * Analyze with Ollama local API
 */
async function analyzeWithOllama(imageData, metadata, pageUrl, pageTitle, settings, onProgress) {
  if (onProgress) onProgress(20);

  // Extract base64 image data
  const imageMatch = imageData.match(/^data:[^;]+;base64,(.+)$/);
  if (!imageMatch) {
    throw new Error('Invalid image data format');
  }

  const base64Data = imageMatch[1];

  // Debug: Create a simple hash to identify unique images
  const imageHash = base64Data.length + '-' + base64Data.substring(0, 20) + '-' + base64Data.substring(base64Data.length - 20);
  console.log('[SiteGrab] Ollama analysis - imageHash:', imageHash, 'pageTitle:', pageTitle);

  // Build prompt
  const prompt = buildAnalysisPrompt(metadata, pageUrl, pageTitle, settings);

  if (onProgress) onProgress(30);

  const ollamaUrl = settings.ollamaUrl || DEFAULT_SETTINGS.ollamaUrl;
  const apiUrl = `${ollamaUrl}/api/generate`;

  const requestBody = {
    model: settings.model || MODEL_CONFIGS.ollama.default,
    prompt: prompt,
    images: [base64Data],
    stream: false,
    keep_alive: '5m',
    options: {
      num_ctx: 4096,           // Larger context for detailed prompts
      temperature: 0.1,        // Low temp for consistent factual output
      num_predict: 800,        // Max tokens for analysis
      repeat_penalty: 1.3,     // Penalize repetition to prevent loops
      repeat_last_n: 128       // Look back 128 tokens for repetition
    }
  };

  if (onProgress) onProgress(40);

  // Use AbortController for timeout (vision models need longer for inference)
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60000); // 60 second timeout

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(requestBody),
    signal: controller.signal
  }).finally(() => clearTimeout(timeoutId));

  if (onProgress) onProgress(80);

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(`Ollama API error: ${response.status} - ${errorData.error || response.statusText}`);
  }

  const data = await response.json();

  if (onProgress) onProgress(100);

  // Extract markdown from response
  const markdown = data.response || 'No analysis generated';

  return {
    markdown,
    rawResponse: data,
    provider: 'ollama',
    model: settings.model
  };
}

// Default prompt for OCR-focused extraction
const DEFAULT_PROMPT = `Analyze this screenshot and extract information to make it searchable and findable later.

**Your task:**
1. **OCR Text**: Extract ALL visible text accurately, preserving important formatting
2. **Description**: Write a concise description (2-3 sentences) that answers: "What would help someone find this screenshot later?"
3. **Tags**: List 5-10 relevant keywords/tags for search (comma-separated)

**Output format:**
Description: [Your 2-3 sentence description focusing on what makes this content identifiable and findable]

Text Content:
[All extracted text, preserving structure where meaningful]

Tags: [tag1, tag2, tag3, ...]`;

/**
 * Build analysis prompt with context
 * Uses custom prompt from settings or falls back to default
 */
function buildAnalysisPrompt(metadata, pageUrl, pageTitle, settings) {
  // Use custom prompt from settings, or default
  let basePrompt = (settings && settings.promptTemplate) ? settings.promptTemplate : DEFAULT_PROMPT;

  // Add source context
  let prompt = basePrompt + `\n\n**Source:** ${pageTitle || 'Unknown'} (${pageUrl || 'No URL'})`;

  // Add metadata if enabled and available
  if (settings?.includeDomMetadata !== false && metadata && Object.keys(metadata).length > 0) {
    const metaStr = Object.entries(metadata)
      .filter(([_, v]) => v)
      .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
      .join(', ');
    if (metaStr) {
      prompt += `\n\n**Element context:** ${metaStr}`;
    }
  }

  return prompt;
}

// ============================================================================
// STORAGE OPERATIONS
// ============================================================================

/**
 * Save analysis to storage
 */
async function saveAnalysis(analysis) {
  const storage = await browser.storage.local.get('analyses');
  const analyses = storage.analyses || [];

  analyses.push(analysis);

  await browser.storage.local.set({ analyses });

  console.log('[SiteGrab] Analysis saved:', analysis.id);

  return analysis.id;
}

/**
 * Persist queue to storage
 */
async function persistQueue() {
  try {
    await browser.storage.local.set({ queue: state.queue });
  } catch (error) {
    console.error('[SiteGrab] Error persisting queue:', error);
  }
}

// ============================================================================
// UTILITIES
// ============================================================================

/**
 * Generate unique ID
 */
function generateId() {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Update extension icon based on queue status
 */
function updateExtensionIcon() {
  // Set badge based on queue status
  if (state.queueStatus === 'retrying' || state.queueStatus === 'error') {
    // Warning state - orange badge with "!"
    browser.browserAction.setBadgeBackgroundColor({ color: '#FFA500' });
    browser.browserAction.setBadgeText({ text: '!' });
  } else if (state.queueStatus === 'processing') {
    // Processing state - green badge
    browser.browserAction.setBadgeBackgroundColor({ color: '#10B981' });
    browser.browserAction.setBadgeText({ text: '' });
  } else {
    // Idle state - clear badge
    browser.browserAction.setBadgeText({ text: '' });
  }
}

/**
 * Broadcast queue update to all extension contexts
 */
function broadcastQueueUpdate() {
  // Calculate queueFull status
  const maxQueueSize = DEFAULT_SETTINGS.maxQueueSize;
  const queueFull = state.queue.filter(item => item.status !== 'completed').length >= maxQueueSize;

  const update = {
    type: 'extendedQueueUpdate',
    queue: state.queue.map(item => ({
      id: item.id,
      timestamp: item.timestamp,
      status: item.status,
      progress: item.progress,
      pageUrl: item.pageUrl,
      pageTitle: item.pageTitle,
      error: item.error,
      retryAttempt: item.retryAttempt || 0,
      retryCountdown: item.retryCountdown || 0,
      markedForDeletion: item.markedForDeletion || false
    })),
    processing: state.processing,
    currentItemId: state.currentItemId,
    currentProgress: state.currentProgress,
    queueStatus: state.queueStatus,
    lastOperation: state.lastOperation,
    retryCountdown: state.retryCountdown,
    nextRetryTime: state.nextRetryTime,
    queueFull: queueFull
  };

  // Send to popup (if open)
  browser.runtime.sendMessage(update).catch(() => {
    // Popup might not be open, ignore error
  });
}

// ////////////////////////////////////////////////////////////////////////////
// DEBUG HARNESS START - Remove this entire section for production
// ////////////////////////////////////////////////////////////////////////////

let debugDumpInterval = null;

/**
 * Generate internal state dump as markdown
 */
async function generateInternalsDump() {
  const timestamp = new Date().toISOString();
  const storage = await browser.storage.local.get(['settings', 'analyses', 'queue']);

  // Get settings
  const settings = { ...DEFAULT_SETTINGS, ...storage.settings };

  // Get analyses
  const analyses = storage.analyses || [];

  // Build markdown
  let md = `# SiteGrab Analyzer - Internals Dump\n\n`;
  md += `**Generated:** ${timestamp}\n\n`;

  // Runtime State
  md += `## Runtime State\n\n`;
  md += `| Property | Value |\n`;
  md += `|----------|-------|\n`;
  md += `| processing | \`${state.processing}\` |\n`;
  md += `| currentItemId | \`${state.currentItemId || 'null'}\` |\n`;
  md += `| currentProgress | \`${state.currentProgress}\` |\n`;
  md += `| queueStatus | \`${state.queueStatus}\` |\n`;
  md += `| lastOperation | \`${state.lastOperation || 'null'}\` |\n`;
  md += `| retryCountdown | \`${state.retryCountdown}\` |\n`;
  md += `| nextRetryTime | \`${state.nextRetryTime ? new Date(state.nextRetryTime).toISOString() : 'null'}\` |\n`;
  md += `| countdownInterval | \`${state.countdownInterval ? 'active' : 'null'}\` |\n`;
  md += `| queue.length (memory) | \`${state.queue.length}\` |\n`;
  md += `\n`;

  // Settings
  md += `## Settings\n\n`;
  md += `| Setting | Value |\n`;
  md += `|---------|-------|\n`;
  md += `| provider | \`${settings.provider}\` |\n`;
  md += `| model | \`${settings.model}\` |\n`;
  md += `| ollamaUrl | \`${settings.ollamaUrl}\` |\n`;
  md += `| apiKey | \`${settings.apiKey ? '***' + settings.apiKey.slice(-4) : 'not set'}\` |\n`;
  md += `| maxQueueSize | \`${settings.maxQueueSize}\` |\n`;
  md += `| maxRetries | \`${settings.maxRetries}\` |\n`;
  md += `| autoRetry | \`${settings.autoRetry}\` |\n`;
  md += `| maxConcurrent | \`${settings.maxConcurrent}\` |\n`;
  md += `| saveLocation | \`${settings.saveLocation}\` |\n`;
  md += `\n`;

  // Queue Items Detail
  md += `## Queue Items (${state.queue.length} in memory, ${(storage.queue || []).length} in storage)\n\n`;
  if (state.queue.length === 0) {
    md += `*Queue is empty*\n\n`;
  } else {
    md += `| # | ID | Status | Progress | Retry | Countdown | MarkedDel | Error |\n`;
    md += `|---|-----|--------|----------|-------|-----------|-----------|-------|\n`;
    state.queue.forEach((item, idx) => {
      const shortId = item.id.substring(0, 15);
      const shortError = item.error ? item.error.substring(0, 25).replace(/\|/g, '/') : '-';
      md += `| ${idx + 1} | \`${shortId}\` | ${item.status} | ${item.progress}% | ${item.retryAttempt || 0} | ${item.retryCountdown || 0}s | ${item.markedForDeletion || false} | ${shortError} |\n`;
    });
    md += `\n`;

    // Detailed queue item info
    md += `### Queue Item Details\n\n`;
    for (const item of state.queue) {
      md += `#### Item: ${item.id}\n`;
      md += `- **Status:** ${item.status}\n`;
      md += `- **Progress:** ${item.progress}%\n`;
      md += `- **Page:** ${item.pageTitle || 'untitled'}\n`;
      md += `- **URL:** ${item.pageUrl || 'no url'}\n`;
      md += `- **Timestamp:** ${new Date(item.timestamp).toISOString()}\n`;
      md += `- **Retry Attempt:** ${item.retryAttempt || 0}\n`;
      md += `- **Retry Countdown:** ${item.retryCountdown || 0}s\n`;
      md += `- **Marked for Deletion:** ${item.markedForDeletion || false}\n`;
      md += `- **Has Image:** ${item.imageData ? 'yes (' + Math.round(item.imageData.length / 1024) + 'KB)' : 'no'}\n`;
      md += `- **Metadata Keys:** ${item.metadata ? Object.keys(item.metadata).join(', ') || 'none' : 'none'}\n`;
      if (item.error) {
        md += `- **Error:** \`${item.error}\`\n`;
      }
      md += `\n`;
    }
  }

  // Storage Summary
  md += `## Storage Summary\n\n`;
  md += `- **Analyses stored:** ${analyses.length}\n`;
  md += `- **Queue in storage:** ${(storage.queue || []).length} items\n`;

  // Estimate storage usage
  const storageStr = JSON.stringify(storage);
  md += `- **Estimated storage size:** ~${Math.round(storageStr.length / 1024)}KB\n`;
  md += `\n`;

  // Recent Analyses
  md += `## Recent Analyses (last 5)\n\n`;
  const recentAnalyses = analyses.slice(-5).reverse();
  if (recentAnalyses.length === 0) {
    md += `*No analyses stored*\n\n`;
  } else {
    for (const a of recentAnalyses) {
      md += `### ${a.id}\n`;
      md += `- **Timestamp:** ${new Date(a.timestamp).toISOString()}\n`;
      md += `- **Page:** ${a.pageTitle || 'untitled'}\n`;
      md += `- **URL:** ${a.pageUrl || 'no url'}\n`;
      md += `- **Provider:** ${a.provider}/${a.model}\n`;
      md += `- **Processing Time:** ${a.processingTime ? Math.round(a.processingTime / 1000) + 's' : 'unknown'}\n`;
      md += `- **Has Image:** ${a.imageData ? 'yes' : 'no'}\n`;
      const preview = (a.analysis || '').substring(0, 150).replace(/\n/g, ' ');
      md += `- **Analysis Preview:** ${preview}${preview.length >= 150 ? '...' : ''}\n`;
      md += `\n`;
    }
  }

  // Consistency Check
  md += `## Consistency Check\n\n`;
  const memoryIds = new Set(state.queue.map(i => i.id));
  const storageIds = new Set((storage.queue || []).map(i => i.id));
  const inMemoryOnly = [...memoryIds].filter(id => !storageIds.has(id));
  const inStorageOnly = [...storageIds].filter(id => !memoryIds.has(id));

  if (inMemoryOnly.length === 0 && inStorageOnly.length === 0) {
    md += `✅ Memory and storage queue are in sync\n`;
  } else {
    if (inMemoryOnly.length > 0) {
      md += `⚠️ **In memory only:** ${inMemoryOnly.join(', ')}\n`;
    }
    if (inStorageOnly.length > 0) {
      md += `⚠️ **In storage only:** ${inStorageOnly.join(', ')}\n`;
    }
  }
  md += `\n`;

  // Status counts
  const statusCounts = {};
  for (const item of state.queue) {
    statusCounts[item.status] = (statusCounts[item.status] || 0) + 1;
  }
  md += `### Queue Status Distribution\n`;
  md += Object.entries(statusCounts).map(([s, c]) => `- ${s}: ${c}`).join('\n') || '- (empty)';
  md += `\n`;

  return md;
}

/**
 * Write internals dump to file via downloads API
 */
async function writeInternalsDump() {
  try {
    const markdown = await generateInternalsDump();

    // Create blob URL
    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);

    // Download with overwrite
    await browser.downloads.download({
      url: url,
      filename: 'sitegrab_internals_dump.md',
      saveAs: false,
      conflictAction: 'overwrite'
    });

    // Clean up blob URL after a delay
    setTimeout(() => URL.revokeObjectURL(url), 5000);

  } catch (error) {
    console.error('[SiteGrab] Error writing internals dump:', error);
  }
}

/**
 * Start periodic internals dump (default: every 5 seconds)
 */
function startInternalsDump(intervalMs = 5000) {
  if (debugDumpInterval) {
    clearInterval(debugDumpInterval);
  }

  // Write immediately
  writeInternalsDump();

  // Then every interval
  debugDumpInterval = setInterval(writeInternalsDump, intervalMs);

  console.log('[SiteGrab] Started internals dump every', intervalMs, 'ms');
}

/**
 * Stop periodic internals dump
 */
function stopInternalsDump() {
  if (debugDumpInterval) {
    clearInterval(debugDumpInterval);
    debugDumpInterval = null;
    console.log('[SiteGrab] Stopped internals dump');
  }
}

// Start debug dump on load
startInternalsDump(5000);

// ////////////////////////////////////////////////////////////////////////////
// DEBUG HARNESS END
// ////////////////////////////////////////////////////////////////////////////

// ============================================================================
// LOGGING
// ============================================================================

console.log('[SiteGrab] Background script loaded');
console.log('[SiteGrab] Default settings:', DEFAULT_SETTINGS);
console.log('[SiteGrab] Supported providers:', Object.keys(MODEL_CONFIGS));
