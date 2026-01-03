/**
 * SiteGrab Analyzer - Options Page
 * Manages extension settings and configuration
 */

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

// Default settings configuration
const DEFAULT_SETTINGS = {
  provider: 'ollama',
  apiKey: '',
  ollamaUrl: 'http://beefybox.lan:11434',
  model: 'mistral-small3.1:latest',
  promptTemplate: DEFAULT_PROMPT,
  includeDomMetadata: true,
  maxTokens: 2048,
  autoCleanupDays: 30,
  maxStoredAnalyses: 100
};

// Model options for each provider
const MODELS = {
  anthropic: [
    { value: 'claude-3-5-sonnet-20241022', label: 'Claude 3.5 Sonnet', hint: 'Best balance of speed and intelligence' },
    { value: 'claude-3-opus-20240229', label: 'Claude 3 Opus', hint: 'Most capable model, slower' },
    { value: 'claude-3-haiku-20240307', label: 'Claude 3 Haiku', hint: 'Fastest, most affordable' }
  ],
  openai: [
    { value: 'gpt-4o', label: 'GPT-4o', hint: 'Latest multimodal model' },
    { value: 'gpt-4-vision-preview', label: 'GPT-4 Vision', hint: 'Advanced vision capabilities' }
  ],
  ollama: [
    { value: 'mistral-small3.1:latest', label: 'Mistral Small 3.1', hint: 'Best quality vision + OCR' },
    { value: 'llama3.2-vision:11b', label: 'Llama 3.2 Vision (11B)', hint: 'Good alternative' },
    { value: 'llava:7b', label: 'LLaVA (7B)', hint: 'Classic vision model, fast' },
    { value: 'minicpm-v:latest', label: 'MiniCPM-V', hint: 'Lightweight, fast' },
    { value: 'qwen2.5vl:7b', label: 'Qwen 2.5 VL (7B)', hint: 'Good vision quality' },
    { value: 'qwen2.5vl:32b', label: 'Qwen 2.5 VL (32B)', hint: 'Highest quality, needs VRAM' },
    { value: 'qwen3-vl:8b', label: 'Qwen 3 VL (8B)', hint: 'Latest Qwen vision' }
  ]
};

// DOM Elements
let elements = {};

// Initialize the options page
document.addEventListener('DOMContentLoaded', async () => {
  // Cache DOM elements
  cacheElements();

  // Load settings from storage
  await loadSettings();

  // Set up event listeners
  setupEventListeners();

  // Update model options based on provider
  updateModelOptions();

  // Display version
  displayVersion();
});

/**
 * Cache DOM elements for reuse
 */
function cacheElements() {
  elements = {
    form: document.getElementById('settingsForm'),
    provider: document.getElementById('provider'),
    apiKey: document.getElementById('apiKey'),
    apiKeyGroup: document.getElementById('apiKeyGroup'),
    toggleApiKey: document.getElementById('toggleApiKey'),
    ollamaUrl: document.getElementById('ollamaUrl'),
    ollamaUrlGroup: document.getElementById('ollamaUrlGroup'),
    model: document.getElementById('model'),
    modelHint: document.getElementById('modelHint'),
    testConnection: document.getElementById('testConnection'),
    connectionStatus: document.getElementById('connectionStatus'),
    promptTemplate: document.getElementById('promptTemplate'),
    includeDomMetadata: document.getElementById('includeDomMetadata'),
    maxTokens: document.getElementById('maxTokens'),
    autoCleanupDays: document.getElementById('autoCleanupDays'),
    maxStoredAnalyses: document.getElementById('maxStoredAnalyses'),
    clearStorage: document.getElementById('clearStorage'),
    exportSettings: document.getElementById('exportSettings'),
    importSettings: document.getElementById('importSettings'),
    importFile: document.getElementById('importFile'),
    saveButton: document.getElementById('saveButton'),
    resetButton: document.getElementById('resetButton'),
    resetPrompt: document.getElementById('resetPrompt'),
    toast: document.getElementById('toast'),
    version: document.getElementById('version')
  };
}

/**
 * Set up all event listeners
 */
function setupEventListeners() {
  // Provider change
  elements.provider.addEventListener('change', handleProviderChange);

  // Toggle API key visibility
  elements.toggleApiKey.addEventListener('click', toggleApiKeyVisibility);

  // Test connection
  elements.testConnection.addEventListener('click', testConnectionHandler);

  // Form submission
  elements.form.addEventListener('submit', handleFormSubmit);

  // Reset button
  elements.resetButton.addEventListener('click', handleReset);

  // Clear storage
  elements.clearStorage.addEventListener('click', handleClearStorage);

  // Export settings
  elements.exportSettings.addEventListener('click', handleExportSettings);

  // Import settings
  elements.importSettings.addEventListener('click', () => elements.importFile.click());
  elements.importFile.addEventListener('change', handleImportSettings);

  // Reset prompt to default
  elements.resetPrompt.addEventListener('click', handleResetPrompt);

  // Input validation
  elements.maxTokens.addEventListener('input', () => validateNumber('maxTokens', 100, 4096));
  elements.autoCleanupDays.addEventListener('input', () => validateNumber('autoCleanupDays', 0, 365));
  elements.maxStoredAnalyses.addEventListener('input', () => validateNumber('maxStoredAnalyses', 10, 1000));
}

/**
 * Load settings from browser storage
 */
async function loadSettings() {
  try {
    const result = await browser.storage.local.get('settings');
    const settings = result.settings || DEFAULT_SETTINGS;

    // Populate form fields
    elements.provider.value = settings.provider || DEFAULT_SETTINGS.provider;
    elements.apiKey.value = settings.apiKey || '';
    elements.ollamaUrl.value = settings.ollamaUrl || DEFAULT_SETTINGS.ollamaUrl;
    elements.model.value = settings.model || DEFAULT_SETTINGS.model;
    elements.promptTemplate.value = settings.promptTemplate || DEFAULT_PROMPT;
    elements.includeDomMetadata.checked = settings.includeDomMetadata !== false;
    elements.maxTokens.value = settings.maxTokens || DEFAULT_SETTINGS.maxTokens;
    elements.autoCleanupDays.value = settings.autoCleanupDays !== undefined ? settings.autoCleanupDays : DEFAULT_SETTINGS.autoCleanupDays;
    elements.maxStoredAnalyses.value = settings.maxStoredAnalyses || DEFAULT_SETTINGS.maxStoredAnalyses;

    // Update UI based on provider
    handleProviderChange();
  } catch (error) {
    console.error('Error loading settings:', error);
    showToast('Failed to load settings', 'error');
  }
}

/**
 * Handle provider change event
 */
function handleProviderChange() {
  const provider = elements.provider.value;

  // Show/hide API key or Ollama URL based on provider
  if (provider === 'ollama') {
    elements.apiKeyGroup.classList.add('hidden');
    elements.ollamaUrlGroup.classList.remove('hidden');
  } else {
    elements.apiKeyGroup.classList.remove('hidden');
    elements.ollamaUrlGroup.classList.add('hidden');
  }

  // Update model options
  updateModelOptions();

  // Clear connection status
  elements.connectionStatus.textContent = '';
  elements.connectionStatus.className = 'connection-status';
}

/**
 * Update model dropdown options based on selected provider
 */
function updateModelOptions() {
  const provider = elements.provider.value;
  const models = MODELS[provider] || [];

  // Clear existing options
  elements.model.innerHTML = '';

  // Add new options
  models.forEach(model => {
    const option = document.createElement('option');
    option.value = model.value;
    option.textContent = model.label;
    elements.model.appendChild(option);
  });

  // Update hint if available
  updateModelHint();
}

/**
 * Update model hint text
 */
function updateModelHint() {
  const provider = elements.provider.value;
  const selectedModel = elements.model.value;
  const modelData = MODELS[provider]?.find(m => m.value === selectedModel);

  if (modelData && modelData.hint) {
    elements.modelHint.textContent = modelData.hint;
  } else {
    elements.modelHint.textContent = '';
  }
}

/**
 * Toggle API key visibility
 */
function toggleApiKeyVisibility() {
  const input = elements.apiKey;
  if (input.type === 'password') {
    input.type = 'text';
    elements.toggleApiKey.innerHTML = '<span class="icon-eye-slash">🙈</span>';
  } else {
    input.type = 'password';
    elements.toggleApiKey.innerHTML = '<span class="icon-eye">👁️</span>';
  }
}

/**
 * Test connection to AI provider
 */
async function testConnectionHandler() {
  const provider = elements.provider.value;
  const apiKey = elements.apiKey.value;
  const ollamaUrl = elements.ollamaUrl.value;
  const model = elements.model.value;

  // Validate inputs
  if (provider !== 'ollama' && !apiKey) {
    showError('apiKeyError', 'API key is required');
    return;
  }

  if (provider === 'ollama' && !ollamaUrl) {
    showError('ollamaUrlError', 'Ollama URL is required');
    return;
  }

  // Clear previous errors
  clearError('apiKeyError');
  clearError('ollamaUrlError');

  // Update status
  elements.connectionStatus.textContent = 'Testing connection...';
  elements.connectionStatus.className = 'connection-status testing';
  elements.testConnection.disabled = true;

  try {
    // Send test request to background script
    const response = await browser.runtime.sendMessage({
      type: 'TEST_CONNECTION',
      data: { provider, apiKey, ollamaUrl, model }
    });

    if (response.success) {
      elements.connectionStatus.textContent = 'Connection successful!';
      elements.connectionStatus.className = 'connection-status success';
      showToast('Connection test successful', 'info');
    } else {
      elements.connectionStatus.textContent = 'Connection failed';
      elements.connectionStatus.className = 'connection-status error';
      showToast('Connection test failed: ' + (response.error || 'Unknown error'), 'error');
    }
  } catch (error) {
    console.error('Connection test error:', error);
    elements.connectionStatus.textContent = 'Connection failed';
    elements.connectionStatus.className = 'connection-status error';
    showToast('Connection test failed: ' + error.message, 'error');
  } finally {
    elements.testConnection.disabled = false;
  }
}

/**
 * Handle form submission
 */
async function handleFormSubmit(event) {
  event.preventDefault();

  // Validate form
  if (!validateForm()) {
    showToast('Please fix validation errors', 'error');
    return;
  }

  // Gather settings
  const settings = {
    provider: elements.provider.value,
    apiKey: elements.apiKey.value,
    ollamaUrl: elements.ollamaUrl.value,
    model: elements.model.value,
    promptTemplate: elements.promptTemplate.value,
    includeDomMetadata: elements.includeDomMetadata.checked,
    maxTokens: parseInt(elements.maxTokens.value, 10),
    autoCleanupDays: parseInt(elements.autoCleanupDays.value, 10),
    maxStoredAnalyses: parseInt(elements.maxStoredAnalyses.value, 10)
  };

  try {
    // Save to storage
    await browser.storage.local.set({ settings });

    // Notify background script
    await browser.runtime.sendMessage({
      type: 'SETTINGS_UPDATED',
      data: settings
    });

    showToast('Settings saved successfully!', 'info');
  } catch (error) {
    console.error('Error saving settings:', error);
    showToast('Failed to save settings', 'error');
  }
}

/**
 * Validate form inputs
 */
function validateForm() {
  let isValid = true;

  // Validate API key for non-Ollama providers
  if (elements.provider.value !== 'ollama' && !elements.apiKey.value) {
    showError('apiKeyError', 'API key is required');
    isValid = false;
  } else {
    clearError('apiKeyError');
  }

  // Validate Ollama URL
  if (elements.provider.value === 'ollama' && !elements.ollamaUrl.value) {
    showError('ollamaUrlError', 'Ollama URL is required');
    isValid = false;
  } else {
    clearError('ollamaUrlError');
  }

  // Validate numeric fields
  isValid = validateNumber('maxTokens', 100, 4096) && isValid;
  isValid = validateNumber('autoCleanupDays', 0, 365) && isValid;
  isValid = validateNumber('maxStoredAnalyses', 10, 1000) && isValid;

  return isValid;
}

/**
 * Validate a numeric input field
 */
function validateNumber(fieldName, min, max) {
  const input = elements[fieldName];
  const errorElement = document.getElementById(fieldName + 'Error');
  const value = parseInt(input.value, 10);

  if (isNaN(value) || value < min || value > max) {
    showError(fieldName + 'Error', `Value must be between ${min} and ${max}`);
    return false;
  } else {
    clearError(fieldName + 'Error');
    return true;
  }
}

/**
 * Show error message
 */
function showError(elementId, message) {
  const errorElement = document.getElementById(elementId);
  if (errorElement) {
    errorElement.textContent = message;
    errorElement.classList.add('visible');
  }
}

/**
 * Clear error message
 */
function clearError(elementId) {
  const errorElement = document.getElementById(elementId);
  if (errorElement) {
    errorElement.textContent = '';
    errorElement.classList.remove('visible');
  }
}

/**
 * Reset prompt to default
 */
function handleResetPrompt() {
  elements.promptTemplate.value = DEFAULT_PROMPT;
  showToast('Prompt reset to default', 'info');
}

/**
 * Reset form to default settings
 */
async function handleReset() {
  if (!confirm('Are you sure you want to reset all settings to defaults? This cannot be undone.')) {
    return;
  }

  try {
    // Save default settings
    await browser.storage.local.set({ settings: DEFAULT_SETTINGS });

    // Reload settings
    await loadSettings();

    showToast('Settings reset to defaults', 'info');
  } catch (error) {
    console.error('Error resetting settings:', error);
    showToast('Failed to reset settings', 'error');
  }
}

/**
 * Clear all stored analyses
 */
async function handleClearStorage() {
  if (!confirm('Are you sure you want to delete all stored analyses? This cannot be undone.')) {
    return;
  }

  try {
    // Send message to background script to clear analyses
    const response = await browser.runtime.sendMessage({
      type: 'CLEAR_ANALYSES'
    });

    if (response.success) {
      showToast('All analyses cleared successfully', 'info');
    } else {
      showToast('Failed to clear analyses', 'error');
    }
  } catch (error) {
    console.error('Error clearing storage:', error);
    showToast('Failed to clear analyses', 'error');
  }
}

/**
 * Export settings to JSON file
 */
async function handleExportSettings() {
  try {
    const result = await browser.storage.local.get('settings');
    const settings = result.settings || DEFAULT_SETTINGS;

    // Create JSON blob
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    // Create download link
    const a = document.createElement('a');
    a.href = url;
    a.download = `sitegrab-settings-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast('Settings exported successfully', 'info');
  } catch (error) {
    console.error('Error exporting settings:', error);
    showToast('Failed to export settings', 'error');
  }
}

/**
 * Import settings from JSON file
 */
async function handleImportSettings(event) {
  const file = event.target.files[0];
  if (!file) return;

  try {
    const text = await file.text();
    const settings = JSON.parse(text);

    // Validate settings structure
    if (!settings.provider || !settings.model) {
      throw new Error('Invalid settings file format');
    }

    // Save settings
    await browser.storage.local.set({ settings });

    // Reload form
    await loadSettings();

    showToast('Settings imported successfully', 'info');
  } catch (error) {
    console.error('Error importing settings:', error);
    showToast('Failed to import settings: ' + error.message, 'error');
  } finally {
    // Clear file input
    elements.importFile.value = '';
  }
}

/**
 * Display extension version
 */
function displayVersion() {
  const manifest = browser.runtime.getManifest();
  if (elements.version) {
    elements.version.textContent = manifest.version;
  }
}

/**
 * Show toast notification
 */
function showToast(message, type = 'info') {
  elements.toast.textContent = message;
  elements.toast.className = `toast ${type}`;

  // Show toast
  setTimeout(() => {
    elements.toast.classList.remove('hidden');
  }, 10);

  // Hide after 3 seconds
  setTimeout(() => {
    elements.toast.classList.add('hidden');
  }, 3000);
}

// Listen for model selection changes to update hint
elements.model?.addEventListener('change', updateModelHint);
