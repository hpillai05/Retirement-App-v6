# Meridian planner

A React + Vite demo for Canadian retirement and protection planning.

## Run

```sh
./scripts/dev.sh
```

Open http://localhost:5173. The launcher uses your installed Node.js, or the project-local Node 22 runtime in `.tools` on this Mac.

With Node 22.12+ on PATH, standard commands also work:

```sh
npm ci
npm run dev
npm run build
npm run preview
```

## Structure

- `src/main.jsx`: React entry point and stylesheet imports.
- `assets/meridian-template.jsx`: planner flow, calculations, and chart.
- `assets/base.css`: base layout styles.
- `assets/refinement.css`: visual design, glass controls, and responsive styling.
- `vite.config.js`: Vite configuration with React refresh.

Dependencies are installed and bundled locally. No browser Babel compiler, import maps, remote JavaScript libraries, or downloaded web fonts are needed. Typography uses Apple's San Francisco through `-apple-system` on Apple devices, with system fallbacks elsewhere.

The chart displays both original projection series simultaneously as dotted lines, with balance ticks, an age axis, a retirement marker, and exact values for the selected age. Mouse, touch, arrow keys, Home, and End change the selected age. Radix Icons and Toggle Group are used for the interface.

The Frankfurter API supplies daily currency conversion. Only currency codes are sent; personal inputs stay in session memory. Rates have loading/error/retry handling and do not alter the retirement projection.

This is a demo with fixed calculation assumptions, not current tax guidance. The contact form sends nothing. Refreshing clears your answers.

## Validation

Production build passes. Browser checks exercise all four steps, both chart series, keyboard selection, the assumptions disclosure, and responsive overflow.
