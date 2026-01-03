# SiteGrab Analyzer

**Repo:** https://github.com/DrBenedictPorkins/firefox-ext-sitegrab-analyzer

Firefox extension for capturing page regions and analyzing them with AI vision models.

## Project Structure

```
src/
├── background/
│   └── background.js    # Service worker: queue processing, LLM API calls, storage
├── content/
│   └── selector.js      # Region selector overlay injected into pages
├── pages/
│   ├── viewer.{html,js,css}   # Analysis viewer/gallery page
│   └── options.{html,js,css}  # Settings page
├── popup/
│   └── popup.{html,js,css}    # Toolbar popup
└── styles/
    └── selector.css     # Selector overlay styles
```

## Key Features

- **Region Selection**: Click-drag to select page regions for capture
- **AI Analysis**: Supports Ollama (local), OpenAI, and Anthropic vision models
- **Queue Processing**: Automatic retry with exponential backoff
- **Report Generation**: Select multiple analyses → synthesize into report
- **Dark Theme**: Metallic lava theme throughout

## Development

```bash
npm install
npm run start    # Launch Firefox with extension loaded
npm run test     # Run Jest tests
npm run build    # Build .xpi for distribution
```

## LLM Provider Setup

### Ollama (Default)
- Install Ollama: https://ollama.ai
- Pull a vision model: `ollama pull mistral-small3.1:latest`
- Default URL: `http://localhost:11434`

### OpenAI / Anthropic
- Configure API key in extension options
- Select provider and model

## Architecture Notes

- Uses Manifest V2 (Firefox compatibility)
- Persistent background script for queue state
- Browser storage API for analyses and settings
- Downloads API for debug harness output

## Debug Harness

Lines 1623-1830 in `background.js` contain a debug harness that writes internal state to `sitegrab_internals_dump.md` every 5 seconds. **Remove this section for production releases.**

## Message Types

| Type | Direction | Purpose |
|------|-----------|---------|
| `regionCaptured` | content → bg | New capture to queue |
| `getQueueStatus` | popup → bg | Queue state for UI |
| `generateReport` | viewer → bg | Synthesize selected analyses |
| `getAnalyses` | viewer → bg | Load stored analyses |
| `saveSettings` | options → bg | Persist settings |
