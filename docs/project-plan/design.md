# Design System & Style Guide

> **IMPORTANT:** Do not use arbitrary hex colors. Use ONLY the tokens defined below.
> All text/background pairs must meet WCAG AA contrast (4.5:1 body, 3:1 large text).

## Design System
**Style:** Dark — Dark theme, modern contrast
**Reference:** Inspired by GitHub Dark, Discord, Linear Dark

### Layout & Spacing Tokens
```css
:root {
  --spacing-xs: 4px;
  --spacing-sm: 8px;
  --spacing-md: 16px;
  --spacing-lg: 24px;
  --spacing-xl: 32px;
  --spacing-2xl: 48px;
  --radius-sm: 6px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --radius-full: 9999px;
}
```

### Shadow Tokens
```css
:root {
  --shadow-sm: 0 1px 2px rgba(0,0,0,0.3);
  --shadow-md: 0 4px 12px rgba(0,0,0,0.4);
  --shadow-lg: 0 8px 24px rgba(0,0,0,0.5);
  --shadow-glow: 0 0 16px rgba(var(--primary-rgb), 0.25);
}
```

### Typography Scale
Format: size/line-height weight

| Element | Size | Line Height | Weight |
|---------|------|-------------|--------|
| H1 | 2.25rem | 1.2 | 600 |
| H2 | 1.75rem | 1.25 | 600 |
| H3 | 1.375rem | 1.35 | 500 |
| H4 | 1.125rem | 1.4 | 500 |
| Body | 0.9375rem | 1.6 | 400 |
| Body Small | 0.8125rem | 1.5 | 400 |
| Caption | 0.75rem | 1.5 | 400 |

### Transition Tokens
```css
:root {
  --transition-fast: 150ms ease-out;
  --transition-normal: 200ms ease-out;
  --transition-slow: 300ms ease-out;
}
```

### Design Guidelines
DARK THEME DESIGN PRINCIPLES (GitHub Dark / Discord / Linear style):
- FORCE dark mode: set <html class="dark"> or body bg to dark color
- Background hierarchy: page → surface → elevated (3 levels of dark)
- NEVER use pure black (#000) or pure white (#fff) — too harsh
- Borders: use rgba(255,255,255,0.06-0.1) — barely visible separation
- Buttons: primary uses brand color, secondary uses rgba(255,255,255,0.06-0.1) bg
- Inputs: dark bg, subtle border rgba(255,255,255,0.1), focus glow (not shadow)
- Cards: dark surface bg, NO drop shadow (dark on dark doesn't work), use border
- Use GLOW instead of shadow for emphasis
- Scrollbars: style to match dark theme (webkit-scrollbar)
- Hover states: lighten bg by 5-10%
- Accent colors should be slightly desaturated — neon on dark = eye strain
- Status colors: use lighter variants than light theme (better contrast on dark)
- Images/avatars: add subtle border to prevent blending into dark bg

## Color Palette
**Custom Colors:** #1A0A03, #4A2209, #8B5E3C, #C8892A, #F0D9A8, #D4AF37

Use these as the primary scale. Derive surface/background by lightening, text colors by darkening.
Ensure all text/background pairs meet WCAG AA contrast (4.5:1 minimum).

## Typography
### Font Imports
```css
@import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700&display=swap');
@import url('https://fonts.googleapis.com/css2?family=Fira+Code:wght@300;400;500;600;700&display=swap');
```

### Font Stacks
```css
:root {
  --font-heading: 'Playfair Display', Georgia, 'Times New Roman', serif;
  --font-body: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  --font-mono: 'Fira Code', 'Cascadia Code', 'JetBrains Mono', monospace;
}
```

| Role | Font | Weights |
|------|------|---------|
| Headings | Playfair Display | 400, 500, 600, 700 |
| Body | lato | 400, 500 |
| Monospace | Fira Code | 300, 400, 500, 600, 700 |

## Component Library
**Library:** Tailwind Only

### Installation
```bash
npm install -D tailwindcss @tailwindcss/forms @tailwindcss/typography
```

### Usage & Token Mapping
- Use Tailwind utility classes directly in JSX
- No component library — build all components from scratch
- Map tokens in tailwind.config.js:
  - theme.extend.colors.primary = primary scale object
  - theme.extend.colors.neutral = neutral scale
  - theme.extend.borderRadius = radius tokens
  - theme.extend.boxShadow = shadow tokens
  - theme.extend.fontFamily = font stacks
- Use @apply in CSS for reusable component patterns

## Accessibility Rules
- All text MUST use color pairs from the token system that meet WCAG AA contrast
- Body text on backgrounds: minimum 4.5:1 contrast ratio
- Large text (18px+ bold, 24px+ normal) on backgrounds: minimum 3:1
- Use `on-primary`, `on-secondary`, `on-success`, `on-warning`, `on-error` tokens for text on colored backgrounds
- Never use arbitrary hex colors — always reference a token
- Focus states must be visible: use `focus-ring` token
- Disabled states: use `disabled-bg` + `disabled-text` (reduced contrast is intentional)
