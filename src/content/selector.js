/**
 * SiteGrab Analyzer - Content Script for Region Selection
 * Handles interactive region selection, screenshot capture, and DOM extraction
 */

(function() {
  'use strict';

  // Selection state
  let isSelecting = false;
  let startX = 0;
  let startY = 0;
  let currentX = 0;
  let currentY = 0;

  // DOM elements for selection UI
  let overlay = null;
  let selectionBox = null;
  let selectionInfo = null;
  let instructionsBox = null;

  // Scroll position tracking for accurate coordinates
  let initialScrollX = 0;
  let initialScrollY = 0;

  /**
   * Initialize selection mode
   */
  function startSelection() {
    if (isSelecting) {
      return; // Already in selection mode
    }

    isSelecting = true;
    initialScrollX = window.scrollX;
    initialScrollY = window.scrollY;

    createOverlay();
    attachEventListeners();
  }

  /**
   * Create overlay and UI elements
   */
  function createOverlay() {
    // Main overlay
    overlay = document.createElement('div');
    overlay.className = 'sitegrab-overlay';

    // Selection box
    selectionBox = document.createElement('div');
    selectionBox.className = 'sitegrab-selection';
    selectionBox.style.display = 'none';

    // Selection info (dimensions)
    selectionInfo = document.createElement('div');
    selectionInfo.className = 'sitegrab-selection-info';
    selectionBox.appendChild(selectionInfo);

    // Instructions
    instructionsBox = document.createElement('div');
    instructionsBox.className = 'sitegrab-instructions';
    instructionsBox.innerHTML = 'Click and drag to select a region • Press <kbd>ESC</kbd> to cancel';

    document.body.appendChild(overlay);
    document.body.appendChild(selectionBox);
    document.body.appendChild(instructionsBox);
  }

  /**
   * Attach event listeners for selection interaction
   */
  function attachEventListeners() {
    overlay.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('keydown', handleKeyDown);

    // Prevent scrolling during selection
    document.addEventListener('scroll', preventScroll, { passive: false });
  }

  /**
   * Remove event listeners
   */
  function detachEventListeners() {
    if (overlay) {
      overlay.removeEventListener('mousedown', handleMouseDown);
    }
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
    document.removeEventListener('keydown', handleKeyDown);
    document.removeEventListener('scroll', preventScroll);
  }

  /**
   * Prevent scrolling during active selection
   */
  function preventScroll(e) {
    if (isSelecting && (startX !== 0 || startY !== 0)) {
      e.preventDefault();
      window.scrollTo(initialScrollX, initialScrollY);
    }
  }

  /**
   * Handle mouse down - start selection
   */
  function handleMouseDown(e) {
    if (e.button !== 0) return; // Only left click

    e.preventDefault();
    e.stopPropagation();

    startX = e.clientX;
    startY = e.clientY;
    currentX = e.clientX;
    currentY = e.clientY;

    selectionBox.style.display = 'block';
    updateSelectionBox();

    // Hide instructions once selection starts
    if (instructionsBox) {
      instructionsBox.style.display = 'none';
    }
  }

  /**
   * Handle mouse move - update selection box
   */
  function handleMouseMove(e) {
    if (startX === 0 && startY === 0) return; // Not selecting

    e.preventDefault();
    currentX = e.clientX;
    currentY = e.clientY;

    updateSelectionBox();
  }

  /**
   * Handle mouse up - capture selection
   */
  function handleMouseUp(e) {
    if (e.button !== 0) return; // Only left click
    if (startX === 0 && startY === 0) return; // No selection started

    e.preventDefault();
    e.stopPropagation();

    currentX = e.clientX;
    currentY = e.clientY;

    const bounds = calculateBounds();

    // Require minimum selection size (10x10 pixels)
    if (bounds.width < 10 || bounds.height < 10) {
      showToast('Selection too small. Please select a larger area.', 'error');
      cancelSelection();
      return;
    }

    // Proceed with capture
    captureRegion(bounds);
  }

  /**
   * Handle keyboard events
   */
  function handleKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      cancelSelection();
    }
  }

  /**
   * Update selection box position and dimensions
   */
  function updateSelectionBox() {
    const bounds = calculateBounds();

    selectionBox.style.left = bounds.left + 'px';
    selectionBox.style.top = bounds.top + 'px';
    selectionBox.style.width = bounds.width + 'px';
    selectionBox.style.height = bounds.height + 'px';

    // Update info display
    selectionInfo.textContent = `${Math.round(bounds.width)} × ${Math.round(bounds.height)} px`;
  }

  /**
   * Calculate bounds from start and current positions
   */
  function calculateBounds() {
    const left = Math.min(startX, currentX);
    const top = Math.min(startY, currentY);
    const width = Math.abs(currentX - startX);
    const height = Math.abs(currentY - startY);

    return { left, top, width, height };
  }

  /**
   * Capture the selected region
   */
  async function captureRegion(bounds) {
    try {
      // Temporarily hide selection UI
      hideSelectionUI();

      // Small delay to ensure UI is hidden
      await new Promise(resolve => setTimeout(resolve, 50));

      // Calculate absolute coordinates including scroll
      const absoluteBounds = {
        x: bounds.left + initialScrollX,
        y: bounds.top + initialScrollY,
        width: bounds.width,
        height: bounds.height
      };

      // Capture screenshot using canvas
      const imageData = await captureScreenshot(absoluteBounds);

      // Extract DOM metadata
      const domMetadata = extractDOMMetadata(absoluteBounds);

      // Send to background script
      const response = await browser.runtime.sendMessage({
        type: 'regionCaptured',
        data: {
          imageData: imageData,
          domMetadata: domMetadata,
          bounds: absoluteBounds,
          pageUrl: window.location.href,
          pageTitle: document.title,
          timestamp: Date.now(),
          viewport: {
            width: window.innerWidth,
            height: window.innerHeight,
            scrollX: initialScrollX,
            scrollY: initialScrollY
          }
        }
      });

      // Show success feedback
      showFlashEffect();
      showToast('Region captured successfully!');

      // Clean up
      cleanupSelection();

    } catch (error) {
      console.error('SiteGrab capture error:', error);
      showToast('Capture failed: ' + error.message, 'error');
      cleanupSelection();
    }
  }

  /**
   * Capture screenshot using canvas
   */
  async function captureScreenshot(bounds) {
    return new Promise((resolve, reject) => {
      try {
        // Create canvas
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        canvas.width = bounds.width;
        canvas.height = bounds.height;

        // Use html2canvas-like approach: walk the DOM and render
        // For Firefox extension, we'll use the tabs.captureVisibleTab API via background script
        // But since we need the specific region, we'll request full page capture
        // and crop it here, OR use a different approach

        // Alternative: Request background to capture and send back
        // For now, we'll create a placeholder that the background script will replace
        // with actual screenshot data using tabs.captureVisibleTab

        // Return placeholder - background script will handle actual capture
        resolve(null); // Background will capture the visible tab

      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Extract DOM metadata from selected region
   */
  function extractDOMMetadata(bounds) {
    const metadata = {
      text: [],
      links: [],
      images: [],
      formElements: [],
      headers: [],
      lists: [],
      tables: []
    };

    try {
      // Get all elements
      const allElements = document.querySelectorAll('*');

      allElements.forEach(element => {
        const rect = element.getBoundingClientRect();

        // Check if element is within bounds
        if (!isElementInBounds(rect, bounds)) {
          return;
        }

        // Extract text content
        if (element.childNodes.length > 0) {
          const textContent = getDirectTextContent(element);
          if (textContent && textContent.trim().length > 0) {
            metadata.text.push({
              content: textContent.trim(),
              tag: element.tagName.toLowerCase(),
              classList: Array.from(element.classList),
              position: {
                x: rect.left + window.scrollX,
                y: rect.top + window.scrollY,
                width: rect.width,
                height: rect.height
              }
            });
          }
        }

        // Extract links
        if (element.tagName === 'A' && element.href) {
          metadata.links.push({
            href: element.href,
            text: element.textContent.trim(),
            title: element.title || null,
            position: {
              x: rect.left + window.scrollX,
              y: rect.top + window.scrollY
            }
          });
        }

        // Extract images
        if (element.tagName === 'IMG') {
          metadata.images.push({
            src: element.src,
            alt: element.alt || null,
            title: element.title || null,
            width: element.naturalWidth || rect.width,
            height: element.naturalHeight || rect.height,
            position: {
              x: rect.left + window.scrollX,
              y: rect.top + window.scrollY
            }
          });
        }

        // Extract form elements
        if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(element.tagName)) {
          const formData = {
            tag: element.tagName.toLowerCase(),
            type: element.type || null,
            name: element.name || null,
            id: element.id || null,
            placeholder: element.placeholder || null,
            value: element.tagName === 'INPUT' && element.type === 'password' ? '[password]' : (element.value || null),
            label: findLabelForElement(element),
            position: {
              x: rect.left + window.scrollX,
              y: rect.top + window.scrollY
            }
          };
          metadata.formElements.push(formData);
        }

        // Extract headers
        if (['H1', 'H2', 'H3', 'H4', 'H5', 'H6'].includes(element.tagName)) {
          metadata.headers.push({
            level: element.tagName.toLowerCase(),
            text: element.textContent.trim(),
            position: {
              x: rect.left + window.scrollX,
              y: rect.top + window.scrollY
            }
          });
        }

        // Extract list items
        if (element.tagName === 'LI') {
          metadata.lists.push({
            text: element.textContent.trim(),
            parentType: element.parentElement?.tagName.toLowerCase(),
            position: {
              x: rect.left + window.scrollX,
              y: rect.top + window.scrollY
            }
          });
        }

        // Extract table cells
        if (['TD', 'TH'].includes(element.tagName)) {
          const table = element.closest('table');
          const tableRect = table?.getBoundingClientRect();

          metadata.tables.push({
            cellType: element.tagName.toLowerCase(),
            content: element.textContent.trim(),
            rowIndex: element.parentElement?.rowIndex,
            cellIndex: element.cellIndex,
            tablePosition: tableRect ? {
              x: tableRect.left + window.scrollX,
              y: tableRect.top + window.scrollY
            } : null
          });
        }
      });

      // Remove duplicates and sort by position
      metadata.text = deduplicateAndSort(metadata.text, 'content');
      metadata.links = deduplicateAndSort(metadata.links, 'href');
      metadata.images = deduplicateAndSort(metadata.images, 'src');

    } catch (error) {
      console.error('DOM extraction error:', error);
    }

    return metadata;
  }

  /**
   * Check if element rect is meaningfully within selection bounds
   * Requires element center to be inside bounds, or significant overlap
   */
  function isElementInBounds(rect, bounds) {
    // Skip elements with no size
    if (rect.width === 0 || rect.height === 0) {
      return false;
    }

    const elementLeft = rect.left + window.scrollX;
    const elementTop = rect.top + window.scrollY;
    const elementRight = elementLeft + rect.width;
    const elementBottom = elementTop + rect.height;

    const boundsRight = bounds.x + bounds.width;
    const boundsBottom = bounds.y + bounds.height;

    // Check if element center is within bounds
    const elementCenterX = elementLeft + rect.width / 2;
    const elementCenterY = elementTop + rect.height / 2;

    const centerInBounds = elementCenterX >= bounds.x &&
                           elementCenterX <= boundsRight &&
                           elementCenterY >= bounds.y &&
                           elementCenterY <= boundsBottom;

    if (centerInBounds) {
      return true;
    }

    // For small elements, also check if they're mostly inside bounds
    // Calculate intersection area
    const intersectLeft = Math.max(elementLeft, bounds.x);
    const intersectTop = Math.max(elementTop, bounds.y);
    const intersectRight = Math.min(elementRight, boundsRight);
    const intersectBottom = Math.min(elementBottom, boundsBottom);

    if (intersectRight <= intersectLeft || intersectBottom <= intersectTop) {
      return false; // No intersection
    }

    const intersectArea = (intersectRight - intersectLeft) * (intersectBottom - intersectTop);
    const elementArea = rect.width * rect.height;

    // Require at least 50% of element to be within bounds
    return intersectArea >= elementArea * 0.5;
  }

  /**
   * Get direct text content (not from children)
   */
  function getDirectTextContent(element) {
    let text = '';
    for (let node of element.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        text += node.textContent;
      }
    }
    return text;
  }

  /**
   * Find label for form element
   */
  function findLabelForElement(element) {
    // Check for explicit label
    if (element.id) {
      const label = document.querySelector(`label[for="${element.id}"]`);
      if (label) {
        return label.textContent.trim();
      }
    }

    // Check for parent label
    const parentLabel = element.closest('label');
    if (parentLabel) {
      return parentLabel.textContent.trim();
    }

    return null;
  }

  /**
   * Deduplicate and sort array by position
   */
  function deduplicateAndSort(array, uniqueKey) {
    const seen = new Set();
    const unique = array.filter(item => {
      const key = item[uniqueKey];
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });

    // Sort by Y position, then X position
    unique.sort((a, b) => {
      const yDiff = (a.position?.y || 0) - (b.position?.y || 0);
      if (Math.abs(yDiff) > 10) { // Same line threshold
        return yDiff;
      }
      return (a.position?.x || 0) - (b.position?.x || 0);
    });

    return unique;
  }

  /**
   * Hide selection UI temporarily
   */
  function hideSelectionUI() {
    if (overlay) overlay.style.display = 'none';
    if (selectionBox) selectionBox.style.display = 'none';
    if (instructionsBox) instructionsBox.style.display = 'none';
  }

  /**
   * Show flash effect
   */
  function showFlashEffect() {
    const flash = document.createElement('div');
    flash.className = 'sitegrab-capture-flash';
    document.body.appendChild(flash);

    setTimeout(() => {
      flash.remove();
    }, 200);
  }

  /**
   * Show toast notification
   */
  function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = 'sitegrab-toast' + (type === 'error' ? ' error' : '');
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  /**
   * Cancel selection
   */
  function cancelSelection() {
    cleanupSelection();
    showToast('Selection cancelled', 'error');
  }

  /**
   * Clean up selection UI and state
   */
  function cleanupSelection() {
    isSelecting = false;
    startX = 0;
    startY = 0;
    currentX = 0;
    currentY = 0;

    detachEventListeners();

    // Remove DOM elements
    if (overlay) {
      overlay.remove();
      overlay = null;
    }
    if (selectionBox) {
      selectionBox.remove();
      selectionBox = null;
    }
    if (instructionsBox) {
      instructionsBox.remove();
      instructionsBox = null;
    }

    selectionInfo = null;
  }

  /**
   * Message listener from background/popup
   */
  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'startSelection') {
      try {
        startSelection();
        sendResponse({ success: true });
      } catch (error) {
        console.error('Error starting selection:', error);
        sendResponse({ success: false, error: error.message });
      }
      return false; // Synchronous response
    }

    if (message.type === 'cancelSelection') {
      try {
        cancelSelection();
        sendResponse({ success: true });
      } catch (error) {
        console.error('Error cancelling selection:', error);
        sendResponse({ success: false, error: error.message });
      }
      return false;
    }

    // Return false for unhandled messages
    return false;
  });

  // Cleanup on page unload
  window.addEventListener('beforeunload', () => {
    if (isSelecting) {
      cleanupSelection();
    }
  });

  // Prevent double initialization
  if (window.siteGrabSelectorInitialized) {
    return;
  }
  window.siteGrabSelectorInitialized = true;

  console.log('SiteGrab Analyzer content script loaded');

})();
