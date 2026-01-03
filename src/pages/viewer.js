/**
 * SiteGrab Analyzer - Viewer Page
 * Displays and manages captured analyses
 */

// State
let analyses = [];
let filteredAnalyses = [];
let viewMode = 'grid'; // 'grid' or 'list'
let selectedIds = new Set();
let currentAnalysisId = null;

// DOM Elements
const elements = {
  loadingState: null,
  emptyState: null,
  analysesContainer: null,
  analysisCount: null,
  searchInput: null,
  gridViewBtn: null,
  listViewBtn: null,
  selectAllBtn: null,
  clearSelectionBtn: null,
  bulkOperations: null,
  bulkCount: null,
  generateReportBtn: null,
  exportSelectedBtn: null,
  deleteSelectedBtn: null,
  cancelSelectionBtn: null,
  detailModal: null,
  modalOverlay: null,
  modalClose: null,
  detailImage: null,
  detailUrl: null,
  detailPageTitle: null,
  detailTimestamp: null,
  detailAnalysis: null,
  detailDomMetadata: null,
  domMetadataToggle: null,
  domMetadataContent: null,
  downloadMarkdownBtn: null,
  downloadImageBtn: null,
  deleteAnalysisBtn: null,
  // Report modal
  reportModal: null,
  reportModalOverlay: null,
  reportModalClose: null,
  reportLoading: null,
  reportContent: null,
  reportSources: null,
  reportText: null,
  copyReportBtn: null,
  downloadReportBtn: null,
  openReportTabBtn: null,
  deleteSourcesBtn: null,
  closeReportBtn: null
};

// Current report data for export
let currentReport = null;
let currentReportSources = [];

// Initialize
document.addEventListener('DOMContentLoaded', init);

function init() {
  // Cache DOM elements
  cacheElements();

  // Set up event listeners
  setupEventListeners();

  // Load analyses from storage
  loadAnalyses();
}

function cacheElements() {
  elements.loadingState = document.getElementById('loadingState');
  elements.emptyState = document.getElementById('emptyState');
  elements.analysesContainer = document.getElementById('analysesContainer');
  elements.analysisCount = document.getElementById('analysisCount');
  elements.searchInput = document.getElementById('searchInput');
  elements.gridViewBtn = document.getElementById('gridViewBtn');
  elements.listViewBtn = document.getElementById('listViewBtn');
  elements.selectAllBtn = document.getElementById('selectAllBtn');
  elements.clearSelectionBtn = document.getElementById('clearSelectionBtn');
  elements.bulkOperations = document.getElementById('bulkOperations');
  elements.bulkCount = document.getElementById('bulkCount');
  elements.generateReportBtn = document.getElementById('generateReportBtn');
  elements.exportSelectedBtn = document.getElementById('exportSelectedBtn');
  elements.deleteSelectedBtn = document.getElementById('deleteSelectedBtn');
  elements.cancelSelectionBtn = document.getElementById('cancelSelectionBtn');
  elements.detailModal = document.getElementById('detailModal');
  elements.modalOverlay = document.getElementById('modalOverlay');
  elements.modalClose = document.getElementById('modalClose');
  elements.detailImage = document.getElementById('detailImage');
  elements.detailUrl = document.getElementById('detailUrl');
  elements.detailPageTitle = document.getElementById('detailPageTitle');
  elements.detailTimestamp = document.getElementById('detailTimestamp');
  elements.detailAnalysis = document.getElementById('detailAnalysis');
  elements.detailDomMetadata = document.getElementById('detailDomMetadata');
  elements.domMetadataToggle = document.getElementById('domMetadataToggle');
  elements.domMetadataContent = document.getElementById('domMetadataContent');
  elements.downloadMarkdownBtn = document.getElementById('downloadMarkdownBtn');
  elements.downloadImageBtn = document.getElementById('downloadImageBtn');
  elements.deleteAnalysisBtn = document.getElementById('deleteAnalysisBtn');
  // Report modal
  elements.reportModal = document.getElementById('reportModal');
  elements.reportModalOverlay = document.getElementById('reportModalOverlay');
  elements.reportModalClose = document.getElementById('reportModalClose');
  elements.reportLoading = document.getElementById('reportLoading');
  elements.reportContent = document.getElementById('reportContent');
  elements.reportSources = document.getElementById('reportSources');
  elements.reportText = document.getElementById('reportText');
  elements.copyReportBtn = document.getElementById('copyReportBtn');
  elements.downloadReportBtn = document.getElementById('downloadReportBtn');
  elements.openReportTabBtn = document.getElementById('openReportTabBtn');
  elements.deleteSourcesBtn = document.getElementById('deleteSourcesBtn');
  elements.closeReportBtn = document.getElementById('closeReportBtn');
}

function setupEventListeners() {
  // Search
  elements.searchInput.addEventListener('input', handleSearch);

  // View toggle
  elements.gridViewBtn.addEventListener('click', () => setViewMode('grid'));
  elements.listViewBtn.addEventListener('click', () => setViewMode('list'));

  // Selection controls
  elements.selectAllBtn.addEventListener('click', handleSelectAll);
  elements.clearSelectionBtn.addEventListener('click', handleCancelSelection);

  // Bulk operations
  elements.generateReportBtn.addEventListener('click', handleGenerateReport);
  elements.exportSelectedBtn.addEventListener('click', handleExportSelected);
  elements.deleteSelectedBtn.addEventListener('click', handleDeleteSelected);
  elements.cancelSelectionBtn.addEventListener('click', handleCancelSelection);

  // Detail Modal
  elements.modalOverlay.addEventListener('click', closeModal);
  elements.modalClose.addEventListener('click', closeModal);
  elements.domMetadataToggle.addEventListener('click', toggleDomMetadata);
  elements.downloadMarkdownBtn.addEventListener('click', handleDownloadMarkdown);
  elements.downloadImageBtn.addEventListener('click', handleDownloadImage);
  elements.deleteAnalysisBtn.addEventListener('click', handleDeleteAnalysis);

  // Report Modal
  elements.reportModalOverlay.addEventListener('click', closeReportModal);
  elements.reportModalClose.addEventListener('click', closeReportModal);
  elements.closeReportBtn.addEventListener('click', closeReportModal);
  elements.copyReportBtn.addEventListener('click', handleCopyReport);
  elements.downloadReportBtn.addEventListener('click', handleDownloadReport);
  elements.openReportTabBtn.addEventListener('click', handleOpenReportTab);
  elements.deleteSourcesBtn.addEventListener('click', handleDeleteSources);

  // Keyboard shortcuts
  document.addEventListener('keydown', handleKeyboard);
}

// Load analyses from storage
async function loadAnalyses() {
  try {
    showLoading(true);

    const result = await browser.storage.local.get('analyses');
    analyses = result.analyses || [];

    // Sort by timestamp (newest first)
    analyses.sort((a, b) => b.timestamp - a.timestamp);

    filteredAnalyses = [...analyses];
    renderAnalyses();
    updateUI();

    // Check for URL hash to auto-open detail modal
    checkUrlHashForDetail();
  } catch (error) {
    console.error('Error loading analyses:', error);
    showError('Failed to load analyses');
  } finally {
    showLoading(false);
  }
}

// Check URL hash for analysis ID and open detail modal
function checkUrlHashForDetail() {
  const hash = window.location.hash;
  if (hash && hash.length > 1) {
    const analysisId = hash.substring(1); // Remove the '#'
    const analysis = analyses.find(a => a.id === analysisId);
    if (analysis) {
      openDetailModal(analysisId);
    }
  }
}

// Save analyses to storage
async function saveAnalyses() {
  try {
    await browser.storage.local.set({ analyses });
  } catch (error) {
    console.error('Error saving analyses:', error);
    throw error;
  }
}

// Render analyses
function renderAnalyses() {
  if (filteredAnalyses.length === 0) {
    showEmpty(true);
    return;
  }

  showEmpty(false);

  const html = filteredAnalyses.map(analysis => createAnalysisCard(analysis)).join('');
  elements.analysesContainer.innerHTML = html;

  // Add event listeners to cards
  document.querySelectorAll('.analysis-card').forEach(card => {
    const id = card.dataset.id;

    card.addEventListener('click', (e) => {
      // Don't open modal if clicking checkbox or delete button
      if (e.target.closest('.card-checkbox') || e.target.closest('.card-delete-btn')) {
        return;
      }
      openDetailModal(id);
    });

    const checkbox = card.querySelector('.card-checkbox');
    if (checkbox) {
      checkbox.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleSelection(id);
      });
    }

    const deleteBtn = card.querySelector('.card-delete-btn');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        handleDeleteSingle(id);
      });
    }
  });
}

// Create analysis card HTML
function createAnalysisCard(analysis) {
  const isSelected = selectedIds.has(analysis.id);
  const preview = truncateText(stripMarkdown(analysis.analysis), 150);
  const timestamp = formatTimestamp(analysis.timestamp);

  return `
    <div class="analysis-card ${isSelected ? 'selected' : ''}" data-id="${analysis.id}">
      <div class="card-thumbnail">
        <img src="${analysis.imageData}" alt="Screenshot">
      </div>
      <div class="card-content">
        <h3 class="card-title">${escapeHtml(analysis.pageTitle || 'Untitled')}</h3>
        <div class="card-url">${escapeHtml(truncateText(analysis.pageUrl, 60))}</div>
        <div class="card-preview">${escapeHtml(preview)}</div>
        <div class="card-footer">
          <span class="card-timestamp">${timestamp}</span>
          <div class="card-actions">
            <input type="checkbox" class="card-checkbox" ${isSelected ? 'checked' : ''}>
            <button class="card-delete-btn">Delete</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

// Handle search
function handleSearch() {
  const query = elements.searchInput.value.toLowerCase().trim();

  if (!query) {
    filteredAnalyses = [...analyses];
  } else {
    filteredAnalyses = analyses.filter(analysis => {
      const searchableText = [
        analysis.pageTitle,
        analysis.pageUrl,
        analysis.analysis,
        analysis.domMetadata?.selector
      ].filter(Boolean).join(' ').toLowerCase();

      return searchableText.includes(query);
    });
  }

  // Clear selection when filter changes to avoid confusion
  selectedIds.clear();

  renderAnalyses();
  updateUI();
}

// Set view mode
function setViewMode(mode) {
  viewMode = mode;

  // Update button states
  elements.gridViewBtn.classList.toggle('active', mode === 'grid');
  elements.listViewBtn.classList.toggle('active', mode === 'list');

  // Update container classes
  elements.analysesContainer.classList.remove('grid-view', 'list-view');
  elements.analysesContainer.classList.add(`${mode}-view`);
}

// Toggle selection
function toggleSelection(id) {
  if (selectedIds.has(id)) {
    selectedIds.delete(id);
  } else {
    selectedIds.add(id);
  }

  updateUI();
  renderAnalyses();
}

// Handle export selected
async function handleExportSelected() {
  const selected = analyses.filter(a => selectedIds.has(a.id));

  if (selected.length === 0) {
    return;
  }

  if (selected.length === 1) {
    // Export single analysis
    await exportAnalysis(selected[0]);
  } else {
    // Export multiple as JSON
    await exportMultipleAnalyses(selected);
  }
}

// Handle delete selected
async function handleDeleteSelected() {
  const count = selectedIds.size;

  if (count === 0) {
    return;
  }

  const confirmed = confirm(`Delete ${count} selected ${count === 1 ? 'analysis' : 'analyses'}?`);

  if (!confirmed) {
    return;
  }

  try {
    // Remove selected analyses
    analyses = analyses.filter(a => !selectedIds.has(a.id));
    await saveAnalyses();

    // Clear selection
    selectedIds.clear();

    // Update UI
    filteredAnalyses = [...analyses];
    renderAnalyses();
    updateUI();
  } catch (error) {
    console.error('Error deleting analyses:', error);
    alert('Failed to delete analyses');
  }
}

// Handle select all
function handleSelectAll() {
  filteredAnalyses.forEach(a => selectedIds.add(a.id));
  updateUI();
  renderAnalyses();
}

// Handle cancel selection
function handleCancelSelection() {
  selectedIds.clear();
  updateUI();
  renderAnalyses();
}

// Handle delete single
async function handleDeleteSingle(id) {
  const analysis = analyses.find(a => a.id === id);

  if (!analysis) {
    return;
  }

  const confirmed = confirm('Delete this analysis?');

  if (!confirmed) {
    return;
  }

  try {
    analyses = analyses.filter(a => a.id !== id);
    await saveAnalyses();

    filteredAnalyses = filteredAnalyses.filter(a => a.id !== id);
    renderAnalyses();
    updateUI();
  } catch (error) {
    console.error('Error deleting analysis:', error);
    alert('Failed to delete analysis');
  }
}

// Open detail modal
function openDetailModal(id) {
  const analysis = analyses.find(a => a.id === id);

  if (!analysis) {
    return;
  }

  currentAnalysisId = id;

  // Populate modal
  elements.detailImage.src = analysis.imageData;
  elements.detailUrl.href = analysis.pageUrl;
  elements.detailUrl.textContent = analysis.pageUrl;
  elements.detailPageTitle.textContent = analysis.pageTitle || 'Untitled';
  elements.detailTimestamp.textContent = formatTimestamp(analysis.timestamp, true);
  elements.detailAnalysis.innerHTML = renderMarkdown(analysis.analysis);
  elements.detailDomMetadata.textContent = JSON.stringify(analysis.domMetadata || {}, null, 2);

  // Show modal
  elements.detailModal.classList.add('active');
  document.body.style.overflow = 'hidden';
}

// Close modal
function closeModal() {
  elements.detailModal.classList.remove('active');
  document.body.style.overflow = '';
  currentAnalysisId = null;

  // Reset DOM metadata collapse
  elements.domMetadataToggle.classList.remove('expanded');
  elements.domMetadataContent.classList.remove('expanded');
}

// Toggle DOM metadata
function toggleDomMetadata() {
  elements.domMetadataToggle.classList.toggle('expanded');
  elements.domMetadataContent.classList.toggle('expanded');
}

// Handle download markdown
async function handleDownloadMarkdown() {
  if (!currentAnalysisId) {
    return;
  }

  const analysis = analyses.find(a => a.id === currentAnalysisId);

  if (!analysis) {
    return;
  }

  const markdown = generateMarkdownExport(analysis);
  const blob = new Blob([markdown], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);

  await browser.downloads.download({
    url,
    filename: `sitegrab-${analysis.id}.md`,
    saveAs: true
  });

  URL.revokeObjectURL(url);
}

// Handle download image
async function handleDownloadImage() {
  if (!currentAnalysisId) {
    return;
  }

  const analysis = analyses.find(a => a.id === currentAnalysisId);

  if (!analysis) {
    return;
  }

  await browser.downloads.download({
    url: analysis.imageData,
    filename: `sitegrab-${analysis.id}.png`,
    saveAs: true
  });
}

// Handle delete analysis (from modal)
async function handleDeleteAnalysis() {
  if (!currentAnalysisId) {
    return;
  }

  const confirmed = confirm('Delete this analysis?');

  if (!confirmed) {
    return;
  }

  try {
    analyses = analyses.filter(a => a.id !== currentAnalysisId);
    await saveAnalyses();

    filteredAnalyses = filteredAnalyses.filter(a => a.id !== currentAnalysisId);

    closeModal();
    renderAnalyses();
    updateUI();
  } catch (error) {
    console.error('Error deleting analysis:', error);
    alert('Failed to delete analysis');
  }
}

// Export single analysis
async function exportAnalysis(analysis) {
  const markdown = generateMarkdownExport(analysis);
  const blob = new Blob([markdown], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);

  await browser.downloads.download({
    url,
    filename: `sitegrab-${analysis.id}.md`,
    saveAs: true
  });

  URL.revokeObjectURL(url);
}

// Export multiple analyses
async function exportMultipleAnalyses(selectedAnalyses) {
  const exportData = {
    exportDate: new Date().toISOString(),
    count: selectedAnalyses.length,
    analyses: selectedAnalyses
  };

  const json = JSON.stringify(exportData, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  await browser.downloads.download({
    url,
    filename: `sitegrab-export-${Date.now()}.json`,
    saveAs: true
  });

  URL.revokeObjectURL(url);
}

// Generate markdown export
function generateMarkdownExport(analysis) {
  return `# ${analysis.pageTitle || 'Untitled'}

**URL:** ${analysis.pageUrl}
**Captured:** ${formatTimestamp(analysis.timestamp, true)}
**ID:** ${analysis.id}

## Analysis

${analysis.analysis}

## DOM Metadata

\`\`\`json
${JSON.stringify(analysis.domMetadata || {}, null, 2)}
\`\`\`

---
*Exported from SiteGrab Analyzer*
`;
}

// Handle generate report
async function handleGenerateReport() {
  const selected = analyses.filter(a => selectedIds.has(a.id));

  if (selected.length === 0) {
    return;
  }

  // Store sources for later
  currentReportSources = selected;
  currentReport = null;

  // Open report modal in loading state
  openReportModal();

  try {
    // Send to background for LLM processing
    const response = await browser.runtime.sendMessage({
      type: 'generateReport',
      analyses: selected.map(a => ({
        id: a.id,
        pageTitle: a.pageTitle,
        pageUrl: a.pageUrl,
        analysis: a.analysis
      }))
    });

    if (!response.success) {
      throw new Error(response.error || 'Failed to generate report');
    }

    // Store report and display
    currentReport = response.report;
    displayReport(response.report, selected);
  } catch (error) {
    console.error('Report generation error:', error);
    elements.reportText.innerHTML = `<p style="color: var(--danger);">Error: ${escapeHtml(error.message)}</p>`;
    elements.reportLoading.style.display = 'none';
    elements.reportContent.classList.add('active');
  }
}

// Open report modal
function openReportModal() {
  elements.reportLoading.style.display = 'flex';
  elements.reportContent.classList.remove('active');
  elements.reportModal.classList.add('active');
  document.body.style.overflow = 'hidden';
}

// Close report modal
function closeReportModal() {
  elements.reportModal.classList.remove('active');
  document.body.style.overflow = '';
}

// Display report in modal
function displayReport(report, sources) {
  // Deduplicate sources by URL
  const uniqueSources = [];
  const seenUrls = new Set();
  sources.forEach(source => {
    if (!seenUrls.has(source.pageUrl)) {
      seenUrls.add(source.pageUrl);
      uniqueSources.push(source);
    }
  });

  // Build sources list
  let sourcesHtml = '<div class="report-sources-title">Sources</div>';
  uniqueSources.forEach((source, index) => {
    const num = index + 1;
    sourcesHtml += `
      <div class="report-source-item">
        <span class="report-source-num">${num}</span>
        <span class="report-source-title">${escapeHtml(source.pageTitle || 'Untitled')}</span>
        <span class="report-source-url"><a href="${escapeHtml(source.pageUrl)}" target="_blank">${escapeHtml(truncateText(source.pageUrl, 40))}</a></span>
      </div>
    `;
  });
  elements.reportSources.innerHTML = sourcesHtml;

  // Render report markdown
  elements.reportText.innerHTML = renderMarkdown(report);

  // Show content, hide loading
  elements.reportLoading.style.display = 'none';
  elements.reportContent.classList.add('active');
}

// Copy report to clipboard
async function handleCopyReport() {
  if (!currentReport) {
    return;
  }

  try {
    // Build full markdown with sources
    const fullReport = buildExportableReport();
    await navigator.clipboard.writeText(fullReport);

    // Visual feedback
    const originalText = elements.copyReportBtn.textContent;
    elements.copyReportBtn.textContent = 'Copied!';
    setTimeout(() => {
      elements.copyReportBtn.textContent = originalText;
    }, 1500);
  } catch (error) {
    console.error('Copy failed:', error);
    alert('Failed to copy to clipboard');
  }
}

// Download report as markdown
async function handleDownloadReport() {
  if (!currentReport) {
    return;
  }

  const fullReport = buildExportableReport();
  const blob = new Blob([fullReport], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);

  await browser.downloads.download({
    url,
    filename: `sitegrab-report-${Date.now()}.md`,
    saveAs: true
  });

  URL.revokeObjectURL(url);
}

// Open report in new tab as rendered HTML
function handleOpenReportTab() {
  if (!currentReport) {
    return;
  }

  const uniqueSources = getUniqueSources();

  // Build sources HTML
  let sourcesHtml = '<div class="sources"><h2>Sources</h2>';
  uniqueSources.forEach((source, index) => {
    const num = index + 1;
    sourcesHtml += `<div class="source-item"><span class="source-num">[${num}]</span> <strong>${escapeHtml(source.pageTitle || 'Untitled')}</strong><br><a href="${escapeHtml(source.pageUrl)}" target="_blank">${escapeHtml(source.pageUrl)}</a></div>`;
  });
  sourcesHtml += '</div><hr>';

  // Build full HTML document
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SiteGrab Report</title>
  <style>
    :root {
      --lava-orange: #e8734d;
      --lava-ember: #f0956a;
      --bg-base: #1e1e1e;
      --bg-card: #2a2a2a;
      --text-primary: #d4d4d4;
      --text-secondary: #909090;
      --border-subtle: #353535;
    }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', sans-serif;
      background: var(--bg-base);
      color: var(--text-primary);
      line-height: 1.6;
      padding: 40px;
      max-width: 900px;
      margin: 0 auto;
    }
    h1 { color: var(--lava-ember); margin-bottom: 8px; font-size: 24px; }
    h2 { color: var(--text-primary); margin: 24px 0 12px; font-size: 18px; }
    h3 { color: var(--text-primary); margin: 20px 0 10px; font-size: 16px; }
    p { margin-bottom: 12px; }
    a { color: var(--lava-ember); }
    a:hover { color: var(--lava-orange); }
    hr { border: none; border-top: 1px solid var(--border-subtle); margin: 24px 0; }
    code { background: var(--bg-card); padding: 2px 6px; font-family: 'SF Mono', Monaco, monospace; font-size: 13px; }
    pre { background: var(--bg-card); padding: 16px; overflow-x: auto; margin: 12px 0; border: 1px solid var(--border-subtle); }
    pre code { background: none; padding: 0; }
    ul, ol { margin: 12px 0; padding-left: 24px; }
    li { margin-bottom: 6px; }
    strong { color: var(--lava-ember); }
    blockquote { border-left: 3px solid var(--lava-ember); padding-left: 16px; margin: 12px 0; color: var(--text-secondary); }
    .header { margin-bottom: 24px; padding-bottom: 16px; border-bottom: 1px solid var(--border-subtle); }
    .meta { font-size: 13px; color: var(--text-secondary); }
    .sources { background: var(--bg-card); padding: 16px; margin-bottom: 24px; border: 1px solid var(--border-subtle); }
    .sources h2 { margin-top: 0; font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px; color: var(--text-secondary); }
    .source-item { margin: 12px 0; font-size: 13px; }
    .source-num { color: var(--lava-ember); font-weight: 600; }
    .report-content { background: var(--bg-card); padding: 24px; border: 1px solid var(--border-subtle); }
  </style>
</head>
<body>
  <div class="header">
    <h1>SiteGrab Report</h1>
    <div class="meta">Generated: ${new Date().toLocaleString()} | Sources: ${uniqueSources.length} pages (${currentReportSources.length} snippets)</div>
  </div>
  ${sourcesHtml}
  <div class="report-content">
    ${renderMarkdown(currentReport)}
  </div>
</body>
</html>`;

  // Open in new tab using blob URL
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
}

// Delete source analyses used in report
async function handleDeleteSources() {
  if (currentReportSources.length === 0) {
    return;
  }

  const count = currentReportSources.length;
  const confirmed = confirm(`Delete ${count} source ${count === 1 ? 'analysis' : 'analyses'} used in this report?`);

  if (!confirmed) {
    return;
  }

  try {
    // Get IDs to delete
    const idsToDelete = new Set(currentReportSources.map(s => s.id));

    // Remove from analyses
    analyses = analyses.filter(a => !idsToDelete.has(a.id));
    await saveAnalyses();

    // Clear selection
    selectedIds.clear();

    // Update filtered list
    filteredAnalyses = filteredAnalyses.filter(a => !idsToDelete.has(a.id));

    // Close modal and refresh
    closeReportModal();
    renderAnalyses();
    updateUI();

    // Clear report state
    currentReport = null;
    currentReportSources = [];
  } catch (error) {
    console.error('Error deleting sources:', error);
    alert('Failed to delete sources');
  }
}

// Get deduplicated sources
function getUniqueSources() {
  const uniqueSources = [];
  const seenUrls = new Set();
  currentReportSources.forEach(source => {
    if (!seenUrls.has(source.pageUrl)) {
      seenUrls.add(source.pageUrl);
      uniqueSources.push(source);
    }
  });
  return uniqueSources;
}

// Build exportable report with sources header
function buildExportableReport() {
  const uniqueSources = getUniqueSources();

  let output = `# SiteGrab Report\n\n`;
  output += `**Generated:** ${new Date().toLocaleString()}\n`;
  output += `**Sources:** ${uniqueSources.length} pages (${currentReportSources.length} snippets)\n\n`;

  // Sources section
  output += `## Sources\n\n`;
  uniqueSources.forEach((source, index) => {
    const num = index + 1;
    output += `[${num}] ${source.pageTitle || 'Untitled'}\n`;
    output += `    ${source.pageUrl}\n\n`;
  });

  output += `---\n\n`;
  output += currentReport;

  return output;
}

// Keyboard shortcuts
function handleKeyboard(e) {
  // Escape key closes modals
  if (e.key === 'Escape') {
    if (elements.reportModal.classList.contains('active')) {
      closeReportModal();
    } else if (elements.detailModal.classList.contains('active')) {
      closeModal();
    }
  }

  // Ctrl/Cmd + A selects all (when not in input)
  if ((e.ctrlKey || e.metaKey) && e.key === 'a' && e.target.tagName !== 'INPUT') {
    e.preventDefault();
    filteredAnalyses.forEach(a => selectedIds.add(a.id));
    updateUI();
    renderAnalyses();
  }
}

// Update UI state
function updateUI() {
  // Update count
  elements.analysisCount.textContent = `${analyses.length} ${analyses.length === 1 ? 'analysis' : 'analyses'}`;

  // Update bulk operations bar
  if (selectedIds.size > 0) {
    elements.bulkOperations.classList.add('active');
    elements.bulkCount.textContent = `${selectedIds.size} selected`;
  } else {
    elements.bulkOperations.classList.remove('active');
  }

  // Show/hide analyses container
  if (filteredAnalyses.length > 0) {
    elements.analysesContainer.classList.add('active', `${viewMode}-view`);
  } else {
    elements.analysesContainer.classList.remove('active');
  }
}

// Show/hide loading state
function showLoading(show) {
  elements.loadingState.classList.toggle('active', show);
}

// Show/hide empty state
function showEmpty(show) {
  elements.emptyState.classList.toggle('active', show);
}

// Show error
function showError(message) {
  alert(message);
}

// Format timestamp
function formatTimestamp(timestamp, detailed = false) {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now - date;

  // Less than 1 minute
  if (diff < 60000) {
    return 'Just now';
  }

  // Less than 1 hour
  if (diff < 3600000) {
    const minutes = Math.floor(diff / 60000);
    return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
  }

  // Less than 24 hours
  if (diff < 86400000) {
    const hours = Math.floor(diff / 3600000);
    return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  }

  // Less than 7 days
  if (diff < 604800000) {
    const days = Math.floor(diff / 86400000);
    return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  }

  // Detailed format
  if (detailed) {
    return date.toLocaleString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  // Date only
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

// Simple markdown renderer
function renderMarkdown(text) {
  if (!text) {
    return '';
  }

  let html = escapeHtml(text);

  // Headers
  html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
  html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
  html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

  // Bold
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/__(.+?)__/g, '<strong>$1</strong>');

  // Italic
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
  html = html.replace(/_(.+?)_/g, '<em>$1</em>');

  // Code blocks
  html = html.replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>');

  // Inline code
  html = html.replace(/`(.+?)`/g, '<code>$1</code>');

  // Links
  html = html.replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2" target="_blank">$1</a>');

  // Lists
  html = html.replace(/^\* (.+$)/gim, '<li>$1</li>');
  html = html.replace(/^\- (.+$)/gim, '<li>$1</li>');
  html = html.replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');

  // Line breaks
  html = html.replace(/\n\n/g, '</p><p>');
  html = html.replace(/\n/g, '<br>');

  // Wrap in paragraphs
  html = '<p>' + html + '</p>';

  // Clean up
  html = html.replace(/<p><\/p>/g, '');
  html = html.replace(/<p>(<h[1-6]>)/g, '$1');
  html = html.replace(/(<\/h[1-6]>)<\/p>/g, '$1');
  html = html.replace(/<p>(<ul>)/g, '$1');
  html = html.replace(/(<\/ul>)<\/p>/g, '$1');
  html = html.replace(/<p>(<pre>)/g, '$1');
  html = html.replace(/(<\/pre>)<\/p>/g, '$1');

  return html;
}

// Strip markdown
function stripMarkdown(text) {
  if (!text) {
    return '';
  }

  return text
    .replace(/[#*_`\[\]()]/g, '')
    .replace(/\n+/g, ' ')
    .trim();
}

// Truncate text
function truncateText(text, maxLength) {
  if (!text || text.length <= maxLength) {
    return text || '';
  }

  return text.substring(0, maxLength) + '...';
}

// Escape HTML
function escapeHtml(text) {
  if (!text) {
    return '';
  }

  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
