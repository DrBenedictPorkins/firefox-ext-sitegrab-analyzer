# SiteGrab Analyzer

A Firefox extension for capturing page regions and analyzing them with AI vision models. Select any area of a webpage, send it to an LLM for analysis, and build searchable archives of web content.

## Features

- **Region Selection** - Click and drag to capture any part of a webpage
- **AI Analysis** - Extract text, descriptions, and tags using vision models
- **Multiple Providers** - Ollama (local), OpenAI, or Anthropic
- **Queue Processing** - Automatic retry with exponential backoff
- **Analysis Viewer** - Browse, search, and manage captured analyses
- **Report Generation** - Select multiple captures and synthesize into a single report

## Screenshots

### Region Selector
Select any region of a webpage with click-and-drag:

![Region Selector](docs/screenshots/selector.jpg)

### Extension Popup
Quick access to capture, view queue status, and open the viewer:

![Popup](docs/screenshots/popup.jpg)

### Analysis Detail
View captured screenshot with AI-generated analysis:

![Analysis Detail](docs/screenshots/detail.jpg)

### Report Generation
Select multiple analyses and generate a synthesized report:

![Report Modal](docs/screenshots/report-modal.jpg)

### Generated Report
Full rendered report with sources and citations:

![Report](docs/screenshots/report.jpg)

## Installation

### From Source

```bash
git clone https://github.com/yourusername/sitegrab-analyzer.git
cd sitegrab-analyzer
npm install
npm run start  # Opens Firefox with extension loaded
```

### Manual Install

1. Download the latest `.xpi` from Releases
2. In Firefox, go to `about:addons`
3. Click the gear icon → "Install Add-on From File"
4. Select the `.xpi` file

## Setup

### Ollama (Recommended for Local Use)

1. Install [Ollama](https://ollama.ai)
2. Pull a vision model:
   ```bash
   ollama pull mistral-small3.1:latest
   ```
3. Open extension options and set URL to `http://localhost:11434`

### OpenAI / Anthropic

1. Open extension options
2. Select provider
3. Enter your API key
4. Choose a model

## Usage

1. **Capture**: Click the extension icon → "Take Screenshot" → drag to select region
2. **View**: Click "View Analyses" to browse all captures
3. **Search**: Filter analyses by content, URL, or tags
4. **Report**: Select multiple analyses → "Generate Report" to synthesize

## Development

```bash
npm run start     # Run in Firefox with hot reload
npm run test      # Run tests
npm run build     # Build .xpi for distribution
npm run lint      # Lint with web-ext
```

## Project Structure

```
src/
├── background/background.js   # Queue processing, LLM calls, storage
├── content/selector.js        # Region selector overlay
├── pages/
│   ├── viewer.*               # Analysis gallery
│   └── options.*              # Settings page
├── popup/popup.*              # Toolbar popup
└── styles/selector.css        # Selector styles
```

## License

MIT - see [LICENSE](LICENSE)
