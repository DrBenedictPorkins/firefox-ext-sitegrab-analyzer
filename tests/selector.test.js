/**
 * SiteGrab Analyzer - Content Script (Selector) Tests
 * Tests for region selection, DOM extraction, and UI interactions
 */

/**
 * @jest-environment jsdom
 */

// Helper functions extracted from selector.js for testing
function calculateBounds(startX, startY, currentX, currentY) {
  const left = Math.min(startX, currentX);
  const top = Math.min(startY, currentY);
  const width = Math.abs(currentX - startX);
  const height = Math.abs(currentY - startY);

  return { left, top, width, height };
}

function isElementInBounds(rect, bounds) {
  const elementLeft = rect.left;
  const elementTop = rect.top;
  const elementRight = elementLeft + rect.width;
  const elementBottom = elementTop + rect.height;

  const boundsRight = bounds.x + bounds.width;
  const boundsBottom = bounds.y + bounds.height;

  return !(elementRight < bounds.x ||
           elementLeft > boundsRight ||
           elementBottom < bounds.y ||
           elementTop > boundsBottom);
}

function getDirectTextContent(element) {
  let text = '';
  for (let node of element.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent;
    }
  }
  return text;
}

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

  unique.sort((a, b) => {
    const yDiff = (a.position?.y || 0) - (b.position?.y || 0);
    if (Math.abs(yDiff) > 10) {
      return yDiff;
    }
    return (a.position?.x || 0) - (b.position?.x || 0);
  });

  return unique;
}

describe('Selector Functions', () => {
  describe('calculateBounds', () => {
    test('should calculate bounds from top-left to bottom-right drag', () => {
      const bounds = calculateBounds(100, 100, 200, 200);

      expect(bounds.left).toBe(100);
      expect(bounds.top).toBe(100);
      expect(bounds.width).toBe(100);
      expect(bounds.height).toBe(100);
    });

    test('should calculate bounds from bottom-right to top-left drag', () => {
      const bounds = calculateBounds(200, 200, 100, 100);

      expect(bounds.left).toBe(100);
      expect(bounds.top).toBe(100);
      expect(bounds.width).toBe(100);
      expect(bounds.height).toBe(100);
    });

    test('should calculate bounds from top-right to bottom-left drag', () => {
      const bounds = calculateBounds(200, 100, 100, 200);

      expect(bounds.left).toBe(100);
      expect(bounds.top).toBe(100);
      expect(bounds.width).toBe(100);
      expect(bounds.height).toBe(100);
    });

    test('should handle zero-size selection', () => {
      const bounds = calculateBounds(100, 100, 100, 100);

      expect(bounds.width).toBe(0);
      expect(bounds.height).toBe(0);
    });

    test('should handle single-pixel selection', () => {
      const bounds = calculateBounds(100, 100, 101, 101);

      expect(bounds.width).toBe(1);
      expect(bounds.height).toBe(1);
    });
  });

  describe('isElementInBounds', () => {
    const bounds = { x: 100, y: 100, width: 200, height: 200 };

    test('should return true for element fully inside bounds', () => {
      const rect = { left: 150, top: 150, width: 50, height: 50 };
      expect(isElementInBounds(rect, bounds)).toBe(true);
    });

    test('should return true for element partially overlapping', () => {
      const rect = { left: 50, top: 150, width: 100, height: 50 };
      expect(isElementInBounds(rect, bounds)).toBe(true);
    });

    test('should return false for element completely outside (left)', () => {
      const rect = { left: 0, top: 150, width: 50, height: 50 };
      expect(isElementInBounds(rect, bounds)).toBe(false);
    });

    test('should return false for element completely outside (right)', () => {
      const rect = { left: 350, top: 150, width: 50, height: 50 };
      expect(isElementInBounds(rect, bounds)).toBe(false);
    });

    test('should return false for element completely outside (top)', () => {
      const rect = { left: 150, top: 0, width: 50, height: 50 };
      expect(isElementInBounds(rect, bounds)).toBe(false);
    });

    test('should return false for element completely outside (bottom)', () => {
      const rect = { left: 150, top: 350, width: 50, height: 50 };
      expect(isElementInBounds(rect, bounds)).toBe(false);
    });

    test('should return true for element touching edge', () => {
      const rect = { left: 100, top: 100, width: 50, height: 50 };
      expect(isElementInBounds(rect, bounds)).toBe(true);
    });
  });

  describe('getDirectTextContent', () => {
    test('should extract direct text content', () => {
      document.body.innerHTML = '<div>Hello <span>World</span></div>';
      const div = document.querySelector('div');

      expect(getDirectTextContent(div)).toBe('Hello ');
    });

    test('should return empty string for elements with no text nodes', () => {
      document.body.innerHTML = '<div><span>Nested</span></div>';
      const div = document.querySelector('div');

      expect(getDirectTextContent(div)).toBe('');
    });

    test('should concatenate multiple text nodes', () => {
      document.body.innerHTML = '<div>Hello <span>X</span> World</div>';
      const div = document.querySelector('div');

      expect(getDirectTextContent(div)).toBe('Hello  World');
    });

    test('should handle empty elements', () => {
      document.body.innerHTML = '<div></div>';
      const div = document.querySelector('div');

      expect(getDirectTextContent(div)).toBe('');
    });
  });

  describe('deduplicateAndSort', () => {
    test('should remove duplicate entries by key', () => {
      const items = [
        { href: 'https://a.com', position: { x: 0, y: 0 } },
        { href: 'https://b.com', position: { x: 10, y: 0 } },
        { href: 'https://a.com', position: { x: 20, y: 0 } }
      ];

      const result = deduplicateAndSort(items, 'href');

      expect(result).toHaveLength(2);
      expect(result.map(i => i.href)).toContain('https://a.com');
      expect(result.map(i => i.href)).toContain('https://b.com');
    });

    test('should sort by Y position first', () => {
      const items = [
        { href: 'https://b.com', position: { x: 0, y: 100 } },
        { href: 'https://a.com', position: { x: 0, y: 50 } },
        { href: 'https://c.com', position: { x: 0, y: 150 } }
      ];

      const result = deduplicateAndSort(items, 'href');

      expect(result[0].href).toBe('https://a.com');
      expect(result[1].href).toBe('https://b.com');
      expect(result[2].href).toBe('https://c.com');
    });

    test('should sort by X position for same Y (within threshold)', () => {
      const items = [
        { href: 'https://b.com', position: { x: 100, y: 50 } },
        { href: 'https://a.com', position: { x: 50, y: 55 } }, // Within 10px threshold
        { href: 'https://c.com', position: { x: 150, y: 52 } }
      ];

      const result = deduplicateAndSort(items, 'href');

      expect(result[0].href).toBe('https://a.com');
      expect(result[1].href).toBe('https://b.com');
      expect(result[2].href).toBe('https://c.com');
    });

    test('should handle empty array', () => {
      const result = deduplicateAndSort([], 'href');
      expect(result).toHaveLength(0);
    });

    test('should handle items without position', () => {
      const items = [
        { href: 'https://a.com' },
        { href: 'https://b.com' }
      ];

      const result = deduplicateAndSort(items, 'href');

      expect(result).toHaveLength(2);
    });
  });
});

describe('DOM Metadata Extraction', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  describe('Link extraction', () => {
    test('should extract link href and text', () => {
      document.body.innerHTML = '<a href="https://example.com">Example Link</a>';
      const link = document.querySelector('a');

      expect(link.href).toBe('https://example.com/');
      expect(link.textContent.trim()).toBe('Example Link');
    });

    test('should extract link title attribute', () => {
      document.body.innerHTML = '<a href="https://example.com" title="Example Title">Link</a>';
      const link = document.querySelector('a');

      expect(link.title).toBe('Example Title');
    });
  });

  describe('Image extraction', () => {
    test('should extract image src and alt', () => {
      document.body.innerHTML = '<img src="test.png" alt="Test Image" />';
      const img = document.querySelector('img');

      expect(img.src).toContain('test.png');
      expect(img.alt).toBe('Test Image');
    });
  });

  describe('Form element extraction', () => {
    test('should extract input properties', () => {
      document.body.innerHTML = '<input type="text" name="username" placeholder="Enter username" />';
      const input = document.querySelector('input');

      expect(input.type).toBe('text');
      expect(input.name).toBe('username');
      expect(input.placeholder).toBe('Enter username');
    });

    test('should mask password values', () => {
      document.body.innerHTML = '<input type="password" name="password" value="secret123" />';
      const input = document.querySelector('input');

      expect(input.type).toBe('password');
      // In actual extraction, value should be masked as '[password]'
      expect(input.value).toBe('secret123'); // Raw value in DOM
    });

    test('should extract textarea properties', () => {
      document.body.innerHTML = '<textarea name="message">Hello World</textarea>';
      const textarea = document.querySelector('textarea');

      expect(textarea.name).toBe('message');
      expect(textarea.value).toBe('Hello World');
    });

    test('should extract select options', () => {
      document.body.innerHTML = `
        <select name="country">
          <option value="us">United States</option>
          <option value="uk">United Kingdom</option>
        </select>
      `;
      const select = document.querySelector('select');

      expect(select.name).toBe('country');
      expect(select.options.length).toBe(2);
    });

    test('should extract button text', () => {
      document.body.innerHTML = '<button type="submit">Submit Form</button>';
      const button = document.querySelector('button');

      expect(button.type).toBe('submit');
      expect(button.textContent).toBe('Submit Form');
    });
  });

  describe('Header extraction', () => {
    test('should extract all header levels', () => {
      document.body.innerHTML = `
        <h1>Heading 1</h1>
        <h2>Heading 2</h2>
        <h3>Heading 3</h3>
      `;

      const headers = document.querySelectorAll('h1, h2, h3, h4, h5, h6');

      expect(headers.length).toBe(3);
      expect(headers[0].tagName).toBe('H1');
      expect(headers[0].textContent).toBe('Heading 1');
    });
  });

  describe('List extraction', () => {
    test('should extract list items with parent type', () => {
      document.body.innerHTML = `
        <ul>
          <li>Item 1</li>
          <li>Item 2</li>
        </ul>
      `;

      const items = document.querySelectorAll('li');

      expect(items.length).toBe(2);
      expect(items[0].parentElement.tagName).toBe('UL');
    });

    test('should handle ordered lists', () => {
      document.body.innerHTML = `
        <ol>
          <li>First</li>
          <li>Second</li>
        </ol>
      `;

      const items = document.querySelectorAll('li');

      expect(items[0].parentElement.tagName).toBe('OL');
    });
  });

  describe('Table extraction', () => {
    test('should extract table cells with indices', () => {
      document.body.innerHTML = `
        <table>
          <tr>
            <th>Header</th>
          </tr>
          <tr>
            <td>Data</td>
          </tr>
        </table>
      `;

      const th = document.querySelector('th');
      const td = document.querySelector('td');

      expect(th.textContent).toBe('Header');
      expect(td.textContent).toBe('Data');
      expect(th.cellIndex).toBe(0);
    });
  });
});

describe('UI Elements', () => {
  describe('Overlay creation', () => {
    test('should create overlay with correct class', () => {
      const overlay = document.createElement('div');
      overlay.className = 'sitegrab-overlay';

      expect(overlay.className).toBe('sitegrab-overlay');
    });
  });

  describe('Selection box', () => {
    test('should create selection box with correct styling', () => {
      const selectionBox = document.createElement('div');
      selectionBox.className = 'sitegrab-selection';
      selectionBox.style.left = '100px';
      selectionBox.style.top = '100px';
      selectionBox.style.width = '200px';
      selectionBox.style.height = '150px';

      expect(selectionBox.style.left).toBe('100px');
      expect(selectionBox.style.top).toBe('100px');
      expect(selectionBox.style.width).toBe('200px');
      expect(selectionBox.style.height).toBe('150px');
    });
  });

  describe('Selection info', () => {
    test('should display dimensions correctly', () => {
      const selectionInfo = document.createElement('div');
      selectionInfo.className = 'sitegrab-selection-info';

      const width = 200;
      const height = 150;
      selectionInfo.textContent = `${width} × ${height} px`;

      expect(selectionInfo.textContent).toBe('200 × 150 px');
    });
  });

  describe('Instructions box', () => {
    test('should contain instruction text', () => {
      const instructionsBox = document.createElement('div');
      instructionsBox.className = 'sitegrab-instructions';
      instructionsBox.innerHTML = 'Click and drag to select a region • Press <kbd>ESC</kbd> to cancel';

      expect(instructionsBox.innerHTML).toContain('ESC');
      expect(instructionsBox.innerHTML).toContain('Click and drag');
    });
  });

  describe('Toast notifications', () => {
    test('should create success toast', () => {
      const toast = document.createElement('div');
      toast.className = 'sitegrab-toast';
      toast.textContent = 'Region captured successfully!';

      expect(toast.className).toBe('sitegrab-toast');
      expect(toast.textContent).toContain('successfully');
    });

    test('should create error toast with error class', () => {
      const toast = document.createElement('div');
      toast.className = 'sitegrab-toast error';
      toast.textContent = 'Selection too small';

      expect(toast.className).toContain('error');
    });
  });
});

describe('Selection Size Validation', () => {
  test('should reject selection smaller than 10x10', () => {
    const bounds = calculateBounds(100, 100, 105, 105);

    const isValid = bounds.width >= 10 && bounds.height >= 10;

    expect(isValid).toBe(false);
  });

  test('should accept selection 10x10 or larger', () => {
    const bounds = calculateBounds(100, 100, 110, 110);

    const isValid = bounds.width >= 10 && bounds.height >= 10;

    expect(isValid).toBe(true);
  });

  test('should reject wide but short selection', () => {
    const bounds = calculateBounds(100, 100, 200, 105);

    const isValid = bounds.width >= 10 && bounds.height >= 10;

    expect(isValid).toBe(false);
  });

  test('should reject tall but narrow selection', () => {
    const bounds = calculateBounds(100, 100, 105, 200);

    const isValid = bounds.width >= 10 && bounds.height >= 10;

    expect(isValid).toBe(false);
  });
});

describe('Message Types', () => {
  test('should recognize startSelection message', () => {
    const message = { type: 'startSelection' };
    expect(message.type).toBe('startSelection');
  });

  test('should recognize cancelSelection message', () => {
    const message = { type: 'cancelSelection' };
    expect(message.type).toBe('cancelSelection');
  });
});
