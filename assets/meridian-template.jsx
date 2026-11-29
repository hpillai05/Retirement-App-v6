import React, { useState, useMemo, useEffect, useRef, useId } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  PersonIcon as User, BackpackIcon as PiggyBank, TargetIcon as Target,
  LockClosedIcon as ShieldCheck,
  ArrowRightIcon as ArrowRight, ArrowLeftIcon as ArrowLeft, InfoCircledIcon as Info,
  ChevronDownIcon as ChevronDown, ChevronUpIcon as ChevronUp, GlobeIcon as Compass,
  MoonIcon as Moon, SunIcon as Sun, DownloadIcon as Download,
} from "@radix-ui/react-icons";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import ContentStudio from "../src/ContentStudio.jsx";

const PAGE_EASE = [0.22, 1, 0.36, 1];

const pageVariants = {
  enter: (dir) => ({
    opacity: 0,
    x: dir * 40,
    filter: "blur(4px)",
  }),
  center: {
    opacity: 1,
    x: 0,
    filter: "blur(0px)",
    transition: {
      duration: 0.58,
      ease: PAGE_EASE,
    },
  },
  exit: (dir) => ({
    opacity: 0,
    x: dir * -28,
    filter: "blur(3px)",
    transition: {
      duration: 0.34,
      ease: [0.4, 0, 0.2, 1],
    },
  }),
};

const pageVariantsReduced = {
  enter: { opacity: 0 },
  center: { opacity: 1, transition: { duration: 0.01 } },
  exit: { opacity: 0, transition: { duration: 0.01 } },
};

/* ----------------------------------------------------------------------
   ASSUMPTIONS — editable defaults, shown transparently at the end
---------------------------------------------------------------------- */
const ASSUMPTIONS = {
  netReturn: 0.045,
  retirementReturn: 0.045,
  inflation: 0.02,
  lifeExpectancy: 95,
  rrspPct: 0.18,
  rrspMax: 33810, // CRA RRSP dollar limit for 2026
  tfsaAnnual: 7000, // CRA TFSA dollar limit for 2026
  capitalGainsInclusionRate: 0.5,
  defaultRetirementTaxRate: 0.2,
  afterTaxFactor: 0.74,
  subsistenceRate: 0.15,
  disabilityReplacement: 0.65,
};

const publicAsset = (filename) => `${import.meta.env.BASE_URL}assets/${filename}`;

const PORTFOLIO_ETFS = [
  { ticker: "ZSP", name: "BMO S&P 500 Index ETF", provider: "BMO", mer: "0.09% · Return 18.0%", return1y: "18.0%" },
  { ticker: "ZCN", name: "BMO S&P/TSX Capped Composite ETF", provider: "BMO", mer: "0.06% · Return 19.9%", return1y: "19.9%" },
  { ticker: "ZAG", name: "BMO Aggregate Bond Index ETF", provider: "BMO", mer: "0.08% · Return 0.6%", return1y: "0.6%" },
  { ticker: "TEC", name: "TD Global Technology Leaders ETF", provider: "TD", mer: "0.39% · Return 20.3%", return1y: "20.3%" },
  { ticker: "TTP", name: "TD U.S. Equity CAD Hedged ETF", provider: "TD", mer: "0.28% · Return 30.0%", return1y: "30.0%" },
  { ticker: "TDB", name: "TD Canadian Aggregate Bond ETF", provider: "TD", mer: "0.08% · Return -1.3%", return1y: "-1.3%" },
  { ticker: "XIC", name: "iShares Core S&P/TSX Capped Composite ETF", provider: "iShares", mer: "0.06% · Return 19.9%", return1y: "19.9%" },
  { ticker: "XUU", name: "iShares Core S&P U.S. Total Market ETF", provider: "iShares", mer: "0.07% · Return 17.4%", return1y: "17.4%" },
  { ticker: "XBB", name: "iShares Core Canadian Universe Bond ETF", provider: "iShares", mer: "0.10% · Return -1.2%", return1y: "-1.2%" },
];

const fmt0 = (n) =>
  new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: 0,
  }).format(Math.max(0, n || 0));

const fmtCompact = (n) => {
  const v = Math.max(0, n || 0);
  if (v >= 1000000) return `$${(v / 1000000).toFixed(2)}M`;
  if (v >= 1000) return `$${Math.round(v / 1000)}K`;
  return `$${Math.round(v)}`;
};

const excelEscape = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const excelRow = (label, value, style = "") => `<Row><Cell ss:StyleID="label"><Data ss:Type="String">${excelEscape(label)}</Data></Cell><Cell${style ? ` ss:StyleID="${style}"` : ""}><Data ss:Type="String">${excelEscape(value)}</Data></Cell></Row>`;
const excelSheet = (name, rows) => `<Worksheet ss:Name="${excelEscape(name)}"><Table><Column ss:Width="220"/><Column ss:Width="340"/>${rows.join("")}</Table></Worksheet>`;

function downloadExcel(d, results) {
  const { insurance, rrspRoom, sustainableSpend, depletionAge, retirementBalance } = results;
  const retirementStatus = depletionAge === null ? "Surplus — projected to age 95" : `Shortfall — portfolio depleted around age ${depletionAge}`;
  const retirementStyle = depletionAge === null ? "surplus" : "shortfall";
  const about = ["<Row><Cell ss:MergeAcross=\"1\" ss:StyleID=\"title\"><Data ss:Type=\"String\">About you</Data></Cell></Row>", ...[
    ["Age", d.age], ["Retirement age", d.retirementAge], ["Province", d.province], ["Dependents", d.dependents], ["Annual income", fmt0(d.income)], ["Estate planning interest", d.wantsEstatePlanning ? "Yes" : "No"]
  ].map(([label, value]) => excelRow(label, value))];
  const savings = ["<Row><Cell ss:MergeAcross=\"1\" ss:StyleID=\"title\"><Data ss:Type=\"String\">Savings &amp; goals</Data></Cell></Row>", ...[
    ["RRSP balance", fmt0(d.rrspBalance)], ["RRSP annual contribution", fmt0(d.rrspContribution)], ["Non-registered balance", fmt0(d.nonRegisteredBalance)], ["Non-registered annual contribution", fmt0(d.nonRegisteredContribution)], ["Non-registered cost base", fmt0(d.nonRegisteredCostBase)], ["TFSA balance", fmt0(d.tfsaBalance)], ["TFSA annual contribution", fmt0(d.tfsaContribution)], ["Withdrawal priority", d.withdrawalPriority], ["Retirement tax rate", `${d.retirementTaxRate || Math.round(defaultRetirementTaxRate(d.province) * 100)}%`], ["Desired annual spending", fmt0(d.desiredSpending)], ["RRSP room / year", fmt0(rrspRoom)], ["Projected balance at retirement", fmt0(retirementBalance)]
  ].map(([label, value]) => excelRow(label, value))];
  const protection = ["<Row><Cell ss:MergeAcross=\"1\" ss:StyleID=\"title\"><Data ss:Type=\"String\">Protection</Data></Cell></Row>", ...[
    ["Mortgage balance", fmt0(d.mortgageBalance)], ["Other debt", fmt0(d.otherDebt)], ["Existing life coverage", fmt0(d.existingLife)], ["Existing disability coverage / month", fmt0(d.existingDisability)], ["Existing critical illness coverage", fmt0(d.existingCI)], ["Term life shortfall", fmt0(insurance.lifeGap), insurance.lifeGap > 0 ? "shortfall" : "surplus"], ["Disability shortfall / month", fmt0(insurance.disabilityGap), insurance.disabilityGap > 0 ? "shortfall" : "surplus"], ["Critical illness shortfall", fmt0(insurance.ciGap), insurance.ciGap > 0 ? "shortfall" : "surplus"]
  ].map(([label, value, style]) => excelRow(label, value, style))];
  const retirement = ["<Row><Cell ss:MergeAcross=\"1\" ss:StyleID=\"title\"><Data ss:Type=\"String\">Retirement results</Data></Cell></Row>", excelRow("Plan status", retirementStatus, retirementStyle), excelRow("Sustainable annual spending", fmt0(sustainableSpend), "surplus"), excelRow("Projected balance at retirement", fmt0(retirementBalance)), excelRow("Ending balance at age 95", fmt0(results.chartData.at(-1)?.desired || 0), retirementStyle)];
  const methodology = ["<Row><Cell ss:MergeAcross=\"1\" ss:StyleID=\"title\"><Data ss:Type=\"String\">Calculation methodology</Data></Cell></Row>", ...[
    ["Net investment return", "4.25% per year"], ["Inflation", "2.0% per year"], ["Planning horizon", "Age 95"], ["RRSP room", `18% of income, capped at ${fmt0(ASSUMPTIONS.rrspMax)} (2026)`], ["TFSA room", `${fmt0(ASSUMPTIONS.tfsaAnnual)} per year (2026)`], ["Projection", "Balances grow before retirement, then fund inflation-adjusted spending through age 95."], ["Protection calculations", "Life need uses income replacement and debt, net of liquid assets and existing coverage; disability uses 65% of income; critical illness uses one year of after-tax income."]
  ].map(([label, value]) => excelRow(label, value))];
  const xml = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="title"><Font ss:Bold="1" ss:Size="14"/></Style><Style ss:ID="label"><Font ss:Bold="1"/></Style><Style ss:ID="shortfall"><Interior ss:Color="#F8D7DA" ss:Pattern="Solid"/><Font ss:Color="#8A1C25"/></Style><Style ss:ID="surplus"><Interior ss:Color="#DDF3E4" ss:Pattern="Solid"/><Font ss:Color="#176B3A"/></Style></Styles>${excelSheet("Planner export", [...about, ...savings, ...protection, ...retirement])}${excelSheet("Methodology", methodology)}</Workbook>`;
  const blob = new Blob([xml], { type: "application/vnd.ms-excel" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `retirement-protection-plan-${new Date().toISOString().slice(0, 10)}.xls`;
  link.click();
  URL.revokeObjectURL(url);
}

/* ----------------------------------------------------------------------
   CALCULATION ENGINE
---------------------------------------------------------------------- */
function annualPublicBenefits(age, benefits = {}) {
  if (!benefits.include) return 0;
  const cppStart = Number(benefits.cppStartAge) || 65;
  const oasStart = Number(benefits.oasStartAge) || 65;
  const cppAt65 = Math.max(0, Number(benefits.cppMonthlyAt65) || 0);
  const oasAt65 = Math.max(0, Number(benefits.oasMonthlyAt65) || 0);
  const cppFactor = cppStart < 65 ? 0.64 : cppStart > 65 ? 1.42 : 1;
  const oasFactor = oasStart > 65 ? 1.36 : 1;
  const cpp = age >= cppStart ? cppAt65 * cppFactor * 12 : 0;
  const oas = age >= oasStart ? oasAt65 * oasFactor * 12 : 0;
  return (cpp + oas) * Math.pow(1 + ASSUMPTIONS.inflation, Math.max(0, age - 65));
}

const RETIREMENT_TAX_RATES = {
  AB: 0.23, BC: 0.22, MB: 0.23, NB: 0.24, NL: 0.24,
  NS: 0.24, ON: 0.20, PE: 0.24, QC: 0.23, SK: 0.22,
};

function defaultRetirementTaxRate(province) {
  return RETIREMENT_TAX_RATES[province] || ASSUMPTIONS.defaultRetirementTaxRate;
}

const WITHDRAWAL_ORDERS = {
  taxAware: ["nonRegistered", "rrsp", "tfsa"],
  tfsaFirst: ["tfsa", "nonRegistered", "rrsp"],
  rrspFirst: ["rrsp", "nonRegistered", "tfsa"],
};

function simulate({ age, retirementAge, balance, contribution, accounts, contributions, annualSpend, benefits, retirementTaxRate, nonRegisteredCostBase, withdrawalPriority, netReturn = ASSUMPTIONS.netReturn, accumulationReturn = netReturn, retirementReturn = ASSUMPTIONS.retirementReturn }) {
  const { inflation, lifeExpectancy } = ASSUMPTIONS;
  const startAge = Math.min(lifeExpectancy - 1, Math.max(18, Math.floor(Number(age) || 18)));
  let retireAge = Math.min(lifeExpectancy, Math.max(startAge + 1, Math.floor(Number(retirementAge) || startAge + 1)));
  const series = [];
  const accountBalances = {
    rrsp: Math.max(0, Number(accounts?.rrsp ?? balance) || 0),
    nonRegistered: Math.max(0, Number(accounts?.nonRegistered) || 0),
    tfsa: Math.max(0, Number(accounts?.tfsa) || 0),
  };
  const annualContributions = {
    rrsp: Math.max(0, Number(contributions?.rrsp ?? contribution) || 0),
    nonRegistered: Math.max(0, Number(contributions?.nonRegistered) || 0),
    tfsa: Math.max(0, Number(contributions?.tfsa) || 0),
  };
  let nonRegisteredBasis = Math.min(accountBalances.nonRegistered, Math.max(0, Number(nonRegisteredCostBase) || 0));
  const taxRate = Math.max(0, Math.min(0.6, Number(retirementTaxRate) || ASSUMPTIONS.defaultRetirementTaxRate));
  const inclusionRate = ASSUMPTIONS.capitalGainsInclusionRate;
  const order = WITHDRAWAL_ORDERS[withdrawalPriority] || WITHDRAWAL_ORDERS.taxAware;
  const totalBalance = () => Object.values(accountBalances).reduce((sum, value) => sum + Math.max(0, value), 0);
  const snapshot = (extra = {}) => ({
    accounts: { ...accountBalances },
    ...extra,
  });
  let spend = Math.max(0, Number(annualSpend) || 0);
  let a = startAge;

  series.push({ age: a, balance: Math.round(totalBalance()), ...snapshot({ withdrawals: { rrsp: 0, nonRegistered: 0, tfsa: 0 }, withdrawalTax: 0, taxBreakdown: { rrsp: 0, nonRegistered: 0, publicBenefits: 0 } }) });

  while (a < retireAge) {
    accountBalances.rrsp = accountBalances.rrsp * (1 + accumulationReturn) + annualContributions.rrsp;
    accountBalances.nonRegistered = accountBalances.nonRegistered * (1 + accumulationReturn) + annualContributions.nonRegistered;
    accountBalances.tfsa = accountBalances.tfsa * (1 + accumulationReturn) + annualContributions.tfsa;
    nonRegisteredBasis += annualContributions.nonRegistered;
    a += 1;
    series.push({ age: a, balance: Math.round(totalBalance()), ...snapshot({ withdrawals: { rrsp: 0, nonRegistered: 0, tfsa: 0 }, withdrawalTax: 0, taxBreakdown: { rrsp: 0, nonRegistered: 0, publicBenefits: 0 } }) });
  }

  let depletionAge = null;
  while (a < lifeExpectancy) {
    accountBalances.rrsp *= 1 + retirementReturn;
    accountBalances.nonRegistered *= 1 + retirementReturn;
    accountBalances.tfsa *= 1 + retirementReturn;
    const publicBenefits = annualPublicBenefits(a + 1, benefits);
    const netPublicBenefits = publicBenefits * (1 - taxRate);
    let remaining = Math.max(0, spend - netPublicBenefits);
    const withdrawals = { rrsp: 0, nonRegistered: 0, tfsa: 0 };
    const taxBreakdown = { rrsp: 0, nonRegistered: 0, publicBenefits: publicBenefits - netPublicBenefits };

    for (const account of order) {
      if (remaining <= 0) break;
      const available = Math.max(0, accountBalances[account]);
      if (!available) continue;
      if (account === "rrsp") {
        const grossNeeded = remaining / Math.max(0.01, 1 - taxRate);
        const gross = Math.min(available, grossNeeded);
        withdrawals.rrsp = gross;
        taxBreakdown.rrsp += gross * taxRate;
        remaining -= gross * (1 - taxRate);
        accountBalances.rrsp -= gross;
      } else if (account === "nonRegistered") {
        const gainRatio = available > 0 ? Math.max(0, Math.min(1, (available - nonRegisteredBasis) / available)) : 0;
        const effectiveTaxDrag = gainRatio * inclusionRate * taxRate;
        const grossNeeded = remaining / Math.max(0.01, 1 - effectiveTaxDrag);
        const gross = Math.min(available, grossNeeded);
        const taxableGain = gross * gainRatio;
        const tax = taxableGain * inclusionRate * taxRate;
        withdrawals.nonRegistered = gross;
        taxBreakdown.nonRegistered += tax;
        remaining -= gross - tax;
        nonRegisteredBasis = Math.max(0, nonRegisteredBasis * (1 - gross / available));
        accountBalances.nonRegistered -= gross;
      } else {
        const gross = Math.min(available, remaining);
        withdrawals.tfsa = gross;
        remaining -= gross;
        accountBalances.tfsa -= gross;
      }
    }

    spend = spend * (1 + inflation);
    a += 1;
    if (remaining > 0 && totalBalance() <= 0 && depletionAge === null) {
      depletionAge = a;
    }
    const withdrawalTax = Object.values(taxBreakdown).reduce((sum, value) => sum + value, 0);
    series.push({ age: a, balance: Math.round(totalBalance()), ...snapshot({ withdrawals, withdrawalTax: Math.max(0, withdrawalTax), taxBreakdown, publicBenefits, netPublicBenefits, shortfall: Math.max(0, remaining) }) });
  }

  return { series, depletionAge, endingBalance: Math.round(totalBalance()) };
}

function findSustainableSpend(params) {
  let lo = 0;
  let hi = 25000;
  // Expand the upper bound until the spend is unsustainable (or a hard cap).
  while (hi < 5_000_000 && simulate({ ...params, annualSpend: hi }).depletionAge === null) {
    hi *= 2;
  }
  if (simulate({ ...params, annualSpend: hi }).depletionAge === null) {
    return Math.floor(hi / 500) * 500;
  }
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const { depletionAge } = simulate({ ...params, annualSpend: mid });
    if (depletionAge === null) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  // Floor so rounding never pushes the estimate into depletion.
  return Math.floor(lo / 500) * 500;
}

function computeRRSPRoom(income) {
  const earned = Math.max(0, Number(income) || 0);
  return Math.min(earned * ASSUMPTIONS.rrspPct, ASSUMPTIONS.rrspMax);
}

function computeInsurance(inputs) {
  const income = Math.max(0, Number(inputs.income) || 0);
  const dependents = Math.max(0, Number(inputs.dependents) || 0);
  const age = Math.min(94, Math.max(18, Math.floor(Number(inputs.age) || 18)));
  const retirementAge = Math.min(
    95,
    Math.max(age + 1, Math.floor(Number(inputs.retirementAge) || age + 1))
  );
  const mortgageBalance = Math.max(0, Number(inputs.mortgageBalance) || 0);
  const otherDebt = Math.max(0, Number(inputs.otherDebt) || 0);
  const existingLife = Math.max(0, Number(inputs.existingLife) || 0);
  const existingDisability = Math.max(0, Number(inputs.existingDisability) || 0);
  const existingCI = Math.max(0, Number(inputs.existingCI) || 0);
  const rrspBalance = Math.max(0, Number(inputs.rrspBalance) || 0);
  const tfsaBalance = Math.max(0, Number(inputs.tfsaBalance) || 0);

  const afterTax = income * ASSUMPTIONS.afterTaxFactor;
  const yearsToCover = Math.max(5, Math.min(20, retirementAge - age));
  const replaceableIncome = afterTax * (1 - ASSUMPTIONS.subsistenceRate);
  const incomeReplacementNeed = replaceableIncome * yearsToCover;
  const debtLoad = mortgageBalance + otherDebt;
  const liquidAssets = rrspBalance * 0.6 + tfsaBalance; // RRSP haircut for tax on withdrawal
  const lifeGap = Math.max(
    0,
    incomeReplacementNeed + debtLoad - liquidAssets - existingLife
  );

  const disabilityMonthly = (income * ASSUMPTIONS.disabilityReplacement) / 12;
  const disabilityGap = Math.max(0, disabilityMonthly - existingDisability);

  const ciNeed = afterTax;
  const ciGap = Math.max(0, ciNeed - existingCI);

  const suggestPermanent =
    income >= 150000 || dependents >= 3 || Boolean(inputs.wantsEstatePlanning);

  return {
    lifeGap: Math.round(lifeGap),
    disabilityGap: Math.round(disabilityGap),
    disabilityMonthly: Math.round(disabilityMonthly),
    ciGap: Math.round(ciGap),
    ciNeed: Math.round(ciNeed),
    suggestPermanent,
    yearsToCover,
  };
}

/* ----------------------------------------------------------------------
   STYLES
---------------------------------------------------------------------- */
/* ----------------------------------------------------------------------
   SMALL COMPONENTS
---------------------------------------------------------------------- */
const PROVINCES = [
  { value: "ON", label: "Ontario" },
  { value: "BC", label: "British Columbia" },
  { value: "AB", label: "Alberta" },
  { value: "QC", label: "Quebec" },
  { value: "MB", label: "Manitoba" },
  { value: "SK", label: "Saskatchewan" },
  { value: "NS", label: "Nova Scotia" },
  { value: "NB", label: "New Brunswick" },
  { value: "NL", label: "Newfoundland and Labrador" },
  { value: "PE", label: "Prince Edward Island" },
];

function NumField({ label, hint, value, onChange, prefix, suffix, placeholder }) {
  const id = useId();
  return (
    <div className="mp-field">
      <label className="mp-label" htmlFor={id}>{label}</label>
      <input
        id={id}
        aria-label={label}
        className="mp-input"
        type="text"
        inputMode="numeric"
        value={value}
        placeholder={placeholder || "0"}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^0-9]/g, "").slice(0, 9);
          onChange(raw === "" ? "" : Number(raw));
        }}
      />
      {hint && <span className="mp-hint">{hint}</span>}
    </div>
  );
}

function PillField({ label, hint, options, value, onChange }) {
  return <div className="mp-field">
    <span className="mp-label">{label}</span>
    <ToggleGroup.Root type="single" className="mp-pill-group" aria-label={label} value={String(value)} onValueChange={next => { if (next) onChange(options.find(o => String(o.value) === next).value); }}>
      {options.map(opt => <ToggleGroup.Item key={String(opt.value)} value={String(opt.value)} className="mp-pill">{opt.label}</ToggleGroup.Item>)}
    </ToggleGroup.Root>
    {hint && <span className="mp-hint">{hint}</span>}
  </div>;
}

function SelectField({ label, hint, value, onChange, options }) {
  const id = useId();
  const listId = `${id}-list`;
  const wrapRef = useRef(null);
  const listRef = useRef(null);
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value) || options[0];
  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const [activeIndex, setActiveIndex] = useState(selectedIndex);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(selectedIndex);
    const onPointer = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        wrapRef.current?.querySelector(".mp-select")?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    requestAnimationFrame(() => listRef.current?.focus());
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, selectedIndex]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  const choose = (opt) => {
    onChange(opt.value);
    setOpen(false);
    requestAnimationFrame(() => wrapRef.current?.querySelector(".mp-select")?.focus());
  };

  const onTriggerKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setOpen(true);
    }
  };

  const onListKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(options[activeIndex]);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div className={`mp-field mp-select-field${open ? " is-open" : ""}`} ref={wrapRef}>
      <span className="mp-label" id={id}>{label}</span>
      <div className="mp-select-wrap">
        <button
          type="button"
          className="mp-select"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          aria-labelledby={id}
          onClick={() => setOpen((v) => !v)}
          onKeyDown={onTriggerKeyDown}
        >
          <span className="mp-select-value">{selected?.label}</span>
          <ChevronDown className="mp-select-chevron" width={16} height={16} aria-hidden="true" />
        </button>
        {open && (
          <ul
            ref={listRef}
            id={listId}
            className="mp-select-menu"
            role="listbox"
            aria-labelledby={id}
            tabIndex={-1}
            onKeyDown={onListKeyDown}
          >
            {options.map((opt, i) => {
              const isSelected = opt.value === value;
              const isActive = i === activeIndex;
              return (
                <li
                  key={opt.value}
                  role="option"
                  data-index={i}
                  aria-selected={isSelected}
                  className={`mp-select-option${isSelected ? " is-selected" : ""}${isActive ? " is-active" : ""}`}
                  onMouseEnter={() => setActiveIndex(i)}
                  onClick={() => choose(opt)}
                >
                  {opt.label}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {hint && <span className="mp-hint">{hint}</span>}
    </div>
  );
}

function DottedProjection({ data, retirementAge, spending, sustainableSpend, sustainableDepletionAge, depletionAge, retirementTaxRate, hasSustainablePlan }) {
  const retirementIdx = Math.max(0, data.findIndex((p) => p.age === retirementAge));
  const [index, setIndex] = useState(retirementIdx);
  useEffect(() => {
    setIndex(retirementIdx);
  }, [retirementIdx, data]);
  const selected = data[Math.min(Math.max(0, index), Math.max(0, data.length - 1))] || {
    age: retirementAge,
    desired: 0,
    sustainable: 0,
    withdrawals: { rrsp: 0, nonRegistered: 0, tfsa: 0 },
    withdrawalTax: 0,
    taxBreakdown: { rrsp: 0, nonRegistered: 0, publicBenefits: 0 },
  };
  const selectedWithdrawals = selected.withdrawals || { rrsp: 0, nonRegistered: 0, tfsa: 0 };
  const selectedTax = selected.taxBreakdown || { rrsp: 0, nonRegistered: 0, publicBenefits: 0 };
  const max = Math.max(1, ...data.flatMap(p => [p.desired || 0, hasSustainablePlan ? (p.sustainable || 0) : 0]));
  const x = i => 72 + i / Math.max(1, data.length - 1) * 856;
  const y = value => 418 - Math.max(0, value || 0) / max * 330;
  const retirementIndex = data.findIndex(p => p.age === retirementAge);
  const accumulationPoints = data.slice(0, retirementIndex >= 0 ? retirementIndex + 1 : data.length).map((p, i) => `${x(i)},${y(p.desired)}`).join(' ');
  const desiredRetirementPoints = data.slice(Math.max(0, retirementIndex)).map((p, i) => `${x(i + Math.max(0, retirementIndex))},${y(p.desired)}`).join(' ');
  const pointer = e => {
    const rect = e.currentTarget.getBoundingClientRect();
    const position = (e.clientX - rect.left) / rect.width * 960;
    setIndex(Math.max(0, Math.min(data.length-1, Math.round((position-72)/856*(data.length-1)))));
  };
  return <section className="mp-dot-chart" aria-label="Portfolio projection">
    <div className="mp-projection-readout" aria-live="polite">
      <span className="mp-age-badge">Age<br />{selected.age}</span>
      <span><i className="mp-key desired"/>Portfolio Value <strong>{fmt0(selected.desired)}</strong></span>
      {hasSustainablePlan && <span><i className="mp-key sustainable"/>Optimal Portfolio Value <strong>{fmt0(selected.sustainable)}</strong></span>}
    </div>
    {false && <div className="mp-projection-withdrawal-detail" aria-live="polite">
      <strong>Age {selected.age} withdrawal mix</strong>
      <span>Applied tax rate {Math.round((retirementTaxRate || 0) * 100)}%</span>
      <span>RRSP {fmt0(selectedWithdrawals.rrsp)} · Non-registered {fmt0(selectedWithdrawals.nonRegistered)} · TFSA {fmt0(selectedWithdrawals.tfsa)}</span>
      <span>RRSP tax {fmt0(selectedTax.rrsp)} · Total estimated tax {fmt0(selected.withdrawalTax || 0)}</span>
    </div>}
    <div className="mp-outlook-status" aria-label="Retirement outcome">
      <span className="mp-outlook-badge risk">{depletionAge === null ? `Age 95 · Sustainable at ${fmt0(spending)}/yr` : `Age ${depletionAge} · Money runs out at ${fmt0(spending)}/yr`}</span>
      {hasSustainablePlan && <span className="mp-outlook-badge good">{sustainableDepletionAge === null ? "Age 95 · Sustainable" : "Age 85 · Funded"} at {fmt0(sustainableSpend)}/yr</span>}
    </div>
    <div className="mp-line-canvas" role="slider" tabIndex={0} aria-label="Explore both projected balances by age" aria-valuemin={data[0].age} aria-valuemax={data[data.length-1].age} aria-valuenow={selected.age} aria-valuetext={`Age ${selected.age}: your target ${fmt0(selected.desired)}, to age 95 ${fmt0(selected.sustainable)}`} onPointerMove={pointer} onPointerDown={pointer} onKeyDown={e => {
      const moves = {ArrowLeft:-1, ArrowDown:-1, ArrowRight:1, ArrowUp:1};
      if (e.key in moves) { e.preventDefault(); setIndex(i => Math.max(0, Math.min(data.length-1, i + moves[e.key]))); }
      if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); setIndex(e.key === 'Home' ? 0 : data.length-1); }
    }}>
      <svg viewBox="0 40 960 430" aria-hidden="true">
        {[0, .5, 1].map(f => <g key={f}><line x1="72" x2="928" y1={y(max*f)} y2={y(max*f)} stroke="#183329" opacity=".22"/><text x="58" y={y(max*f)+4} textAnchor="end" fill="#183329">{fmtCompact(max*f)}</text></g>)}
        {retirementIndex > 0 && <text className="mp-phase-label" x={x(Math.max(0, Math.floor(retirementIndex / 2)))} y="58" textAnchor="middle" fill="#183329">Pre-retirement</text>}
        {retirementIndex >= 0 && <g><line x1={x(retirementIndex)} x2={x(retirementIndex)} y1="72" y2="418" stroke="#c7cbc5" strokeDasharray="4 5"/><text className="mp-phase-label" x={Math.min(880,x(retirementIndex)+8)} y="58">Retirement</text></g>}
        <line x1="72" x2="928" y1="418" y2="418" stroke="#183329" strokeWidth="1.5"/>
        <line x1="72" x2="72" y1="72" y2="418" stroke="#183329" strokeWidth="1.5"/>
        {hasSustainablePlan && <polyline className="mp-projection-line sustainable" points={data.map((p,i)=>`${x(i)},${y(p.sustainable)}`).join(' ')} fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 8"/>}
        <polyline className="mp-projection-line accumulation" points={accumulationPoints} fill="none" stroke="#183329" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
        <polyline className="mp-projection-line desired" points={desiredRetirementPoints} fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 8"/>
        <line x1={x(index)} x2={x(index)} y1="84" y2="418" stroke="#adb6be" strokeWidth="1" opacity=".5"/>
        {(hasSustainablePlan ? ['sustainable','desired'] : ['desired']).map(key => <circle key={key} className={`mp-projection-marker ${key}`} cx={x(index)} cy={y(selected[key])} r={5} fill="white" strokeWidth="2.5"/>)}
        {[0, Math.round((data.length-1)/4), Math.round((data.length-1)/2), Math.round((data.length-1)*3/4), data.length-1].filter((n,i,a)=>a.indexOf(n)===i).map(i => <text key={i} x={x(i)} y="452" textAnchor="middle" fill="#183329">{data[i].age}</text>)}
      </svg>
    </div>
    <div className="mp-chart-legend"><span><i className="mp-key desired"/>Your Current Spending Target · {fmt0(spending)}/year</span>{hasSustainablePlan && <span><i className="mp-key sustainable"/>Your Optimal Spending Target · {fmt0(sustainableSpend)}/year</span>}</div>
    <div className="mp-projection-withdrawal-detail" aria-live="polite">
      <strong>Age {selected.age} withdrawal mix</strong>
      <span>Applied tax rate {Math.round((retirementTaxRate || 0) * 100)}%</span>
      <span>RRSP {fmt0(selectedWithdrawals.rrsp)} · Non-registered {fmt0(selectedWithdrawals.nonRegistered)} · TFSA {fmt0(selectedWithdrawals.tfsa)}</span>
      <span>RRSP tax {fmt0(selectedTax.rrsp)} · Total estimated tax {fmt0(selected.withdrawalTax || 0)}</span>
    </div>
  </section>;
}

const STEP_META = [
  { key: 1, label: "You", icon: User },
  { key: 2, label: "Your Finances", icon: PiggyBank },
  { key: 3, label: "Your Goals", icon: Target },
  { key: 4, label: "Your Coverage", icon: ShieldCheck },
  { key: 5, label: "Your Portfolios", icon: Compass },
  { key: 6, label: "Results for you", icon: Compass },
];

function Rail({ step, onNavigate }) {
  return <aside className="mp-rail">
    <a className="mp-brand" href="./"><span className="mp-brand-symbol"><Compass width={23} height={23} /></span>meridian<span className="mp-brand-period">.</span></a>
    <nav aria-label="Planning steps">{STEP_META.map((s) => {
      const Icon = s.icon;
      return <button key={s.key} className={`mp-step ${s.key === step ? 'active' : ''} ${s.key < step ? 'done' : ''}`} aria-current={s.key === step ? 'step' : undefined} onClick={() => onNavigate(s.key)}>
        <span className="mp-step-icon"><Icon width={18} height={18}/></span><span>{s.label === 'You' ? 'About you' : s.label}</span><span className="mp-step-number">{s.key < step ? '✓' : `0${s.key}`}</span>
      </button>;
    })}</nav>
  </aside>;
}

function TopBar({ step }) {
  return (
    <div className="mp-topbar">
      {STEP_META.map((s) => (
        <div
          key={s.key}
          className={`mp-topbar-dot ${
            s.key < step ? "done" : s.key === step ? "active" : ""
          }`}
        />
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------------
   MAIN APP
---------------------------------------------------------------------- */
function RetirementApp() {
  const [step, setStep] = useState(1);
  const [direction, setDirection] = useState(1);
  const [showAssumptions, setShowAssumptions] = useState(false);
  const reduceMotion = useReducedMotion();
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem("mp-theme");
      if (saved === "dark" || saved === "light") return saved;
    } catch {}
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  const [d, setD] = useState({
    age: 45,
    retirementAge: 60,
    province: "ON",
    dependents: 0,
    income: 120000,
    rrspBalance: 150000,
    rrspContribution: 12000,
    nonRegisteredBalance: 0,
    nonRegisteredContribution: 0,
    nonRegisteredCostBase: 0,
    tfsaBalance: 60000,
    tfsaContribution: 7000,
    withdrawalPriority: "taxAware",
    retirementTaxRate: "",
    desiredSpending: 80000,
    includePublicBenefits: false,
    cppStartAge: 65,
    cppMonthlyAt65: 858,
    oasStartAge: 65,
    oasMonthlyAt65: 728,
    mortgageBalance: 250000,
    otherDebt: 0,
    existingLife: 250000,
    existingDisability: 0,
    existingCI: 0,
    wantsEstatePlanning: false,
    name: "",
    email: "",
    phone: "",
    portfolioHoldings: [],
  });

  const set = (key) => (val) => setD((prev) => ({ ...prev, [key]: val }));

  const results = useMemo(() => {
    const age = Math.min(94, Math.max(18, Math.floor(Number(d.age) || 18)));
    const retirementAge = Math.min(95, Math.max(age + 1, Math.floor(Number(d.retirementAge) || age + 1)));
    // The input is expressed as a whole percentage (e.g. 20), while the
    // simulation expects a fraction (e.g. 0.20). Keep the default rate in
    // fraction form instead of dividing it by 100 a second time.
    const taxRate = d.retirementTaxRate === "" || d.retirementTaxRate == null
      ? defaultRetirementTaxRate(d.province)
      : Math.max(0, Math.min(60, Number(d.retirementTaxRate) || 0)) / 100;
    const benefits = {
      include: Boolean(d.includePublicBenefits),
      cppStartAge: d.cppStartAge,
      cppMonthlyAt65: d.cppMonthlyAt65,
      oasStartAge: d.oasStartAge,
      oasMonthlyAt65: d.oasMonthlyAt65,
    };
    const params = {
      age,
      retirementAge,
      accounts: { rrsp: d.rrspBalance, nonRegistered: d.nonRegisteredBalance, tfsa: d.tfsaBalance },
      contributions: { rrsp: d.rrspContribution, nonRegistered: d.nonRegisteredContribution, tfsa: d.tfsaContribution },
      nonRegisteredCostBase: d.nonRegisteredCostBase,
      withdrawalPriority: d.withdrawalPriority,
      retirementTaxRate: taxRate,
      accumulationReturn: d.accumulationReturn == null ? ASSUMPTIONS.netReturn : Number(d.accumulationReturn),
      retirementReturn: ASSUMPTIONS.retirementReturn,
      benefits,
    };
    const desiredSpend = Math.max(0, Number(d.desiredSpending) || 0);
    const desired = simulate({ ...params, annualSpend: desiredSpend });
    const depletionAge = desired.depletionAge;
    const sustainableSpend = findSustainableSpend(params);
    const sustainable = simulate({ ...params, annualSpend: sustainableSpend });

    const chartData = desired.series.map((pt, i) => ({
      age: pt.age,
      desired: desired.depletionAge !== null && pt.age >= desired.depletionAge ? 0 : pt.balance,
      sustainable: sustainable.depletionAge !== null && pt.age >= sustainable.depletionAge ? 0 : (sustainable.series[i] ? sustainable.series[i].balance : 0),
      withdrawals: pt.withdrawals,
      withdrawalTax: pt.withdrawalTax,
      taxBreakdown: pt.taxBreakdown,
      publicBenefits: pt.publicBenefits,
      netPublicBenefits: pt.netPublicBenefits,
      sustainableWithdrawals: sustainable.series[i]?.withdrawals,
      sustainableWithdrawalTax: sustainable.series[i]?.withdrawalTax,
      sustainablePublicBenefits: sustainable.series[i]?.publicBenefits,
      sustainableNetPublicBenefits: sustainable.series[i]?.netPublicBenefits,
    }));

    const rrspRoom = computeRRSPRoom(d.income);
    const insurance = computeInsurance(d);

    return {
      chartData,
      depletionAge,
      sustainableSpend,
      // The optimal comparison is useful only when the requested plan itself
      // remains funded; otherwise the alternative line adds noise to the
      // shortfall view (especially when CPP/OAS produces a small fallback).
      hasSustainablePlan: (depletionAge === null || depletionAge >= 85) &&
        (sustainable.depletionAge === null || sustainable.depletionAge >= 85) &&
        sustainableSpend > 0,
      sustainableDepletionAge: sustainable.depletionAge,
      rrspRoom,
      insurance,
      retirementBalance: desired.series.find((p) => p.age === retirementAge)?.balance ?? 0,
      benefits,
      retirementTaxRate: taxRate,
      withdrawalPriority: d.withdrawalPriority,
    };
  }, [d]);

  useEffect(() => {
    const retirementAge = Number(d.retirementAge) || 65;
    const rows = results.chartData
      .filter(row => row.age >= retirementAge && row.age <= 85)
      .map(row => ({
        age: row.age,
        currentIncome: Math.round(row.netPublicBenefits || 0),
        currentExpense: Math.round((Number(d.desiredSpending) || 0) * Math.pow(1.02, Math.max(0, row.age - retirementAge))),
        currentWithdrawal: Math.round(Object.values(row.withdrawals || {}).reduce((sum, value) => sum + (Number(value) || 0), 0)),
        currentPortfolio: row.desired,
        sustainableIncome: Math.round(row.sustainableNetPublicBenefits || 0),
        sustainableExpense: Math.round(results.sustainableSpend * Math.pow(1.02, Math.max(0, row.age - retirementAge))),
        sustainableWithdrawal: Math.round(Object.values(row.sustainableWithdrawals || {}).reduce((sum, value) => sum + (Number(value) || 0), 0)),
        sustainablePortfolio: row.sustainable,
      }));
    if (rows.length) console.table(rows);
  }, [results, d.desiredSpending, d.retirementAge]);

  const [validation, setValidation] = useState('');
  const panelRef = useRef(null);
  const initialStep = useRef(true);
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try { localStorage.setItem("mp-theme", theme); } catch {}
  }, [theme]);
  useEffect(() => {
    if (initialStep.current) { initialStep.current = false; return; }
    window.scrollTo({top: 0, behavior: reduceMotion ? 'instant' : 'smooth'});
  }, [step, reduceMotion]);

  const goTo = (next) => {
    const target = Math.min(6, Math.max(1, next));
    if (target === step) return;
    setDirection(target > step ? 1 : -1);
    setStep(target);
  };
  const goNext = () => {
    if (step === 1 && (!Number.isInteger(d.age) || d.age < 18 || d.age >= 95 || !Number.isInteger(d.retirementAge) || d.retirementAge <= d.age || d.retirementAge > 95)) {
      setValidation('Enter an age from 18 to 94 and a retirement age after your current age, up to 95.');
      return;
    }
    setValidation('');
    goTo(step + 1);
  };
  const goBack = () => goTo(step - 1);
  const toggleTheme = () => setTheme((t) => (t === "dark" ? "light" : "dark"));
  const variants = reduceMotion ? pageVariantsReduced : pageVariants;

  return (
    <div className="mp-root" data-theme={theme}>
      <Rail step={step} onNavigate={goTo} />
      <div className="mp-content">
        <header className="mp-header">
          <button
            type="button"
            className="mp-theme-toggle"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
          >
            {theme === "dark" ? <Sun width={16} height={16} /> : <Moon width={16} height={16} />}
          </button>
        </header>
        <TopBar step={step} />
        <main className="mp-main">
          <AnimatePresence mode="wait" custom={direction} initial={false}>
            <motion.div
              key={step}
              className="mp-step-panel"
              ref={panelRef}
              tabIndex={-1}
              custom={direction}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              onAnimationComplete={(def) => {
                if (def === "center") panelRef.current?.focus({ preventScroll: true });
              }}
            >
              {validation && <p className="mp-validation" role="alert">{validation}</p>}
              {step === 1 && (
                <StepAbout d={d} set={set} onNext={goNext} />
              )}
              {step === 2 && (
                <StepSavings d={d} set={set} onNext={goNext} onBack={goBack} />
              )}
              {step === 3 && (
                <StepGoals d={d} set={set} onNext={goNext} onBack={goBack} />
              )}
              {step === 4 && (
                <StepProtection d={d} set={set} onNext={goNext} onBack={goBack} />
              )}
              {step === 5 && (
                <PortfolioStep d={d} set={set} onNext={goNext} onBack={goBack} />
              )}
              {step === 6 && (
                <Results
                  d={d}
                  set={set}
                  results={results}
                  onBack={goBack}
                  onSavings={() => goTo(2)}
                  showAssumptions={showAssumptions}
                  setShowAssumptions={setShowAssumptions}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

const MARKET_DATA = [
  { name: "DJIA", symbol: "^DJI", closeFallback: "46,458.95", value: "—", change: "—", tone: "flat", spark: "M2 30 C18 28 22 24 36 26 S52 18 68 20 S83 12 98 14" },
  { name: "S&P 500", symbol: "^GSPC", closeFallback: "6,735.11", value: "—", change: "—", tone: "flat", spark: "M2 31 C18 27 25 29 38 22 S55 25 66 17 S84 19 98 10" },
  { name: "NASDAQ", symbol: "^IXIC", closeFallback: "22,788.49", value: "—", change: "—", tone: "flat", spark: "M2 30 C15 31 22 22 34 25 S52 14 62 20 S82 13 98 7" },
  { name: "S&P/TSX", symbol: "^GSPTSE", closeFallback: "30,418.72", value: "—", change: "—", tone: "flat", spark: "M2 26 C17 25 24 27 38 22 S52 21 64 24 S83 13 98 17" },
];

const NEWS = [
  { category: "Retirement", title: "The new retirement playbook: build flexibility before you need it", source: "Canada.ca", time: "Planning guide", accent: "blue", url: "https://www.canada.ca/en/financial-consumer-agency/services/retirement-planning/start-saving-retirement.html", body: "Why a resilient retirement plan now starts with tax-aware income, liquidity and a thoughtful drawdown sequence." },
  { category: "Wealth management", title: "What Canadian families are asking their advisors in 2026", source: "Canada.ca", time: "Savings guide", accent: "gold", url: "https://www.canada.ca/en/financial-consumer-agency/services/savings-investments/savings-investment-goals.html", body: "From concentrated equity positions to intergenerational transfers, the questions shaping the next planning conversation." },
  { category: "Insurance", title: "Protection is changing: cover the income, not just the balance sheet", source: "CLHIA", time: "Industry facts", accent: "green", url: "https://www.clhia.ca/web/CLHIA_LP4W_LND_Webstation.nsf/page/InsuranceFacts", body: "A practical look at life, disability and critical illness coverage as careers and family responsibilities evolve." },
  { category: "Investing", title: "Cash, bonds and the return of the useful portfolio", source: "Canada.ca", time: "Investor guide", accent: "violet", url: "https://www.canada.ca/en/financial-consumer-agency/services/savings-investments/savings-investment-goals.html", body: "How investors can think about safety, opportunity and the role of each account across a full financial plan." },
];

function MarketSpark({ path }) {
  return <svg className="landing-spark" viewBox="0 0 100 36" aria-hidden="true"><path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
}

function LandingPage({ onOpenPlanner }) {
  const [activeCategory, setActiveCategory] = useState("All stories");
  const [news, setNews] = useState(NEWS);
  const [newsUpdatedAt, setNewsUpdatedAt] = useState(null);
  const [marketData] = useState(() => MARKET_DATA.map((market) => ({ ...market, value: market.closeFallback, change: "Illustration", tone: "flat" })));
  const [marketStatus, setMarketStatus] = useState("Loading delayed quotes…");
  useEffect(() => {
    let cancelled = false;
    const loadNews = async () => {
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}api/public-feed?refresh=${Date.now()}`, { cache: "no-store" });
        if (!response.ok) throw new Error("News feed unavailable");
        const feed = await response.json();
        if (!cancelled && Array.isArray(feed.articles) && feed.articles.length) {
          setNews(feed.articles);
          setNewsUpdatedAt(feed.updatedAt);
        }
      } catch {
        // Keep the last-known-good feed when a refresh fails.
      }
    };
    loadNews();
    const refreshTimer = window.setInterval(loadNews, 60 * 60 * 1000);
    return () => { cancelled = true; window.clearInterval(refreshTimer); };
  }, []);
  useEffect(() => { return () => {}; /*
    let cancelled = false;
    Promise.all(MARKET_DATA.map(async (market) => {
      const response = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(market.symbol)}?range=1d&interval=15m`);
      if (!response.ok) throw new Error("Quote unavailable");
      const json = await response.json();
      const result = json.chart?.result?.[0];
      const meta = result?.meta || {};
      const price = meta.regularMarketPrice ?? meta.previousClose;
      const previous = meta.previousClose ?? meta.chartPreviousClose;
      const change = previous ? ((price - previous) / previous) * 100 : 0;
      return { ...market, value: price?.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || "—", change: `${change >= 0 ? "+" : ""}${change.toFixed(2)}%`, tone: change >= 0 ? "up" : "down" };
    }).catch(() => ({ ...market, value: market.closeFallback, change: "Market close", tone: "flat" }))).then((updated) => { if (!cancelled) { const liveCount = updated.filter((item) => item.change !== "Market close").length; setMarketData(updated); setMarketStatus(liveCount ? `15 min delayed · Yahoo Finance · ${updated.length - liveCount ? "close fallback where needed" : ""}` : "Previous market close · Yahoo Finance unavailable"); } });
    return () => { cancelled = true; };
  */ }, []);
  const categories = ["All stories", "Retirement", "Wealth management", "Insurance", "Investing"];
  const visibleNews = activeCategory === "All stories" ? news : news.filter((item) => item.category === activeCategory);
  return <div className="landing-shell">
    <header className="landing-nav">
      <a className="landing-brand" href="#top" aria-label="Meridian home"><span className="landing-brand-mark">M</span><span>meridian<span className="landing-dot">.</span></span></a>
      <nav aria-label="Primary navigation">
        <a className="landing-nav-link active" href="#market-news">Market News</a>
        <button className="landing-nav-link landing-nav-cta" onClick={onOpenPlanner}>Retirement App <ArrowRight width={15} height={15} /></button>
      </nav>
    </header>
    <main id="top">
      <section className="landing-hero">
        <div className="landing-kicker"><span className="kicker-line" /> CANADIAN WEALTH & PROTECTION</div>
        <h1>Better decisions start<br /><em>with better context.</em></h1>
        <p>Clear, useful perspectives on markets, wealth and protection—paired with a retirement planning tool built for real life.</p>
        <button className="landing-primary" onClick={() => document.getElementById("market-news")?.scrollIntoView({ behavior: "smooth" })}>Explore market news <ArrowRight width={17} height={17} /></button>
      </section>
      <section className="market-strip" aria-label="Market snapshot">
        <div className="section-eyebrow">MARKET SNAPSHOT <span>· {marketStatus}</span></div>
        <div className="market-grid">{marketData.map((market) => <div className="market-card" key={market.name}><div className="market-card-top"><span>{market.name}</span><span className={`market-change ${market.tone}`}>{market.change}</span></div><strong>{market.value}</strong><MarketSpark path={market.spark} /></div>)}</div>
      </section>
      <section className="news-section" id="market-news">
        <div className="section-heading"><div><div className="section-eyebrow">THE MERIDIAN BRIEFING</div><h2>Ideas worth your attention.</h2></div><span className="section-note">Curated perspectives for the decisions ahead.{newsUpdatedAt ? ` Last updated ${new Date(newsUpdatedAt).toLocaleDateString("en-CA")}.` : ""}</span></div>
        <div className="category-tabs" role="tablist">{categories.map((category) => <button key={category} className={activeCategory === category ? "selected" : ""} onClick={() => setActiveCategory(category)}>{category}</button>)}</div>
        <div className="news-grid">{visibleNews.map((item, index) => <article className={`news-card ${item.accent} ${index === 0 ? "featured" : ""}`} key={item.id || item.title}><div className="news-card-art"><span className="news-art-label">{item.category}</span><span className="news-art-number">0{index + 1}</span></div><div className="news-card-content"><div className="news-meta">{item.source} <span>·</span> {item.publishedAt ? new Date(item.publishedAt).toLocaleDateString("en-CA") : item.time}</div><h3>{item.title}</h3><p>{item.summary || item.body}</p><a href={item.sourceUrl || item.url} target="_blank" rel="noopener noreferrer">Read perspective <ArrowRight width={14} height={14} /></a></div></article>)}</div>
      </section>
      <section className="planner-promo" id="planner-promo"><div><div className="section-eyebrow">YOUR NEXT STEP</div><h2>Turn insight into a plan.</h2><p>See how your savings, spending and protection needs work together in one simple Canadian retirement view.</p></div><button className="landing-primary" onClick={onOpenPlanner}>Open the retirement app <ArrowRight width={17} height={17} /></button></section>
    </main>
    <footer className="landing-footer"><span>© 2026 Meridian</span><span>Perspectives for the long view.</span></footer>
  </div>;
}

export default function App() {
  if (window.location.pathname === "/admin/content-studio") return <ContentStudio />;
  const [view, setView] = useState(() => window.location.hash === "#retirement-app" ? "planner" : "landing");
  const openPlanner = () => { window.location.hash = "retirement-app"; setView("planner"); window.scrollTo(0, 0); };
  useEffect(() => { const onHash = () => setView(window.location.hash === "#retirement-app" ? "planner" : "landing"); window.addEventListener("hashchange", onHash); return () => window.removeEventListener("hashchange", onHash); }, []);
  return view === "planner" ? <RetirementApp /> : <LandingPage onOpenPlanner={openPlanner} />;
}

/* ----------------------------------------------------------------------
   STEP 1 — ABOUT YOU
---------------------------------------------------------------------- */
function StepAbout({ d, set, onNext }) {
  return (
    <div className="mp-step-content mp-about-step">
      <div className="mp-step-body">
      <div className="mp-about-header"><h1 className="mp-h1">Let us build the retirement snapshot together!!</h1><p className="mp-sub" style={{ color: "#fff" }}>Start with where you are.</p></div>
      <div className="mp-about-panel"><div className="mp-about-fields"><div className="mp-grid">
        <NumField
          label="Your current age"
          value={d.age}
          onChange={set("age")}
        />
        <NumField
          label="Target retirement age"
          value={d.retirementAge}
          onChange={set("retirementAge")}
        />
        <SelectField
          label="Province"
          value={d.province}
          onChange={set("province")}
          options={PROVINCES}
        />
        <NumField
          label="Dependents"
          value={d.dependents}
          onChange={set("dependents")}
        />
      </div><div className="mp-about-inline-nav"><button className="mp-btn primary" type="button" onClick={onNext}>Next: Your Finances <ArrowRight width={16} height={16} /></button></div></div><div className="mp-about-image"><img src={publicAsset("about-you-man.png")} alt="Man thoughtfully planning for retirement" /></div></div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------
   STEP 2 — SAVINGS
---------------------------------------------------------------------- */
function StepSavings({ d, set, onNext, onBack }) {
  return (
    <div className="mp-step-content mp-savings-step">
      <div className="mp-step-body">
      <div className="mp-about-header"><h1 className="mp-h1">Build on what you have.</h1><p className="mp-sub" style={{ color: "#fff" }}>Your savings today. Your contributions each year. Estimates are fine.</p></div>
      <div className="mp-about-panel mp-finances-panel"><div className="mp-about-fields"><div className="mp-savings-form">
        <div className="mp-savings-row single">
          <NumField label="Annual household income (pre-tax)" prefix="$" value={d.income} onChange={set("income")} />
        </div>
        <div className="mp-savings-row">
          <NumField label="Current RRSP balance" value={d.rrspBalance} onChange={set("rrspBalance")} />
          <NumField label="RRSP contribution / year" value={d.rrspContribution} onChange={set("rrspContribution")} />
        </div>
        <div className="mp-savings-row three">
          <NumField label="Current non-registered balance" value={d.nonRegisteredBalance} onChange={set("nonRegisteredBalance")} />
          <NumField label="Non-registered adjusted cost base" hint="Total amount deposited or paid for the investments currently in this account, excluding growth." value={d.nonRegisteredCostBase} onChange={set("nonRegisteredCostBase")} />
          <NumField label="Non-registered contribution / year" value={d.nonRegisteredContribution} onChange={set("nonRegisteredContribution")} />
        </div>
        <div className="mp-savings-row">
          <NumField label="Current TFSA balance" value={d.tfsaBalance} onChange={set("tfsaBalance")} />
          <NumField label="TFSA contribution / year" value={d.tfsaContribution} onChange={set("tfsaContribution")} />
        </div>
        <div className="mp-savings-row single">
          <SelectField
            label="Retirement withdrawal priority"
            hint="Used after retirement to fund your after-tax spending target."
            value={d.withdrawalPriority}
            onChange={set("withdrawalPriority")}
            options={[
              { value: "taxAware", label: "First: Non-registered, Second: RRSP, Third: TFSA" },
              { value: "rrspFirst", label: "First: RRSP, Second: Non-registered, Third: TFSA" },
              { value: "tfsaFirst", label: "First: TFSA, Second: Non-registered, Third: RRSP" },
            ]}
          />
      </div></div><div className="mp-finances-inline-nav"><button className="mp-btn primary" type="button" onClick={onBack}><ArrowLeft width={16} height={16} /> Back</button><button className="mp-btn primary" type="button" onClick={onNext}>Next: Goals <ArrowRight width={16} height={16} /></button></div></div><div className="mp-about-image"><img src={publicAsset("finances-man.png")} alt="Man reviewing his retirement finances" /></div></div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------
   STEP 3 — RETIREMENT GOALS
---------------------------------------------------------------------- */
function StepGoals({ d, set, onNext, onBack }) {
  return (
    <div className="mp-step-content mp-goals-step">
      <div className="mp-step-body">
      <div className="mp-about-header"><h1 className="mp-h1">What matters next?</h1><p className="mp-sub" style={{ color: "#fff" }}>Picture your everyday life. Give it a yearly budget.</p></div>
      <div className="mp-about-panel mp-goals-panel"><div className="mp-about-fields"><div className="mp-grid">
        <NumField label="Desired after-tax spending / year" value={d.desiredSpending} onChange={set("desiredSpending")} />
        <NumField label="Remaining mortgage balance" value={d.mortgageBalance} onChange={set("mortgageBalance")} />
        <NumField label="Other outstanding debt" value={d.otherDebt} onChange={set("otherDebt")} />
      </div><div className="mp-finances-inline-nav"><button className="mp-btn primary" type="button" onClick={onBack}><ArrowLeft width={16} height={16} /> Back</button><button className="mp-btn primary" type="button" onClick={onNext}>Next: Protection <ArrowRight width={16} height={16} /></button></div></div><div className="mp-about-image"><img src={publicAsset("goals-woman.png")} alt="Woman planning her financial goals" /></div></div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------
   STEP 4 — PROTECTION
---------------------------------------------------------------------- */
function StepProtection({ d, set, onNext, onBack }) {
  return (
    <div className="mp-step-content mp-protection-step">
      <div className="mp-step-body">
      <div className="mp-about-header"><h1 className="mp-h1">Look after what matters.</h1><p className="mp-sub" style={{ color: "#fff" }}>Add your current coverage to see where there may be gaps.</p></div>
      <div className="mp-about-panel mp-coverage-panel"><div className="mp-about-fields"><div className="mp-grid">
        <NumField
          label="Existing term life coverage"
          value={d.existingLife}
          onChange={set("existingLife")}
        />
        <NumField
          label="Existing disability coverage (monthly)"
          value={d.existingDisability}
          onChange={set("existingDisability")}
        />
        <NumField
          label="Existing critical illness coverage"
          value={d.existingCI}
          onChange={set("existingCI")}
        />
        <PillField
          label="Want to explore estate planning?"
          value={d.wantsEstatePlanning}
          onChange={set("wantsEstatePlanning")}
          options={[
            { value: true, label: "Yes" },
            { value: false, label: "Not right now" },
          ]}
        />
      </div><div className="mp-finances-inline-nav"><button className="mp-btn primary" type="button" onClick={onBack}><ArrowLeft width={16} height={16} /> Back</button><button className="mp-btn primary" type="button" onClick={onNext}>Next: Portfolios <ArrowRight width={16} height={16} /></button></div></div><div className="mp-about-image"><img src={publicAsset("coverage-family.png")} alt="Family planning for financial protection" /></div></div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------
   RESULTS
---------------------------------------------------------------------- */
function PortfolioBuilder({ initialAmount, initialHoldings, onHoldingsChange, onApplyReturn, onNext, onBack }) {
  const portfolioColors = ["#879f3d", "#5f8f8a", "#c98b55", "#7c78a8", "#c76565", "#4d7894", "#a7a04f", "#9b6f8f"];
  const [portfolioAmount, setPortfolioAmount] = useState(() => Math.max(0, Number(initialAmount) || 0));
  const [holdings, setHoldings] = useState(() => Array.isArray(initialHoldings) ? initialHoldings : []);
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const promptedForReturn = useRef(false);
  const [provider, setProvider] = useState("All providers");
  const [allocationError, setAllocationError] = useState("");
  const total = holdings.reduce((sum, item) => sum + (Number(item.allocation) || 0), 0);
  const amount = Math.max(0, Number(portfolioAmount) || 0);
  const weightedMer = holdings.reduce((sum, item) => { const etf = PORTFOLIO_ETFS.find(fund => fund.ticker === item.ticker); return sum + (Number(item.allocation) || 0) * parseFloat(etf?.mer || 0); }, 0) / 100;
  const weightedHistoricReturn = holdings.reduce((sum, item) => { const etf = PORTFOLIO_ETFS.find(fund => fund.ticker === item.ticker); return sum + (Number(item.allocation) || 0) * parseFloat(etf?.return1y || 0); }, 0) / 100;
  const allocationComplete = Math.round(total * 100) === 10000;
  useEffect(() => {
    if (allocationComplete && !promptedForReturn.current) {
      promptedForReturn.current = true;
      setReturnModalOpen(true);
    }
    if (!allocationComplete) promptedForReturn.current = false;
  }, [allocationComplete]);
  const commitHoldings = (next) => {
    setHoldings(next);
    onHoldingsChange?.(next);
  };
  const addETF = (ticker) => {
    if (holdings.some(item => item.ticker === ticker)) return;
    commitHoldings([...holdings, { ticker, allocation: 0 }]);
  };
  const setAllocation = (ticker, value) => {
    const requested = Math.max(0, Number(value) || 0);
    const otherTotal = holdings.reduce((sum, item) => item.ticker === ticker ? sum : sum + (Number(item.allocation) || 0), 0);
    const maximum = Math.max(0, 100 - otherTotal);
    if (requested > maximum) window.alert("Portfolio allocations cannot go above 100%.");
    setAllocationError(requested > maximum ? "Portfolio allocations cannot go above 100%." : "");
    commitHoldings(holdings.map(item => item.ticker === ticker ? { ...item, allocation: Math.min(requested, maximum) } : item));
  };
  const removeETF = (ticker) => commitHoldings(holdings.filter(item => item.ticker !== ticker));
  const clearPortfolio = () => { commitHoldings([]); onApplyReturn?.(null); setReturnModalOpen(false); };
  const filtered = PORTFOLIO_ETFS.filter(etf => provider === "All providers" || etf.provider === provider);
  let pieOffset = 0;
  const pieStops = holdings.map((item, index) => { const start = pieOffset; pieOffset += Math.max(0, Number(item.allocation) || 0); return `${portfolioColors[index % portfolioColors.length]} ${start}% ${Math.min(pieOffset, 100)}%`; });
  const pie = total > 0 ? `conic-gradient(${pieStops.join(", ")}, #e4ebe5 ${Math.min(total,100)}% 100%)` : "#e4ebe5";
  return <>
  <div className="mp-portfolio-builder">
    <div className="mp-about-header mp-portfolio-header"><div><h1 className="mp-h1">Build your mix of portfolio.</h1><p className="mp-sub">Drag ETFs into your portfolio, then set the percentage you want each holding to represent.</p></div><div className="mp-portfolio-amount"><label htmlFor="portfolio-amount">Total portfolio amount</label><div className="mp-money-input"><span>$</span><input id="portfolio-amount" type="number" min="0" step="100" value={portfolioAmount} onChange={e => setPortfolioAmount(e.target.value)} /></div></div></div>
    <div className="mp-portfolio-panel"><div className="mp-portfolio-layout">
      <aside className="mp-etf-library"><div className="mp-library-heading"><span>ETF library</span><span>{filtered.length}</span></div><select value={provider} onChange={e => setProvider(e.target.value)} aria-label="Filter ETFs by provider"><option>All providers</option><option>BMO</option><option>TD</option><option>Sun Life</option><option>iShares</option></select><div className="mp-etf-list">{filtered.map(etf => <button key={etf.ticker} type="button" draggable onDragStart={e => e.dataTransfer.setData("text/plain", etf.ticker)} onClick={() => addETF(etf.ticker)} className={`mp-etf-item ${holdings.some(item => item.ticker === etf.ticker) ? "added" : ""}`}><span className="mp-etf-ticker">{etf.ticker}</span><span><strong>{etf.name}</strong><small>{etf.provider} · MER {etf.mer} · Drag or click to add</small></span><ArrowRight width={13} height={13} /></button>)}</div></aside>
      <section className="mp-portfolio-workspace"><div className="mp-pie-stage" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); addETF(e.dataTransfer.getData("text/plain")); }}><div className="mp-allocation-pie" style={{ background: pie }}><div><strong>{Math.round(total)}%</strong><span>allocated</span></div></div><div className="mp-pie-hint">Drop an ETF here to add it</div></div><div className="mp-holdings"><div className="mp-holdings-heading"><span>Your portfolio</span><span>{Math.round(total)} / 100%</span></div><div className="mp-portfolio-mer-row"><i />Weighted average MER {weightedMer.toFixed(2)}%</div><div className="mp-portfolio-return-row">Weighted average historic return {weightedHistoricReturn.toFixed(1)}%</div>{holdings.length === 0 ? <div className="mp-empty-holdings">Your selected ETFs will appear here.</div> : holdings.map((item, index) => { const etf = PORTFOLIO_ETFS.find(fund => fund.ticker === item.ticker); return <div className="mp-holding-row" key={item.ticker}><div className="mp-holding-name"><i style={{ background: portfolioColors[index % portfolioColors.length] }} /><span><strong>{etf.ticker}</strong><small>{etf.name} · MER {etf.mer}</small></span></div><label><input type="number" min="0" max="100" step="1" value={item.allocation} onChange={e => setAllocation(item.ticker, e.target.value)} />%</label><strong className="mp-holding-dollar">{fmt0(amount * (Number(item.allocation) || 0) / 100)}</strong><button type="button" aria-label={`Remove ${etf.ticker}`} onClick={() => removeETF(item.ticker)}>×</button></div>; })}</div><div className={`mp-portfolio-complete ${Math.round(total * 100) === 10000 ? "complete" : ""}`}>{Math.round(total * 100) === 10000 ? "Your portfolio is now 100% allocated." : `${Math.max(0, 100 - total).toFixed(total % 1 ? 1 : 0)}% remaining to allocate`}</div>{holdings.length > 0 && <button className="mp-portfolio-clear" type="button" onClick={clearPortfolio}>Clear portfolio</button>}</section>
    </div><div className="mp-portfolio-inline-nav"><button className="mp-btn primary" type="button" onClick={onBack}><ArrowLeft width={16} height={16} /> Back</button><button className="mp-btn primary" type="button" onClick={onNext}>Next: See my Results <ArrowRight width={16} height={16} /></button></div></div>
  </div>
  {returnModalOpen && typeof document !== "undefined" && document.body && createPortal(<div className="mp-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setReturnModalOpen(false); }}><section className="mp-modal" role="dialog" aria-modal="true" aria-labelledby="portfolio-return-modal-title"><div className="mp-modal-kicker">Accumulation modelling</div><h2 id="portfolio-return-modal-title">Apply your portfolio return?</h2><p className="mp-modal-sub">Your portfolio is 100% allocated. Choose how its accumulation growth should be modelled until retirement.</p><p className="mp-modal-sub"><strong>Weighted historic return: {weightedHistoricReturn.toFixed(1)}%</strong><br />Default assumption: {(ASSUMPTIONS.netReturn * 100).toFixed(2)}%</p><div className="mp-modal-actions"><button className="mp-btn primary" type="button" onClick={() => { onApplyReturn?.(weightedHistoricReturn / 100); setReturnModalOpen(false); }}>Apply weighted return</button><button className="mp-btn ghost" type="button" onClick={() => { onApplyReturn?.(null); setReturnModalOpen(false); }}>Keep default assumption</button></div></section></div>, document.body)}
  </>;
}

function PortfolioStep({ d, set, onNext, onBack }) {
  return <div className="mp-step-content mp-results-portfolio">
    <div className="mp-step-body"><PortfolioBuilder initialAmount={Number(d.rrspBalance || 0) + Number(d.nonRegisteredBalance || 0) + Number(d.tfsaBalance || 0)} initialHoldings={d.portfolioHoldings} onHoldingsChange={value => set("portfolioHoldings")(value)} onApplyReturn={value => set("accumulationReturn")(value)} onNext={onNext} onBack={onBack} /></div>
  </div>;
}

function CoverageDonut({ title, current, needed, unit = "", note = "" }) {
  const reducedMotion = useReducedMotion();
  const [progress, setProgress] = useState(reducedMotion ? 1 : 0);
  const safeCurrent = Math.max(0, Number(current) || 0);
  const safeNeeded = Math.max(0, Number(needed) || 0);
  const total = safeCurrent + safeNeeded;
  const currentPercent = total > 0 ? (safeCurrent / total) * 100 : 0;
  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  useEffect(() => {
    if (reducedMotion) {
      setProgress(1);
      return undefined;
    }
    setProgress(0);
    const frame = requestAnimationFrame(() => setProgress(1));
    return () => cancelAnimationFrame(frame);
  }, [safeCurrent, safeNeeded, reducedMotion]);

  const currentLength = circumference * (currentPercent / 100) * progress;
  const neededLength = circumference * ((100 - currentPercent) / 100) * progress;
  return <article className="mp-coverage-donut" aria-label={`${title}: current coverage ${fmt0(safeCurrent)}${unit}, total needed ${fmt0(total)}${unit}`}>
    <div className="mp-coverage-donut-title">{title}</div>
    <svg className="mp-coverage-donut-chart" viewBox="0 0 100 100" role="img" aria-label={`${Math.round(currentPercent)}% currently covered`}>
      <circle className="mp-coverage-donut-track" cx="50" cy="50" r={radius} />
      <circle className="mp-coverage-donut-current" cx="50" cy="50" r={radius} strokeDasharray={`${currentLength} ${circumference}`} />
      <circle className="mp-coverage-donut-needed" cx="50" cy="50" r={radius} strokeDasharray={`${neededLength} ${circumference}`} strokeDashoffset={-currentLength} />
      <text className="mp-coverage-donut-percent" x="50" y="48" textAnchor="middle">{Math.round(currentPercent)}%</text>
      <text className="mp-coverage-donut-center-label" x="50" y="58" textAnchor="middle">Covered</text>
    </svg>
    <div className="mp-coverage-gap">{fmt0(safeNeeded)}{unit}</div>
    <div className={`mp-coverage-gap-label ${safeNeeded > 0 ? "has-gap" : "no-gap"}`}>{safeNeeded > 0 ? "Coverage gap" : "No Coverage gap"}</div>
    <div className="mp-coverage-donut-legend">
      <span><i className="current" /> Current coverage <strong>{fmt0(safeCurrent)}{unit}</strong></span>
      <span><i className="needed" /> Total needed <strong>{fmt0(total)}{unit}</strong></span>
    </div>
    {note && <div className="mp-coverage-donut-note">{note}</div>}
  </article>;
}

function Results({ d, set, results, onBack, onSavings, showAssumptions, setShowAssumptions }) {
  const { chartData, depletionAge, sustainableSpend, sustainableDepletionAge, hasSustainablePlan, rrspRoom, insurance } =
    results;
  const sustainable = depletionAge === null;
  const [sent, setSent] = useState(false);
  const [leadStatus, setLeadStatus] = useState('');
  const [activeTab, setActiveTab] = useState('retirement');
  const [benefitsModalOpen, setBenefitsModalOpen] = useState(false);
  const [advisorModalOpen, setAdvisorModalOpen] = useState(false);
  const [showProtectionAssumptions, setShowProtectionAssumptions] = useState(false);
  const [showReminders, setShowReminders] = useState(false);

  return (
    <div className={`mp-step-content mp-results-${activeTab}`}>
      <div className="mp-step-body">
      <div className="mp-result-tabs" role="tablist" aria-label="Results sections">
        {[['retirement', 'Retirement Plan'], ['protection', 'Protect your family']].map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={activeTab === key} className={`mp-result-tab ${activeTab === key ? 'active' : ''}`} onClick={() => setActiveTab(key)}>{label}</button>
        ))}
        <button className="mp-results-contact-button" type="button" onClick={() => setAdvisorModalOpen(true)}>Contact Advisor <ArrowRight width={15} height={15} /></button>
      </div>
      {advisorModalOpen && typeof document !== "undefined" && document.body && createPortal(<div className="mp-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setAdvisorModalOpen(false); }}><section className="mp-modal mp-advisor-modal" role="dialog" aria-modal="true" aria-labelledby="advisor-modal-title"><button className="mp-modal-close" type="button" onClick={() => setAdvisorModalOpen(false)}>×</button><div className="mp-modal-kicker">Contact Advisor</div><h2 id="advisor-modal-title">Turn insight into a plan.</h2><LeadCapture d={d} set={set} sent={sent} status={leadStatus} /><button className="mp-btn primary mp-modal-done" type="button" disabled={leadStatus === 'saving'} onClick={async () => { if (!d.name.trim() || !/^\S+@\S+\.\S+$/.test(d.email) || d.phone.trim().length < 7) { setLeadStatus('Please enter your name, a valid email, and a phone number.'); return; } setLeadStatus('saving'); const url = import.meta.env.VITE_SUPABASE_URL; const key = import.meta.env.VITE_SUPABASE_ANON_KEY; if (!url || !key) { setLeadStatus('Add your Supabase environment variables to enable submissions.'); return; } try { const response = await fetch(`${url}/rest/v1/leads`, { method:'POST', headers:{ apikey:key, Authorization:`Bearer ${key}`, 'Content-Type':'application/json', Prefer:'return=minimal' }, body:JSON.stringify({ name:d.name.trim(), email:d.email.trim(), phone:d.phone.trim() }) }); if (!response.ok) throw new Error('Lead submission failed'); setSent(true); setLeadStatus(''); } catch { setLeadStatus('We could not save that right now. Please try again.'); } }}> {sent ? 'Submitted' : 'Submit'} </button></section></div>, document.body)}

      {activeTab === 'retirement' && <>

      <DottedProjection
        data={chartData}
        retirementAge={Math.min(95, Math.max((Number(d.age) || 18) + 1, Number(d.retirementAge) || 65))}
        spending={Number(d.desiredSpending) || 0}
        sustainableSpend={sustainableSpend}
        sustainableDepletionAge={sustainableDepletionAge}
        depletionAge={depletionAge}
        retirementTaxRate={results.retirementTaxRate}
        hasSustainablePlan={hasSustainablePlan}
      />
      <div className="mp-card mp-benefits-inline" style={{ marginBottom: 24 }}>
        <div className="mp-field">
          <label><input type="checkbox" checked={Boolean(d.includePublicBenefits)} onChange={e => set("includePublicBenefits")(e.target.checked)} /> Include CPP and OAS in this projection</label><span className="mp-tooltip" title="Use the estimates from My Service Canada Account when available.">?</span>
          <select style={{ display: "none" }} value={d.includePublicBenefits ? "yes" : "no"} onChange={e => set("includePublicBenefits")(e.target.value === "yes")}>
            <option value="no">No — portfolio only</option>
            <option value="yes">Yes — include estimated benefits</option>
          </select>
          <div className="mp-field-hint">Use your estimates from My Service Canada Account when available.</div>
        </div>
        {d.includePublicBenefits && <div className="mp-grid-2">
          <SelectField label="CPP start age" value={d.cppStartAge} onChange={set("cppStartAge")} options={[60, 65, 70].map(v => ({ value: v, label: `Age ${v}` }))} />
          <div className="mp-field"><label title="Default is an estimate; replace it with your statement amount.">CPP monthly amount at age 65 <span className="mp-tooltip">?</span></label><input type="number" min="0" step="1" value={d.cppMonthlyAt65} onChange={e => set("cppMonthlyAt65")(e.target.value)} /></div>
          <SelectField label="OAS start age" value={d.oasStartAge} onChange={set("oasStartAge")} options={[65, 70].map(v => ({ value: v, label: `Age ${v}` }))} />
          <div className="mp-field"><label title="Default is an estimate; replace it with your statement amount.">OAS monthly amount at age 65 <span className="mp-tooltip">?</span></label><input type="number" min="0" step="1" value={d.oasMonthlyAt65} onChange={e => set("oasMonthlyAt65")(e.target.value)} /></div>
        </div>}
        <div className="mp-card-note">Benefits reduce the amount withdrawn from the portfolio once each benefit begins. CPP/OAS are increased by the app’s 2% inflation assumption. This is an estimate, not an official entitlement calculation.</div>
      </div>

      <div className="mp-tax-benefits-row">
      <div className="mp-tax-assumptions-card">
        <div><div className="mp-card-label">Retirement withdrawal tax rate <button type="button" className="mp-tooltip" aria-label="About retirement withdrawal tax rate">?</button><span className="mp-tooltip-popover" role="tooltip">Approximate effective tax rate applied to RRSP/RRIF withdrawals and taxable CPP/OAS income.</span></div></div>
        <label className="mp-tax-rate-input"><input type="number" min="0" max="60" step="1" value={d.retirementTaxRate === "" ? Math.round(defaultRetirementTaxRate(d.province) * 100) : d.retirementTaxRate} onChange={e => set("retirementTaxRate")(e.target.value)} /><span>%</span></label>
      </div>
      <div className="mp-benefits-card">
        <label className="mp-benefits-select-label" htmlFor="public-benefits">Public retirement income</label>
        <select id="public-benefits" className="mp-benefits-select" value={!d.includePublicBenefits ? "none" : `${d.cppStartAge}-${d.oasStartAge}`} onChange={e => { const [cpp, oas] = e.target.value.split("-"); const included = e.target.value !== "none"; set("includePublicBenefits")(included); if (cpp) set("cppStartAge")(Number(cpp)); if (oas) set("oasStartAge")(Number(oas)); if (included) setBenefitsModalOpen(true); }}>
          <option value="none">Without CPP and OAS</option>
          <option value="60-65">CPP at 60 and OAS at 65</option>
          <option value="65-65">CPP at 65 and OAS at 65</option>
          <option value="70-65">CPP at 70 and OAS at 65</option>
        </select>
      </div>
      {benefitsModalOpen && typeof document !== "undefined" && document.body && createPortal(<div className="mp-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setBenefitsModalOpen(false); }}><section className="mp-modal" role="dialog" aria-modal="true" aria-labelledby="benefits-modal-title"><button className="mp-modal-close" type="button" onClick={() => setBenefitsModalOpen(false)}>×</button><div className="mp-modal-kicker">Retirement income</div><h2 id="benefits-modal-title">Add CPP and OAS</h2><p className="mp-modal-sub">Use your Service Canada estimates when available.</p><label className="mp-toggle-row"><input type="checkbox" checked={Boolean(d.includePublicBenefits)} onChange={e => set("includePublicBenefits")(e.target.checked)} /> Include CPP and OAS in this projection</label>{d.includePublicBenefits && <div className="mp-modal-fields"><div className="mp-modal-section"><div className="mp-modal-section-title">CPP</div><SelectField label="Start age" value={d.cppStartAge} onChange={set("cppStartAge")} options={[60, 65, 70].map(v => ({ value: v, label: `Age ${v}` }))} /><div className="mp-field"><label>Monthly amount at age 65</label><input className="mp-input" type="number" min="0" value={d.cppMonthlyAt65} onChange={e => set("cppMonthlyAt65")(e.target.value)} /></div></div><div className="mp-modal-section"><div className="mp-modal-section-title">OAS</div><SelectField label="Start age" value={d.oasStartAge} onChange={set("oasStartAge")} options={[65, 70].map(v => ({ value: v, label: `Age ${v}` }))} /><div className="mp-field"><label>Monthly amount at age 65</label><input className="mp-input" type="number" min="0" value={d.oasMonthlyAt65} onChange={e => set("oasMonthlyAt65")(e.target.value)} /></div></div></div>}<button className="mp-btn primary mp-modal-done" type="button" onClick={() => setBenefitsModalOpen(false)}>Save changes</button></section></div>, document.body)}

      </div>

      <div className="mp-assumptions mp-reminders">
        <button type="button" aria-expanded={showReminders} className="mp-assumptions-toggle" onClick={() => setShowReminders(!showReminders)}>
          <Info width={14} height={14} /> Reminders {showReminders ? <ChevronUp width={14} height={14} /> : <ChevronDown width={14} height={14} />}
        </button>
        {showReminders && <>
      <div className="mp-cards mp-savings-cards">
        <div className="mp-card">
          <div className="mp-card-label">RRSP room / year</div>
          <div className="mp-card-value">{fmt0(rrspRoom)}</div>
          <div className="mp-card-note">
            Lesser of 18% of income or {fmt0(ASSUMPTIONS.rrspMax)} (2026 CRA max). Unused room isn’t modeled.
          </div>
        </div>
        <div className="mp-card">
          <div className="mp-card-label">TFSA annual limit</div>
          <div className="mp-card-value">{fmt0(ASSUMPTIONS.tfsaAnnual)}</div>
          <div className="mp-card-note">
            2026 CRA dollar limit. Your unused room may be higher.
          </div>
        </div>
      </div>
      <p className="mp-savings-link-note">Want to include different contribution amounts? <button type="button" onClick={onSavings}>Update them in Your Finances <ArrowRight width={13} height={13} /></button></p>
        </>}
      </div>

      </>}

      {activeTab === 'protection' && <>
      <div className="mp-protection-toolbar">
        <button className="mp-btn primary mp-protection-download" type="button" onClick={() => downloadExcel(d, results)}><span className="mp-excel-icon" aria-hidden="true">X</span><Download width={14} height={14} /> <span>Excel summary</span></button>
      </div>
      <div className="mp-cards mp-protection-coverage-grid">
        <div className="mp-card">
          <CoverageDonut title="Term Life Insurance" current={d.existingLife} needed={insurance.lifeGap} note={`~${insurance.yearsToCover} years of income and debt, less assets and coverage.`} />
        </div>
        <div className="mp-card">
          <CoverageDonut title="Disability Insurance" current={d.existingDisability} needed={insurance.disabilityGap} unit="/mo" note="65% of pre-tax income, less current coverage." />
        </div>
        <div className="mp-card">
          <CoverageDonut title="Critical Illness Insurance" current={d.existingCI} needed={insurance.ciGap} note="One year of after-tax income, less current coverage." />
        </div>
      </div>

      {insurance.suggestPermanent && (
        <div
          className="mp-card"
          style={{ borderColor: "#B8935A", marginBottom: 32 }}
        >
          <div className="mp-card-label" style={{ color: "#5b708b" }}>
            Worth a closer look
          </div>
          <div style={{ fontSize: 15, color: "var(--ink)", marginTop: 4 }}>
            Your answers suggest estate planning may be worth a conversation with an advisor.
          </div>
        </div>
      )}

      <div className="mp-assumptions mp-protection-assumptions">
        <button type="button" aria-expanded={showProtectionAssumptions} className="mp-assumptions-toggle" onClick={() => setShowProtectionAssumptions(!showProtectionAssumptions)}>
          <Info width={14} height={14} /> How we calculated this {showProtectionAssumptions ? <ChevronUp width={14} height={14} /> : <ChevronDown width={14} height={14} />}
        </button>
        {showProtectionAssumptions && <table className="mp-assum-table"><thead><tr><th>Assumption</th><th>Value</th><th>Why</th></tr></thead><tbody>
          <tr><td>Life insurance need</td><td>~85% of after-tax income × years to cover, plus debt</td><td>Income-replacement approach, net of liquid assets</td></tr>
          <tr><td>Disability need</td><td>65% of pre-tax income</td><td>Typical group/individual replacement ratio</td></tr>
          <tr><td>Critical illness need</td><td>1x after-tax income</td><td>Covers a recovery-period income gap and added costs</td></tr>
        </tbody></table>}
      </div>

      </>}

      {activeTab === 'retirement' && <div className="mp-assumptions">
        <button
          type="button"
          aria-expanded={showAssumptions}
          className="mp-assumptions-toggle"
          onClick={() => setShowAssumptions(!showAssumptions)}
        >
          <Info width={14} height={14} />
          How we calculated this
          {showAssumptions ? <ChevronUp width={14} height={14} /> : <ChevronDown width={14} height={14} />}
        </button>
        {showAssumptions && (
          <table className="mp-assum-table">
            <thead>
              <tr>
                <th>Assumption</th>
                <th>Value</th>
                <th>Why</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Net investment return</td>
                <td>4.25% / year</td>
                <td>A conservative, diversified-portfolio estimate</td>
              </tr>
              <tr>
                <td>Inflation</td>
                <td>2.0% / year</td>
                <td>Long-run Bank of Canada target</td>
              </tr>
              <tr>
                <td>CPP and OAS</td>
                <td>{d.includePublicBenefits ? `User estimates; CPP age ${d.cppStartAge}, OAS age ${d.oasStartAge}` : "Not included"}</td>
                <td>Selected benefits reduce portfolio withdrawals from their start age and are indexed at 2% / year</td>
              </tr>
              <tr>
                <td>Account withdrawals</td>
                <td>{d.withdrawalPriority === "tfsaFirst" ? "TFSA → non-registered → RRSP" : d.withdrawalPriority === "rrspFirst" ? "RRSP → non-registered → TFSA" : "Non-registered → RRSP → TFSA"}</td>
                <td>Withdrawals are estimated in the selected order to fund after-tax spending</td>
              </tr>
              <tr>
                <td>Retirement withdrawal tax</td>
                <td>{Math.round(results.retirementTaxRate * 100)}% effective estimate</td>
                <td>Applied to RRSP/RRIF withdrawals and taxable CPP/OAS income; adjust for your situation</td>
              </tr>
              <tr>
                <td>Non-registered growth</td>
                <td>{fmt0(Math.max(0, Number(d.nonRegisteredBalance) - (Number(d.nonRegisteredCostBase) || 0)))} estimated unrealized gain; 50% inclusion</td>
                <td>Gain is estimated as account value minus adjusted cost base; only the gain is taxed, not the original deposits</td>
              </tr>
              <tr>
                <td>Planning horizon</td>
                <td>Age 95</td>
                <td>Standard longevity buffer for two-person households</td>
              </tr>
              <tr>
                <td>RRSP room</td>
                <td>18% of income, max {fmt0(ASSUMPTIONS.rrspMax)} (2026)</td>
                <td>CRA contribution formula for the current tax year</td>
              </tr>
              <tr>
                <td>TFSA room</td>
                <td>{fmt0(ASSUMPTIONS.tfsaAnnual)} / year (2026)</td>
                <td>CRA annual dollar limit; verify unused room in My Account</td>
              </tr>
              <tr>
                <td>Life insurance need</td>
                <td>~85% of after-tax income × years to cover, plus debt</td>
                <td>Income-replacement approach, net of liquid assets</td>
              </tr>
              <tr>
                <td>Disability need</td>
                <td>65% of pre-tax income</td>
                <td>Typical group/individual replacement ratio</td>
              </tr>
              <tr>
                <td>Critical illness need</td>
                <td>1x after-tax income</td>
                <td>Covers a recovery-period income gap and added costs</td>
              </tr>
            </tbody>
          </table>
        )}
      </div>}

      {activeTab === 'contact' && <LeadCapture d={d} set={set} sent={sent} status={leadStatus} />}
      </div>
      <div className="mp-nav">
        <button className="mp-btn primary" type="button" onClick={onBack}>
          <ArrowLeft width={16} height={16} /> Edit my answers
        </button>
        {!sent && activeTab === 'contact' ? (
          <button className="mp-btn primary" type="button" disabled={leadStatus === 'saving'} onClick={async () => {
            if (!d.name.trim() || !/^\S+@\S+\.\S+$/.test(d.email) || d.phone.trim().length < 7) {
              setLeadStatus('Please enter your name, a valid email, and a phone number.');
              return;
            }
            setLeadStatus('saving');
            const url = import.meta.env.VITE_SUPABASE_URL;
            const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
            if (!url || !key) {
              setLeadStatus('Add your Supabase environment variables to enable submissions.');
              return;
            }
            try {
              const response = await fetch(`${url}/rest/v1/leads`, {
                method: 'POST',
                headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
                body: JSON.stringify({ name: d.name.trim(), email: d.email.trim(), phone: d.phone.trim() }),
              });
              if (!response.ok) throw new Error('Lead submission failed');
              setSent(true);
              setLeadStatus('');
            } catch {
              setLeadStatus('We could not save that right now. Please try again.');
            }
          }}>
            Continue
          </button>
        ) : activeTab !== 'contact' ? (
          <button className="mp-btn primary" type="button" onClick={() => setActiveTab(activeTab === 'retirement' ? 'protection' : 'retirement')}>
            {activeTab === 'retirement' ? 'View protection' : 'View Retirement Plan'} <ArrowRight width={16} height={16} />
          </button>
        ) : (
          <div className="mp-nav-spacer" />
        )}
      </div>
    </div>
  );
}

function LeadCapture({ d, set, sent, status }) {
  return (
    <div className="mp-lead">
      <h2 className="mp-lead-title">Talk with an advisor</h2>
      <p className="mp-lead-sub">Leave your details if you’d like a follow-up.</p>
      {sent ? (
        <p className="mp-lead-done">Thanks — your details are ready for review.</p>
      ) : (
        <div className="mp-lead-grid">
          <div className="mp-field">
            <label className="mp-label">Name</label>
            <input
              className="mp-input"
              value={d.name}
              onChange={(e) => set("name")(e.target.value)}
              autoComplete="name"
            />
          </div>
          <div className="mp-field">
            <label className="mp-label">Email</label>
            <input
              className="mp-input"
              type="email"
              value={d.email}
              onChange={(e) => set("email")(e.target.value)}
              autoComplete="email"
            />
          </div>
          <div className="mp-field">
            <label className="mp-label">Phone</label>
            <input
              className="mp-input"
              type="tel"
              value={d.phone}
              onChange={(e) => set("phone")(e.target.value)}
              autoComplete="tel"
            />
          </div>
        </div>
      )}
      {status && status !== 'saving' && <p className="mp-validation" role="alert">{status}</p>}
    </div>
  );
}
