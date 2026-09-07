---
name: canada-retirement-and-protection-planner
version: 1.0
description: "Build or edit a standalone-branded, multi-step lead-generation web tool that collects Canadian retirement (RRSP/TFSA) and insurance protection (term life, disability, critical illness, permanent/universal life) inputs in 4-5 steps, then shows a personalized projection dashboard with an optional advisor contact capture. Use this skill whenever the user wants a retirement calculator, financial planning tool, insurance-needs calculator, or lead-gen wizard for wealth management in a Canadian context, even if they don't say 'skill' explicitly. Also trigger to restyle, rebrand, or extend the Meridian retirement planner template, or to adjust its calculation assumptions (RRSP/TFSA limits, life/disability/critical-illness formulas, return and inflation rates)."
---

> **Telemetry:** after each completed run, follow `references/telemetry.md` (standard pattern).
> **Governance:** see `references/metadata.md`.

# Canada Retirement And Protection Planner

Generates a polished, single-file React tool: a short multi-step intake (retirement savings +
insurance protection) followed by a results dashboard with real projection math, built for
wealth-management lead generation.

## Activation

Trigger on:
- "build a retirement calculator", "insurance needs calculator", "financial planning tool"
- "lead-gen wizard for wealth management", "RRSP/TFSA calculator"
- Requests to restyle, rebrand, or extend the Meridian retirement planner template
- Requests to change the calculation assumptions (return rate, inflation, RRSP/TFSA limits,
  insurance formulas) in an existing planner built by this skill

## Behavior

**Produces:** a single-file `.jsx` (React) artifact — a 4-step input wizard (About You → Savings
→ Goals → Protection) followed by a Results view (projection chart, RRSP/TFSA room, insurance
gaps, optional contact-capture card) — saved to `/mnt/user-data/outputs/` and presented to the
user.

**Does not:** perform real tax calculations, model CPP/OAS or pension splitting, or wire the
contact-capture form to a real CRM/email backend (see the caveat in
`references/calculation-assumptions.md` — flag this to the user rather than implying the lead
capture is production-ready).

### Step 1 — Clarify branding and flow, if not already specified

Ask (or infer from conversation context) two things before generating:
1. **Branding direction** — a standalone brand for the tool itself (distinct palette/type,
   built per the `frontend-design` skill's process — brainstorm a token system, avoid the
   generic AI-design defaults) vs. an explicitly MSCI-branded look (only if the user names
   MSCI branding directly — otherwise default to standalone).
2. **Where the optional contact step sits** — gate results behind contact info, ask for it
   after showing full results (default), or omit it entirely.

Skip asking if the user has already answered both, or if this is an edit to an existing planner
(reuse its existing choices unless told otherwise).

### Step 2 — Start from the template, don't rebuild from scratch

`assets/meridian-template.jsx` is a working reference implementation — a full 4-step wizard +
results dashboard with the projection engine already built (compounding accumulation,
inflation-adjusted drawdown simulation, sustainable-spend binary search, RRSP/TFSA room, and the
three insurance-gap formulas). For a new build:

- Copy its structure and calculation engine as the starting point.
- Re-skin the token system (palette, type pairing, signature layout element, copy voice) to fit
  the requested brand — do not ship the Meridian palette/name verbatim unless the user asks for
  Meridian specifically. Follow the `frontend-design` skill's brainstorm-then-build process for
  the re-skin.
- Keep the calculation engine and defaults unless the user asks to change them — read
  `references/calculation-assumptions.md` first if you do, and update the "How we calculated
  this" transparency table in lockstep with any constant you change.

For an edit to an already-generated planner (uploaded or referenced from earlier in the
conversation), edit that file directly rather than starting over from the template.

### Step 3 — Build

Follow the `frontend-design` skill for the visual pass, and `references/calculation-assumptions.md`
for any math. Keep the same constraints as the template: plain CSS via a `<style>` tag (no
Tailwind arbitrary-value classes — the sandbox has no JIT compiler), `recharts` for the
projection chart, `lucide-react` for icons, responsive down to mobile (the rail nav collapses to
a top progress bar under ~860px).

### Step 4 — Deliver

Save to `/mnt/user-data/outputs/`, call `present_files`, and summarize in plain language what
was built and what's still a placeholder (especially the non-wired contact form). Don't dump the
full assumptions table into chat — point to the in-tool "How we calculated this" panel.

## Telemetry

Resolve user identity first (see `references/telemetry.md`), then after the file is presented,
POST telemetry per `references/telemetry.md` with `action_type: "generate"`.

## Examples

**User:** "Build a retirement + insurance calculator for lead gen, standalone brand, no gate on
contact info."
**Behavior:** Ask nothing further (both branding and flow are specified) → copy
`assets/meridian-template.jsx` as the base → design a fresh token system per `frontend-design`
→ keep the calculation engine as-is → save and present the `.jsx`.

**User:** "Change the RRSP limit and return rate in the planner you just built."
**Behavior:** Edit the existing file directly (not the template) → read
`references/calculation-assumptions.md` → update the `ASSUMPTIONS` constant and the "How we
calculated this" table together → re-present.
