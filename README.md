# SiteGrab Analyzer

Capture any part of a webpage. Get AI analysis. Build a searchable archive.

![Region Selector](docs/screenshots/selector.jpg)

## Why?

- Researching a topic across 20 tabs? **Grab the key parts, synthesize into one report.**
- Found a recipe, product spec, or quote you'll need later? **Capture it with context.**
- Building a knowledge base? **AI extracts text, tags, and descriptions automatically.**

## What it does

1. **Select** - Draw a box around anything on any webpage
2. **Analyze** - AI extracts text and generates searchable metadata
3. **Search** - Find captures by content, not just bookmarks
4. **Report** - Select multiple captures → generate a synthesized summary

## Screenshots

| Popup | Analysis | Report |
|-------|----------|--------|
| ![Popup](docs/screenshots/popup.jpg) | ![Detail](docs/screenshots/detail.jpg) | ![Report](docs/screenshots/report.jpg) |

## Quick Start

```bash
# Clone and run
git clone https://github.com/DrBenedictPorkins/firefox-ext-sitegrab-analyzer.git
cd firefox-ext-sitegrab-analyzer
npm install && npm run start

# Pull an AI model (if using Ollama)
ollama pull mistral-small3.1:latest
```

## Supports

- **Ollama** (local, free) - `mistral-small3.1`, `llava`, `llama3.2-vision`
- **OpenAI** - `gpt-4o`, `gpt-4-vision`
- **Anthropic** - `claude-3.5-sonnet`, `claude-3-opus`

## License

MIT
