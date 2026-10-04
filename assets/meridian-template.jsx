import React, { useState, useMemo, useEffect, useRef, useId } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  PersonIcon as User, BackpackIcon as PiggyBank, TargetIcon as Target,
  LockClosedIcon as ShieldCheck,
  ArrowRightIcon as ArrowRight, ArrowLeftIcon as ArrowLeft, InfoCircledIcon as Info,
  ChevronDownIcon as ChevronDown, ChevronUpIcon as ChevronUp, GlobeIcon as Compass,
  MoonIcon as Moon, SunIcon as Sun,
} from "@radix-ui/react-icons";
import * as ToggleGroup from "@radix-ui/react-toggle-group";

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
  netReturn: 0.0425,
  inflation: 0.02,
  lifeExpectancy: 95,
  rrspPct: 0.18,
  rrspMax: 33810, // CRA RRSP dollar limit for 2026
  tfsaAnnual: 7000, // CRA TFSA dollar limit for 2026
  afterTaxFactor: 0.74,
  subsistenceRate: 0.15,
  disabilityReplacement: 0.65,
};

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

/* ----------------------------------------------------------------------
   CALCULATION ENGINE
---------------------------------------------------------------------- */
function simulate({ age, retirementAge, balance, contribution, annualSpend }) {
  const { netReturn, inflation, lifeExpectancy } = ASSUMPTIONS;
  const startAge = Math.min(lifeExpectancy - 1, Math.max(18, Math.floor(Number(age) || 18)));
  let retireAge = Math.min(lifeExpectancy, Math.max(startAge + 1, Math.floor(Number(retirementAge) || startAge + 1)));
  const series = [];
  let bal = Math.max(0, Number(balance) || 0);
  const annualContribution = Math.max(0, Number(contribution) || 0);
  let spend = Math.max(0, Number(annualSpend) || 0);
  let a = startAge;

  series.push({ age: a, balance: Math.round(bal) });

  while (a < retireAge) {
    bal = bal * (1 + netReturn) + annualContribution;
    a += 1;
    series.push({ age: a, balance: Math.round(Math.max(0, bal)) });
  }

  let depletionAge = null;
  while (a < lifeExpectancy) {
    bal = bal * (1 + netReturn) - spend;
    spend = spend * (1 + inflation);
    a += 1;
    if (bal <= 0 && depletionAge === null) {
      depletionAge = a;
      bal = 0;
    }
    series.push({ age: a, balance: Math.round(Math.max(0, bal)) });
  }

  return { series, depletionAge, endingBalance: Math.round(Math.max(0, bal)) };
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
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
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

function DottedProjection({ data, retirementAge, spending, sustainableSpend }) {
  const retirementIdx = Math.max(0, data.findIndex((p) => p.age === retirementAge));
  const [index, setIndex] = useState(retirementIdx);
  useEffect(() => {
    setIndex(retirementIdx);
  }, [retirementIdx, data]);
  const selected = data[Math.min(Math.max(0, index), Math.max(0, data.length - 1))] || {
    age: retirementAge,
    desired: 0,
    sustainable: 0,
  };
  const max = Math.max(1, ...data.flatMap(p => [p.desired || 0, p.sustainable || 0]));
  const x = i => 72 + i / Math.max(1, data.length - 1) * 856;
  const y = value => 418 - Math.max(0, value || 0) / max * 330;
  const retirementIndex = data.findIndex(p => p.age === retirementAge);
  const pointer = e => {
    const rect = e.currentTarget.getBoundingClientRect();
    const position = (e.clientX - rect.left) / rect.width * 960;
    setIndex(Math.max(0, Math.min(data.length-1, Math.round((position-72)/856*(data.length-1)))));
  };
  return <section className="mp-dot-chart" aria-label="Portfolio projection">
    <div className="mp-dot-header"><h2>Portfolio outlook</h2><span className="mp-chart-unit">Projected balance · CAD</span></div>
    <div className="mp-projection-readout" aria-live="polite">
      <span>Age {selected.age}</span>
      <span><i className="mp-key desired"/>Your target <strong>{fmt0(selected.desired)}</strong></span>
      <span><i className="mp-key sustainable"/>To age 95 <strong>{fmt0(selected.sustainable)}</strong></span>
    </div>
    <div className="mp-line-canvas" role="slider" tabIndex={0} aria-label="Explore both projected balances by age" aria-valuemin={data[0].age} aria-valuemax={data[data.length-1].age} aria-valuenow={selected.age} aria-valuetext={`Age ${selected.age}: your target ${fmt0(selected.desired)}, to age 95 ${fmt0(selected.sustainable)}`} onPointerMove={pointer} onPointerDown={pointer} onKeyDown={e => {
      const moves = {ArrowLeft:-1, ArrowDown:-1, ArrowRight:1, ArrowUp:1};
      if (e.key in moves) { e.preventDefault(); setIndex(i => Math.max(0, Math.min(data.length-1, i + moves[e.key]))); }
      if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); setIndex(e.key === 'Home' ? 0 : data.length-1); }
    }}>
      <svg viewBox="0 0 960 470" aria-hidden="true">
        {[0, .5, 1].map(f => <g key={f}><line x1="72" x2="928" y1={y(max*f)} y2={y(max*f)} stroke="#eeefec"/><text x="58" y={y(max*f)+4} textAnchor="end">{fmtCompact(max*f)}</text></g>)}
        {retirementIndex >= 0 && <g><line x1={x(retirementIndex)} x2={x(retirementIndex)} y1="72" y2="418" stroke="#c7cbc5" strokeDasharray="4 5"/><text x={Math.min(880,x(retirementIndex)+8)} y="58">Retirement</text></g>}
        {['sustainable', 'desired'].map(key => <polyline key={key} className={`mp-projection-line ${key}`} points={data.map((p,i)=>`${x(i)},${y(p[key])}`).join(' ')} fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="0.1 8"/>)}
        <line x1={x(index)} x2={x(index)} y1="84" y2="418" stroke="#adb6be" strokeWidth="1" opacity=".5"/>
        {['sustainable','desired'].map(key => <circle key={key} className={`mp-projection-marker ${key}`} cx={x(index)} cy={y(selected[key])} r={5} fill="white" strokeWidth="2.5"/>)}
        {[0, Math.round((data.length-1)/4), Math.round((data.length-1)/2), Math.round((data.length-1)*3/4), data.length-1].filter((n,i,a)=>a.indexOf(n)===i).map(i => <text key={i} x={x(i)} y="452" textAnchor="middle">{data[i].age}</text>)}
      </svg>
    </div>
    <div className="mp-chart-legend"><span><i className="mp-key desired"/>Your target · {fmt0(spending)}/year</span><span><i className="mp-key sustainable"/>To age 95 · {fmt0(sustainableSpend)}/year</span></div>
  </section>;
}

const STEP_META = [
  { key: 1, label: "You", icon: User },
  { key: 2, label: "Savings", icon: PiggyBank },
  { key: 3, label: "Goals", icon: Target },
  { key: 4, label: "Protection", icon: ShieldCheck },
  { key: 5, label: "Results", icon: Compass },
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
export default function App() {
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
    tfsaBalance: 60000,
    tfsaContribution: 7000,
    desiredSpending: 80000,
    mortgageBalance: 250000,
    otherDebt: 0,
    existingLife: 250000,
    existingDisability: 0,
    existingCI: 0,
    wantsEstatePlanning: false,
    name: "",
    email: "",
    phone: "",
  });

  const set = (key) => (val) => setD((prev) => ({ ...prev, [key]: val }));

  const results = useMemo(() => {
    const contribution = (Number(d.rrspContribution) || 0) + (Number(d.tfsaContribution) || 0);
    const balance = (Number(d.rrspBalance) || 0) + (Number(d.tfsaBalance) || 0);
    const age = Math.min(94, Math.max(18, Math.floor(Number(d.age) || 18)));
    const retirementAge = Math.min(95, Math.max(age + 1, Math.floor(Number(d.retirementAge) || age + 1)));
    const params = { age, retirementAge, balance, contribution };
    const desiredSpend = Math.max(0, Number(d.desiredSpending) || 0);
    const desired = simulate({ ...params, annualSpend: desiredSpend });
    const sustainableSpend = findSustainableSpend(params);
    const sustainable = simulate({ ...params, annualSpend: sustainableSpend });

    const chartData = desired.series.map((pt, i) => ({
      age: pt.age,
      desired: pt.balance,
      sustainable: sustainable.series[i] ? sustainable.series[i].balance : 0,
    }));

    const rrspRoom = computeRRSPRoom(d.income);
    const insurance = computeInsurance(d);

    return {
      chartData,
      depletionAge: desired.depletionAge,
      sustainableSpend,
      rrspRoom,
      insurance,
      retirementBalance: desired.series.find((p) => p.age === retirementAge)?.balance ?? 0,
    };
  }, [d]);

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
    const target = Math.min(5, Math.max(1, next));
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
          <span className="mp-header-title">Retirement & Protection</span>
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
                <Results
                  d={d}
                  set={set}
                  results={results}
                  onBack={goBack}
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

/* ----------------------------------------------------------------------
   STEP 1 — ABOUT YOU
---------------------------------------------------------------------- */
function StepAbout({ d, set, onNext }) {
  return (
    <div className="mp-step-content">
      <div className="mp-step-body">
      <h1 className="mp-h1">Let us build the retirement snapshot together!!</h1>
      <p className="mp-sub">
        Start with where you are.
      </p>
      <div className="mp-grid">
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
      </div>
      </div>
      <div className="mp-nav">
        <div className="mp-nav-spacer" />
        <button className="mp-btn primary" type="button" onClick={onNext}>
          Next: Savings <ArrowRight width={16} height={16} />
        </button>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------
   STEP 2 — SAVINGS
---------------------------------------------------------------------- */
function StepSavings({ d, set, onNext, onBack }) {
  return (
    <div className="mp-step-content">
      <div className="mp-step-body">
      <h1 className="mp-h1">Build on what you have.</h1>
      <p className="mp-sub">
        Your savings today. Your contributions each year. Estimates are fine.
      </p>
      <div className="mp-grid">
        <NumField
          label="Annual household income (pre-tax)"
          prefix="$"
          value={d.income}
          onChange={set("income")}
        />
        <NumField
          label="Current RRSP balance"
          value={d.rrspBalance}
          onChange={set("rrspBalance")}
        />
        <NumField
          label="RRSP contribution / year"
          value={d.rrspContribution}
          onChange={set("rrspContribution")}
        />
        <NumField
          label="Current TFSA balance"
          value={d.tfsaBalance}
          onChange={set("tfsaBalance")}
        />
        <NumField
          label="TFSA contribution / year"
          value={d.tfsaContribution}
          onChange={set("tfsaContribution")}
        />
      </div>
      </div>
      <div className="mp-nav">
        <button className="mp-btn ghost" type="button" onClick={onBack}>
          <ArrowLeft width={16} height={16} /> Back
        </button>
        <button className="mp-btn primary" type="button" onClick={onNext}>
          Next: Goals <ArrowRight width={16} height={16} />
        </button>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------
   STEP 3 — RETIREMENT GOALS
---------------------------------------------------------------------- */
function StepGoals({ d, set, onNext, onBack }) {
  return (
    <div className="mp-step-content">
      <div className="mp-step-body">
      <h1 className="mp-h1">What matters next?</h1>
      <p className="mp-sub">
        Picture your everyday life. Give it a yearly budget.
      </p>
      <div className="mp-grid">
        <NumField
          label="Desired after-tax spending / year"
          value={d.desiredSpending}
          onChange={set("desiredSpending")}
        />
        <NumField
          label="Remaining mortgage balance"
          value={d.mortgageBalance}
          onChange={set("mortgageBalance")}
        />
        <NumField
          label="Other outstanding debt"
          value={d.otherDebt}
          onChange={set("otherDebt")}
        />
      </div>
      </div>
      <div className="mp-nav">
        <button className="mp-btn ghost" type="button" onClick={onBack}>
          <ArrowLeft width={16} height={16} /> Back
        </button>
        <button className="mp-btn primary" type="button" onClick={onNext}>
          Next: Protection <ArrowRight width={16} height={16} />
        </button>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------
   STEP 4 — PROTECTION
---------------------------------------------------------------------- */
function StepProtection({ d, set, onNext, onBack }) {
  return (
    <div className="mp-step-content">
      <div className="mp-step-body">
      <h1 className="mp-h1">Look after what matters.</h1>
      <p className="mp-sub">
        Add your current coverage to see where there may be gaps.
      </p>
      <div className="mp-grid">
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
      </div>
      </div>
      <div className="mp-nav">
        <button className="mp-btn ghost" type="button" onClick={onBack}>
          <ArrowLeft width={16} height={16} /> Back
        </button>
        <button className="mp-btn primary" type="button" onClick={onNext}>
          See my results <ArrowRight width={16} height={16} />
        </button>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------
   RESULTS
---------------------------------------------------------------------- */
function Results({ d, set, results, onBack, showAssumptions, setShowAssumptions }) {
  const { chartData, depletionAge, sustainableSpend, rrspRoom, insurance } =
    results;
  const sustainable = depletionAge === null;
  const [sent, setSent] = useState(false);
  const [leadStatus, setLeadStatus] = useState('');

  return (
    <div className="mp-step-content">
      <div className="mp-step-body">
      <h1 className="mp-h1">Your future, in perspective.</h1>
      <p className="mp-sub">
        A projection based on your answers. A place to start.
      </p>

      <div className="mp-verdict">
        {sustainable ? (
          <>
            <div style={{ fontSize: 13, color: "#727b75" }}>
              At {fmt0(d.desiredSpending)}/year after tax, your plan
            </div>
            <div className="mp-verdict-number">lasts to age 95</div>
            <div style={{ fontSize: 14, color: "#727b75" }}>
              Projected under the assumptions below.
            </div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 13, color: "#727b75" }}>
              At {fmt0(d.desiredSpending)}/year after tax, your portfolio is
              projected to run out around
            </div>
            <div className="mp-verdict-number">age {depletionAge}</div>
            <div style={{ fontSize: 14, color: "#727b75" }}>
              An estimated inflation-adjusted budget of{" "}
              <strong style={{ color: "#5b708b" }}>
                {fmt0(sustainableSpend)}
              </strong>{" "}
              per year is projected to last to age 95.
            </div>
          </>
        )}
      </div>

      <DottedProjection
        data={chartData}
        retirementAge={Math.min(95, Math.max((Number(d.age) || 18) + 1, Number(d.retirementAge) || 65))}
        spending={Number(d.desiredSpending) || 0}
        sustainableSpend={sustainableSpend}
      />

      <div className="mp-section-title">Your savings</div>
      <div className="mp-cards">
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
        <div className="mp-card">
          <div className="mp-card-label">Projected at retirement</div>
          <div className="mp-card-value">
            {fmtCompact(results.retirementBalance || 0)}
          </div>
          <div className="mp-card-note">
            RRSP + TFSA at age {d.retirementAge}, in future dollars.
          </div>
        </div>
      </div>

      <div className="mp-section-title">Protection gaps</div>
      <div className="mp-cards">
        <div className="mp-card">
          <div className="mp-card-label">Term life shortfall</div>
          <div className="mp-card-value">{fmt0(insurance.lifeGap)}</div>
          <div className="mp-card-note">
            ~{insurance.yearsToCover} years of income and debt, less assets and coverage.
          </div>
        </div>
        <div className="mp-card">
          <div className="mp-card-label">Disability shortfall</div>
          <div className="mp-card-value">
            {fmt0(insurance.disabilityGap)}
            <span style={{ fontSize: 14, color: "#8A93A0" }}>/mo</span>
          </div>
          <div className="mp-card-note">
            65% of pre-tax income, less current coverage.
          </div>
        </div>
        <div className="mp-card">
          <div className="mp-card-label">Critical illness shortfall</div>
          <div className="mp-card-value">{fmt0(insurance.ciGap)}</div>
          <div className="mp-card-note">
            One year of after-tax income, less current coverage.
          </div>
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

      <div className="mp-assumptions">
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
      </div>

      <LeadCapture d={d} set={set} sent={sent} status={leadStatus} />
      </div>
      <div className="mp-nav">
        <button className="mp-btn ghost" type="button" onClick={onBack}>
          <ArrowLeft width={16} height={16} /> Edit my answers
        </button>
        {!sent ? (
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
