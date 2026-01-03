/**
 * Test data for SiteGrab Analyzer Viewer
 * Paste this into the browser console on the viewer page to populate test data
 */

const testData = {
  analyses: [
    {
      id: 'test-001',
      screenshot: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgZmlsbD0iIzRhOTBlMiIvPjx0ZXh0IHg9IjUwJSIgeT0iNTAlIiBmb250LXNpemU9IjI0IiBmaWxsPSJ3aGl0ZSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZG9taW5hbnQtYmFzZWxpbmU9Im1pZGRsZSI+U2FtcGxlIFNjcmVlbnNob3QgMTwvdGV4dD48L3N2Zz4=',
      pageTitle: 'Homepage - Example Website',
      url: 'https://example.com',
      timestamp: Date.now() - 3600000, // 1 hour ago
      analysis: `# Website Analysis

## Overview
This is a comprehensive analysis of the captured webpage region.

## Key Findings
- **Layout**: Clean and modern design
- **Typography**: Uses sans-serif fonts
- **Color Scheme**: Blue and white theme
- **Accessibility**: Good contrast ratios

## Technical Details
The page uses responsive design patterns with CSS Grid and Flexbox.

\`\`\`css
.container {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
}
\`\`\`

## Recommendations
1. Improve mobile navigation
2. Add loading states
3. Optimize images`,
      domMetadata: {
        selector: 'header.main-header',
        width: 1200,
        height: 400,
        elementCount: 15,
        classes: ['header', 'sticky', 'transparent']
      }
    },
    {
      id: 'test-002',
      screenshot: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgZmlsbD0iIzI3YWU2MCIvPjx0ZXh0IHg9IjUwJSIgeT0iNTAlIiBmb250LXNpemU9IjI0IiBmaWxsPSJ3aGl0ZSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZG9taW5hbnQtYmFzZWxpbmU9Im1pZGRsZSI+U2FtcGxlIFNjcmVlbnNob3QgMjwvdGV4dD48L3N2Zz4=',
      pageTitle: 'Product Catalog - Shopping Site',
      url: 'https://shop.example.com/products',
      timestamp: Date.now() - 86400000, // 1 day ago
      analysis: `# Product Grid Analysis

The product catalog displays items in a responsive grid layout.

**Strengths:**
- Clear product images
- Visible pricing
- Quick add-to-cart buttons

**Areas for Improvement:**
- Add product ratings
- Include stock indicators
- Implement filters`,
      domMetadata: {
        selector: '.product-grid',
        width: 1400,
        height: 800,
        productCount: 24
      }
    },
    {
      id: 'test-003',
      screenshot: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgZmlsbD0iI2U3NGMzYyIvPjx0ZXh0IHg9IjUwJSIgeT0iNTAlIiBmb250LXNpemU9IjI0IiBmaWxsPSJ3aGl0ZSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZG9taW5hbnQtYmFzZWxpbmU9Im1pZGRsZSI+U2FtcGxlIFNjcmVlbnNob3QgMzwvdGV4dD48L3N2Zz4=',
      pageTitle: 'Article Page - News Website',
      url: 'https://news.example.com/article/12345',
      timestamp: Date.now() - 172800000, // 2 days ago
      analysis: `# Article Layout Analysis

A typical news article with traditional layout patterns.

## Typography
- Serif font for body text
- Sans-serif for headings
- Line height: 1.6

## Content Structure
1. Hero image
2. Headline
3. Byline and date
4. Article body
5. Related articles

*Note: Consider adding social sharing buttons.*`,
      domMetadata: {
        selector: 'article.post',
        width: 800,
        height: 2400,
        wordCount: 1250,
        readingTime: '5 min'
      }
    },
    {
      id: 'test-004',
      screenshot: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgZmlsbD0iIzk1YTVhNiIvPjx0ZXh0IHg9IjUwJSIgeT0iNTAlIiBmb250LXNpemU9IjI0IiBmaWxsPSJ3aGl0ZSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZG9taW5hbnQtYmFzZWxpbmU9Im1pZGRsZSI+U2FtcGxlIFNjcmVlbnNob3QgNDwvdGV4dD48L3N2Zz4=',
      pageTitle: 'Dashboard - Analytics Platform',
      url: 'https://analytics.example.com/dashboard',
      timestamp: Date.now() - 300000, // 5 minutes ago
      analysis: `# Dashboard UI Analysis

Modern analytics dashboard with data visualization.

## Components
- **Metric Cards**: Display KPIs
- **Charts**: Line, bar, and pie charts
- **Tables**: Sortable data tables
- **Filters**: Date range and category filters

## Performance
Charts render smoothly with \`Canvas\` API. Data updates in real-time via WebSocket.

## UX Recommendations
- Add export functionality
- Implement custom date ranges
- Include data drill-down features`,
      domMetadata: {
        selector: '#dashboard-container',
        width: 1920,
        height: 1080,
        chartCount: 6,
        metricCount: 8
      }
    },
    {
      id: 'test-005',
      screenshot: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgZmlsbD0iI2YzOWMxMiIvPjx0ZXh0IHg9IjUwJSIgeT0iNTAlIiBmb250LXNpemU9IjI0IiBmaWxsPSJ3aGl0ZSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZG9taW5hbnQtYmFzZWxpbmU9Im1pZGRsZSI+U2FtcGxlIFNjcmVlbnNob3QgNTwvdGV4dD48L3N2Zz4=',
      pageTitle: 'Login Form - SaaS Application',
      url: 'https://app.example.com/login',
      timestamp: Date.now() - 604800000, // 1 week ago
      analysis: `# Login Form Analysis

Simple and clean authentication interface.

**Form Fields:**
- Email input (with validation)
- Password input (obscured)
- Remember me checkbox
- Forgot password link

**Security Features:**
- HTTPS enforced
- Password strength indicator
- Rate limiting visible
- 2FA option available

**Design Notes:**
Clean, minimal design following material design principles. Good use of whitespace and clear CTAs.`,
      domMetadata: {
        selector: 'form#login-form',
        width: 400,
        height: 500,
        inputCount: 2,
        buttonCount: 1
      }
    }
  ]
};

// Load test data
console.log('Loading test data...');
browser.storage.local.set(testData).then(() => {
  console.log('Test data loaded successfully!');
  console.log(`Loaded ${testData.analyses.length} sample analyses`);
  console.log('Refresh the page to see the data.');
}).catch(err => {
  console.error('Error loading test data:', err);
});
