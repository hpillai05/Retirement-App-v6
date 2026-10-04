# retirement-app-v4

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

The advisor form can save name, email, and phone to Supabase. Copy `.env.example` to `.env`, set the project URL and anon key, then run `supabase/migrations/20261003000000_create_leads.sql` in the Supabase SQL editor. The client only inserts records; RLS prevents public reads and updates.

This is a demo with fixed calculation assumptions, not current tax guidance. Refreshing clears your answers.

## Validation

Production build passes. Browser checks exercise all four steps, both chart series, keyboard selection, the assumptions disclosure, and responsive overflow.
