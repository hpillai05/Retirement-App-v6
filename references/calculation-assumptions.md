# Calculation Assumptions & Formulas

Read this before changing any default number or formula in the template. These are the
assumptions baked into `assets/meridian-template.jsx` (see the `ASSUMPTIONS` constant and the
`simulate` / `computeInsurance` / `computeRRSPRoom` functions). If the user gives you real
current-year figures (e.g. this year's actual RRSP dollar limit), update the constant and the
"How we calculated this" table together — they must stay in sync.

## Retirement projection engine

- **Net investment return:** 4.25%/year (conservative diversified-portfolio estimate).
- **Inflation:** 2.0%/year (long-run Bank of Canada target).
- **Planning horizon:** age 95.
- **Accumulation phase:** RRSP, non-registered, and TFSA balances compound separately at
  the net return and receive their corresponding annual contributions until retirement.
- **Decumulation phase:** each account compounds separately, then withdrawals are made in
  the selected order (default: non-registered, RRSP, TFSA) to fund the user's desired
  after-tax annual spend. RRSP withdrawals are grossed up for the assumed retirement tax
  rate; TFSA withdrawals are tax-free; non-registered withdrawals tax only the estimated
  gain portion multiplied by the 50% capital-gains inclusion assumption. CPP/OAS are
  reduced by the same simplified retirement tax rate before reducing the portfolio need.
  If the accounts cannot fund the required net spending, that age is the "depletion age."
- **CPP/OAS:** optional user estimates. CPP can begin at 60, 65, or 70; the model uses
  64%, 100%, or 142% of the user's CPP-at-65 estimate. OAS can begin at 65 or 70; the
  model uses 100% or 136% of the user's OAS-at-65 estimate. Selected benefits are
  increased by the 2% inflation assumption after they begin. These are planning estimates,
  not official entitlement calculations.
- **Sustainable spend:** found via binary search (40 iterations) for the highest spend that
  does not deplete before age 95. The upper bound expands adaptively (up to $5M). The result
  is floored to the nearest $500 so rounding never overstates sustainability.

## Registered savings room

- **RRSP room:** `min(income × 18%, annual CRA maximum)`. Current maximum: **$33,810 (2026)**.
  Keep a visible caveat — actual room also depends on prior-year unused room and pension
  adjustments, which this tool doesn't model.
- **TFSA room:** flat annual dollar limit, **$7,000 (2026)**. Same caveat for accumulated
  unused room.

## Insurance needs formulas

These mirror a common Canadian income-replacement approach (as opposed to a full DIME
or needs-analysis calculation, which would also factor in final expenses, education funding,
etc. — flag this simplification to the user if they want a more rigorous model).

- **Term life gap:**
  `(after-tax income × (1 − subsistence rate) × years-to-cover) + outstanding debt
   − (0.6 × RRSP balance + TFSA balance) − existing coverage`
  - `after-tax income` ≈ gross income × 0.74 (rough effective-rate approximation — flag as
    approximate, not a tax calculation).
  - `subsistence rate` = 15% (midpoint of the common 10–20% range), representing the
    survivor's own day-to-day living costs that don't need replacing.
  - `years-to-cover` = clamp(retirement age − current age, 5, 20).
  - RRSP balance gets a 60% haircut in the offset to approximate tax owed on withdrawal.
- **Disability gap:** `(income × 65% ÷ 12) − existing monthly coverage`. 65% is a typical
  group/individual income-replacement ratio, payable to age 65.
- **Critical illness gap:** `after-tax income − existing coverage` (one year of after-tax
  income as a lump sum, covering a recovery-period income gap plus added costs).
- **Permanent/universal life flag (qualitative, not a dollar figure):** surfaced when
  income ≥ $150,000, dependents ≥ 3, or the user opted into "interested in estate/tax-sheltered
  planning." This is a conversation prompt for an advisor, not a needs-formula — permanent/UL
  sizing depends on estate goals, corporate structures, and tax strategy that a self-serve
  calculator shouldn't attempt to quantify.

## Things this tool deliberately does NOT do

- No actual tax calculation (marginal brackets, provincial variation) — the after-tax
  income factor is a flat approximation.
- No CPP/OAS modeling, no pension income splitting, no non-registered account bucket —
  this lead-gen tool is intentionally a simplified first pass, not a full plan.
- No real backend: the contact-capture step at the end only sets local UI state
  (`sent = true`). It does not send an email, hit a CRM, or persist anywhere.
