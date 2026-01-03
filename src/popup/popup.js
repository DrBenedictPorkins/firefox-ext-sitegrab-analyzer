/**
 * SiteGrab Analyzer - Popup UI
 * Handles user interaction and communication with background script
 */

'use strict';

// DOM Elements
const elements = {
  // Buttons
  captureBtn: document.getElementById('captureBtn'),
  captureBtnText: document.getElementById('captureBtnText'),
  settingsBtn: document.getElementById('settingsBtn'),
  viewAllBtn: document.getElementById('viewAllBtn'),
  clearAllBtn: document.getElementById('clearAllBtn'),

  // Queue Full Message
  queueFullMessage: document.getElementById('queueFullMessage'),

  // Queue Status Bar
  queueStatusBar: document.getElementById('queueStatusBar'),
  queueStatusValue: document.getElementById('queueStatusValue'),
  lastOperationRow: document.getElementById('lastOperationRow'),
  lastOperationValue: document.getElementById('lastOperationValue'),
  retryCountdownRow: document.getElementById('retryCountdownRow'),
  retryCountdownValue: document.getElementById('retryCountdownValue'),

  // Queue
  queueList: document.getElementById('queueList'),
  queueEmpty: document.getElementById('queueEmpty'),

  // Latest Completed
  latestContainer: document.getElementById('latestContainer'),
  latestEmpty: document.getElementById('latestEmpty')
};

// State
let currentQueue = [];
let queueStatus = 'idle';
let lastOperation = null;
let retryCountdown = null;
let itemsMarkedForDeletion = new Set();
let isQueueFull = false;

/**
 * Initialize popup
 */
async function init() {
  try {
    // Set up event listeners
    setupEventListeners();

    // Load initial data
    await loadQueueData();
    await loadLatestCompleted();

    // Listen for queue updates from background
    browser.runtime.onMessage.addListener(handleBackgroundMessage);

    // Update UI
    updateUI();
  } catch (error) {
    console.error('Popup initialization error:', error);
  }
}

/**
 * Set up event listeners
 */
function setupEventListeners() {
  // Capture button
  elements.captureBtn.addEventListener('click', handleCaptureClick);

  // Settings button
  elements.settingsBtn.addEventListener('click', handleSettingsClick);

  // View all button
  elements.viewAllBtn.addEventListener('click', handleViewAllClick);

  // Clear all button
  elements.clearAllBtn.addEventListener('click', handleClearMarkedClick);
}

/**
 * Handle capture button click
 */
async function handleCaptureClick() {
  if (isQueueFull) {
    return; // Button should be disabled, but double-check
  }

  try {
    // Get active tab
    const tabs = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tabs || tabs.length === 0) {
      throw new Error('No active tab found');
    }

    const activeTab = tabs[0];

    // Send message to content script to start selection
    try {
      await browser.tabs.sendMessage(activeTab.id, {
        type: 'startSelection'
      });

      // Close popup to allow user to see the page
      window.close();
    } catch (error) {
      console.error('Error sending message to content script:', error);

      // If content script not loaded, inject it
      await browser.tabs.executeScript(activeTab.id, {
        file: '/src/content/selector.js'
      });

      await browser.tabs.insertCSS(activeTab.id, {
        file: '/src/styles/selector.css'
      });

      // Try again
      setTimeout(async () => {
        await browser.tabs.sendMessage(activeTab.id, {
          type: 'startSelection'
        });
        window.close();
      }, 100);
    }
  } catch (error) {
    console.error('Capture click error:', error);
  }
}

/**
 * Handle settings button click
 */
function handleSettingsClick() {
  browser.runtime.openOptionsPage();
}

/**
 * Handle view all button click
 */
function handleViewAllClick() {
  browser.tabs.create({
    url: browser.runtime.getURL('/src/pages/viewer.html')
  });
}

/**
 * Handle clear marked items button click
 */
async function handleClearMarkedClick() {
  if (itemsMarkedForDeletion.size === 0) {
    return;
  }

  try {
    const response = await browser.runtime.sendMessage({
      type: 'clearMarkedItems',
      itemIds: Array.from(itemsMarkedForDeletion)
    });

    if (response && response.success) {
      itemsMarkedForDeletion.clear();
      await loadQueueData();
      updateUI();
    }
  } catch (error) {
    console.error('Clear marked items error:', error);
  }
}

/**
 * Handle toggle delete for queue item
 */
async function handleToggleDelete(itemId) {
  if (itemsMarkedForDeletion.has(itemId)) {
    itemsMarkedForDeletion.delete(itemId);
  } else {
    itemsMarkedForDeletion.add(itemId);
  }

  // Send message to background
  try {
    await browser.runtime.sendMessage({
      type: 'markItemForDeletion',
      itemId: itemId,
      marked: itemsMarkedForDeletion.has(itemId)
    });
  } catch (error) {
    console.error('Toggle delete error:', error);
  }

  updateQueueUI();
}

/**
 * Handle latest completed item click
 */
function handleLatestItemClick(analysisId) {
  browser.tabs.create({
    url: browser.runtime.getURL(`/src/pages/viewer.html#${analysisId}`)
  });
}

/**
 * Load queue data from background
 */
async function loadQueueData() {
  try {
    const response = await browser.runtime.sendMessage({
      type: 'getExtendedQueueStatus'
    });

    if (response && response.success) {
      currentQueue = response.queue || [];
      queueStatus = response.queueStatus || 'idle';
      lastOperation = response.lastOperation || null;
      retryCountdown = response.retryCountdown || null;
      isQueueFull = response.queueFull || false;
    }
  } catch (error) {
    console.error('Load queue error:', error);
    currentQueue = [];
  }
}

/**
 * Load latest completed analysis from storage
 */
async function loadLatestCompleted() {
  try {
    const result = await browser.storage.local.get('analyses');
    const analyses = result.analyses || [];

    // Find most recent analysis (all saved analyses are completed)
    const completedAnalyses = analyses
      .sort((a, b) => b.timestamp - a.timestamp);

    if (completedAnalyses.length > 0) {
      updateLatestUI(completedAnalyses[0]);
    } else {
      updateLatestUI(null);
    }
  } catch (error) {
    console.error('Load latest completed error:', error);
    updateLatestUI(null);
  }
}

/**
 * Handle messages from background script
 */
function handleBackgroundMessage(message, sender, sendResponse) {
  switch (message.type) {
    case 'queueUpdate':
      currentQueue = message.queue || [];
      updateQueueUI();
      break;

    case 'extendedQueueUpdate':
      currentQueue = message.queue || [];
      queueStatus = message.queueStatus || 'idle';
      lastOperation = message.lastOperation || null;
      retryCountdown = message.retryCountdown || null;
      isQueueFull = message.queueFull || false;
      updateUI();
      break;

    case 'queueFull':
      isQueueFull = message.isFull;
      updateCaptureButton();
      break;

    case 'analysisComplete':
      loadLatestCompleted();
      break;
  }
}

/**
 * Update entire UI
 */
function updateUI() {
  updateCaptureButton();
  updateQueueStatusBar();
  updateQueueUI();
}

/**
 * Update capture button state
 */
function updateCaptureButton() {
  if (isQueueFull) {
    elements.captureBtn.disabled = true;
    elements.captureBtn.classList.add('disabled');
    elements.captureBtnText.textContent = 'Queue Full';
    elements.queueFullMessage.style.display = 'block';
  } else {
    elements.captureBtn.disabled = false;
    elements.captureBtn.classList.remove('disabled');
    elements.captureBtnText.textContent = 'Capture Region';
    elements.queueFullMessage.style.display = 'none';
  }
}

/**
 * Update queue status bar
 */
function updateQueueStatusBar() {
  // Update status value
  elements.queueStatusValue.textContent = queueStatus.charAt(0).toUpperCase() + queueStatus.slice(1);
  elements.queueStatusValue.className = 'status-value';

  if (queueStatus === 'processing') {
    elements.queueStatusValue.classList.add('status-processing');
  } else if (queueStatus === 'retrying') {
    elements.queueStatusValue.classList.add('status-warning');
  }

  // Update last operation
  if (lastOperation) {
    elements.lastOperationRow.style.display = 'flex';
    elements.lastOperationValue.textContent = lastOperation;
  } else {
    elements.lastOperationRow.style.display = 'none';
  }

  // Update retry countdown
  if (retryCountdown !== null && queueStatus === 'retrying') {
    elements.retryCountdownRow.style.display = 'flex';
    elements.retryCountdownValue.textContent = `${retryCountdown}s`;
  } else {
    elements.retryCountdownRow.style.display = 'none';
  }
}

/**
 * Update queue UI
 */
function updateQueueUI() {
  // Filter out completed items - they shouldn't appear in queue
  const activeQueue = currentQueue.filter(item => item.status !== 'completed');
  const hasQueue = activeQueue.length > 0;

  // Show/hide empty state
  elements.queueEmpty.style.display = hasQueue ? 'none' : 'block';

  // Sync marked items from queue state
  itemsMarkedForDeletion.clear();
  activeQueue.forEach(item => {
    if (item.markedForDeletion) {
      itemsMarkedForDeletion.add(item.id);
    }
  });

  // Get existing item elements
  const existingElements = elements.queueList.querySelectorAll('.queue-item');
  const existingIds = new Set();
  existingElements.forEach(el => existingIds.add(el.dataset.itemId));

  // Build set of current queue item IDs
  const currentIds = new Set(activeQueue.map(item => item.id));

  // Remove items no longer in queue
  existingElements.forEach(el => {
    if (!currentIds.has(el.dataset.itemId)) {
      el.remove();
    }
  });

  // Update or add queue items
  if (hasQueue) {
    activeQueue.forEach(item => {
      const existingEl = elements.queueList.querySelector(`.queue-item[data-item-id="${item.id}"]`);
      if (existingEl) {
        // Update existing item in place
        updateQueueItemElement(existingEl, item);
      } else {
        // Create new item
        const queueItemElement = createQueueItem(item);
        elements.queueList.insertBefore(queueItemElement, elements.queueEmpty);
      }
    });
  }

  // Show/hide clear button
  elements.clearAllBtn.style.display = itemsMarkedForDeletion.size > 0 ? 'inline-block' : 'none';
}

/**
 * Update existing queue item element in place (no flicker)
 */
function updateQueueItemElement(element, item) {
  const isMarked = itemsMarkedForDeletion.has(item.id);
  const isProcessing = item.status === 'processing';
  const isRetrying = item.status === 'retrying';
  const isPending = item.status === 'pending';

  // Update element classes
  element.classList.remove('processing', 'retrying', 'marked-for-deletion');
  if (isProcessing) {
    element.classList.add('processing');
  } else if (isRetrying) {
    element.classList.add('retrying');
  } else if (isMarked) {
    element.classList.add('marked-for-deletion');
  }

  // Update status badge
  const statusBadge = element.querySelector('.status-badge');
  if (statusBadge) {
    statusBadge.className = 'status-badge';
    if (isProcessing) {
      statusBadge.classList.add('status-processing');
      statusBadge.textContent = 'Processing';
    } else if (isRetrying) {
      statusBadge.classList.add('status-retrying');
      statusBadge.textContent = 'Retrying';
    } else if (isPending) {
      statusBadge.classList.add('status-pending');
      statusBadge.textContent = 'Pending';
    }
  }

  // Update delete button
  const deleteBtn = element.querySelector('.btn-delete');
  if (deleteBtn) {
    deleteBtn.title = isMarked ? 'Unmark for deletion' : 'Mark for deletion';
    if (isMarked) {
      deleteBtn.classList.add('marked');
    } else {
      deleteBtn.classList.remove('marked');
    }
  }

  // Update progress bar
  let progressBar = element.querySelector('.progress-bar');
  if (isProcessing && item.progress !== undefined) {
    if (!progressBar) {
      // Create progress bar if it doesn't exist
      progressBar = document.createElement('div');
      progressBar.className = 'progress-bar';

      const progressFill = document.createElement('div');
      progressFill.className = 'progress-fill';

      const progressText = document.createElement('span');
      progressText.className = 'progress-text';

      progressBar.appendChild(progressFill);
      progressBar.appendChild(progressText);

      const header = element.querySelector('.queue-item-header');
      if (header && header.nextSibling) {
        element.insertBefore(progressBar, header.nextSibling);
      } else {
        element.appendChild(progressBar);
      }
    }
    // Update progress values
    const progressFill = progressBar.querySelector('.progress-fill');
    const progressText = progressBar.querySelector('.progress-text');
    if (progressFill) progressFill.style.width = `${item.progress}%`;
    if (progressText) progressText.textContent = `${Math.round(item.progress)}%`;
  } else if (progressBar) {
    progressBar.remove();
  }

  // Update retry info
  let retryInfo = element.querySelector('.retry-info');
  if (isRetrying && item.retryCountdown > 0) {
    if (!retryInfo) {
      retryInfo = document.createElement('div');
      retryInfo.className = 'retry-info';
      element.appendChild(retryInfo);
    }
    retryInfo.textContent = `Retrying in ${item.retryCountdown}s...`;
  } else if (retryInfo) {
    retryInfo.remove();
  }

  // Update marked badge
  let markedBadge = element.querySelector('.marked-badge');
  if (isMarked) {
    if (!markedBadge) {
      markedBadge = document.createElement('div');
      markedBadge.className = 'marked-badge';
      markedBadge.textContent = 'Pending deletion';
      element.appendChild(markedBadge);
    }
  } else if (markedBadge) {
    markedBadge.remove();
  }
}

/**
 * Create queue item element
 */
function createQueueItem(item) {
  const isMarked = itemsMarkedForDeletion.has(item.id);
  const isProcessing = item.status === 'processing';
  const isRetrying = item.status === 'retrying';
  const isPending = item.status === 'pending';

  const itemElement = document.createElement('div');
  itemElement.className = 'queue-item fade-in';
  itemElement.dataset.itemId = item.id;

  if (isProcessing) {
    itemElement.classList.add('processing');
  } else if (isRetrying) {
    itemElement.classList.add('retrying');
  } else if (isMarked) {
    itemElement.classList.add('marked-for-deletion');
  }

  // Header
  const header = document.createElement('div');
  header.className = 'queue-item-header';

  // Title and URL
  const titleContainer = document.createElement('div');
  titleContainer.className = 'queue-item-title-container';

  const title = document.createElement('div');
  title.className = 'queue-item-title';
  title.textContent = item.pageTitle || item.pageUrl || 'Processing...';

  const url = document.createElement('div');
  url.className = 'queue-item-url';
  url.textContent = item.pageUrl || '';

  titleContainer.appendChild(title);
  if (item.pageUrl && item.pageTitle) {
    titleContainer.appendChild(url);
  }

  // Status badge
  const statusBadge = document.createElement('span');
  statusBadge.className = 'status-badge';

  if (isProcessing) {
    statusBadge.classList.add('status-processing');
    statusBadge.textContent = 'Processing';
  } else if (isRetrying) {
    statusBadge.classList.add('status-retrying');
    statusBadge.textContent = 'Retrying';
  } else if (isPending) {
    statusBadge.classList.add('status-pending');
    statusBadge.textContent = 'Pending';
  }

  // Delete toggle button
  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'btn-icon btn-delete';
  deleteBtn.title = isMarked ? 'Unmark for deletion' : 'Mark for deletion';
  deleteBtn.innerHTML = `
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <polyline points="3 6 5 6 21 6"></polyline>
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
    </svg>
  `;
  deleteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    handleToggleDelete(item.id);
  });

  if (isMarked) {
    deleteBtn.classList.add('marked');
  }

  header.appendChild(titleContainer);
  header.appendChild(statusBadge);
  header.appendChild(deleteBtn);

  itemElement.appendChild(header);

  // Progress bar (if processing)
  if (isProcessing && item.progress !== undefined) {
    const progressBar = document.createElement('div');
    progressBar.className = 'progress-bar';

    const progressFill = document.createElement('div');
    progressFill.className = 'progress-fill';
    progressFill.style.width = `${item.progress}%`;

    const progressText = document.createElement('span');
    progressText.className = 'progress-text';
    progressText.textContent = `${Math.round(item.progress)}%`;

    progressBar.appendChild(progressFill);
    progressBar.appendChild(progressText);
    itemElement.appendChild(progressBar);
  }

  // Retry countdown (if retrying)
  if (isRetrying && item.retryCountdown > 0) {
    const retryInfo = document.createElement('div');
    retryInfo.className = 'retry-info';
    retryInfo.textContent = `Retrying in ${item.retryCountdown}s...`;
    itemElement.appendChild(retryInfo);
  }

  // Marked for deletion badge
  if (isMarked) {
    const markedBadge = document.createElement('div');
    markedBadge.className = 'marked-badge';
    markedBadge.textContent = 'Pending deletion';
    itemElement.appendChild(markedBadge);
  }

  return itemElement;
}

/**
 * Update latest completed UI
 */
function updateLatestUI(analysis) {
  // Show/hide empty state
  elements.latestEmpty.style.display = analysis ? 'none' : 'block';

  // Clear existing items (except empty state)
  const existingItems = elements.latestContainer.querySelectorAll('.latest-item');
  existingItems.forEach(item => item.remove());

  // Add latest item
  if (analysis) {
    const item = createLatestItem(analysis);
    elements.latestContainer.insertBefore(item, elements.latestEmpty);
  }
}

/**
 * Create latest completed item element
 */
function createLatestItem(analysis) {
  const item = document.createElement('div');
  item.className = 'latest-item fade-in';
  item.addEventListener('click', () => handleLatestItemClick(analysis.id));

  // Thumbnail (small)
  const thumbnail = document.createElement('img');
  thumbnail.className = 'latest-thumbnail';
  thumbnail.src = analysis.imageData || '';
  thumbnail.alt = analysis.pageTitle || 'Analysis';
  thumbnail.onerror = function() {
    this.style.display = 'none';
  };

  // Content
  const content = document.createElement('div');
  content.className = 'latest-content';

  // Title
  const title = document.createElement('div');
  title.className = 'latest-title';
  title.textContent = analysis.pageTitle || 'Untitled Analysis';

  // Timestamp
  const timestamp = document.createElement('div');
  timestamp.className = 'latest-timestamp';

  const timeIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  timeIcon.setAttribute('width', '12');
  timeIcon.setAttribute('height', '12');
  timeIcon.setAttribute('viewBox', '0 0 24 24');
  timeIcon.setAttribute('fill', 'none');
  timeIcon.setAttribute('stroke', 'currentColor');
  timeIcon.setAttribute('stroke-width', '2');

  const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  circle.setAttribute('cx', '12');
  circle.setAttribute('cy', '12');
  circle.setAttribute('r', '10');

  const polyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  polyline.setAttribute('points', '12 6 12 12 16 14');

  timeIcon.appendChild(circle);
  timeIcon.appendChild(polyline);

  const timeText = document.createElement('span');
  timeText.textContent = formatTimestamp(analysis.timestamp);

  timestamp.appendChild(timeIcon);
  timestamp.appendChild(timeText);

  content.appendChild(title);
  content.appendChild(timestamp);

  item.appendChild(thumbnail);
  item.appendChild(content);

  return item;
}

/**
 * Format timestamp to relative time
 */
function formatTimestamp(timestamp) {
  const now = Date.now();
  const diff = now - timestamp;

  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) {
    return `${days}d ago`;
  } else if (hours > 0) {
    return `${hours}h ago`;
  } else if (minutes > 0) {
    return `${minutes}m ago`;
  } else {
    return 'Just now';
  }
}

// Initialize on load
document.addEventListener('DOMContentLoaded', init);
