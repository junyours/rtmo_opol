// web/src/pages/Reports.jsx
import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card, CardContent } from '../components/ui/card';
import {
    Tabs,
    TabsList,
    TabsTrigger,
    TabsContent,
} from '../components/ui/tabs';
import {
    Download,
    TrendingUp,
    TrendingDown,
    Minus,
    Ticket,
    PhilippinePeso,
    AlertCircle,
    RefreshCw,
    Clock,
    CheckCircle,
    XCircle,
    BarChart3,
    Printer,
    Inbox,
    Loader2,
    Wallet,
    CreditCard,
    Banknote,
    Receipt,
    Archive,
    Scale,
    Calendar,
    X,
    Filter,
    LayoutGrid,
    List as ListIcon,
    Car,
    Users,
    ChevronLeft,
    ChevronRight,
} from 'lucide-react';
import { getReport, exportReport } from '../services/api';
import rtmoLogo from '../assets/rtmo-logo.png';

/* Small icon helper — declared FIRST so it's available everywhere below */
const AlertTriangleIcon = (props) => (
    <svg
        {...props}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
    >
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
    </svg>
);

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

const COLORS = {
    navy: '#16233F',
    red: '#C8202F',
    green: '#1E8449',
    amber: '#F0B429',
    amberDark: '#92600A',
    orange: '#C2541F',
    slate: '#64748B',
    ink: '#1F2937',
    line: '#E9ECF2',
    compare: '#3B5170',
};

const STATUS_META = {
    issued: {
        label: 'Issued',
        color: COLORS.amberDark,
        tint: '#FBF1DC',
        chip: 'bg-[#FBF1DC] text-[#92600A]',
        Icon: Clock,
    },
    paid: {
        label: 'Paid',
        color: COLORS.green,
        tint: '#E5F2EA',
        chip: 'bg-[#E5F2EA] text-[#1E8449]',
        Icon: CheckCircle,
    },
    // "Dismissed" is gone. Archived is now the only non-active bucket,
    // and it reads `archived_tickets` from the backend (the is_archived flag).
    archived: {
        label: 'Archived',
        color: COLORS.red,
        tint: '#FBE7E9',
        chip: 'bg-[#FBE7E9] text-[#C8202F]',
        Icon: Archive,
    },
};

const PAYMENT_METHOD_META = {
    cash: { label: 'Cash', color: COLORS.green, bg: '#E5F2EA', Icon: Banknote },
};

const PERIODS = [
    { key: 'daily', label: 'Daily' },
    { key: 'weekly', label: 'Weekly' },
    { key: 'monthly', label: 'Monthly' },
    { key: 'yearly', label: 'Yearly' },
    { key: 'custom', label: 'Custom' },
];

const SCREEN_PER_PAGE = 5;
/* Mutable on purpose: expanded to "all rows" while printing (see beforeprint handler) */
let ITEMS_PER_PAGE = SCREEN_PER_PAGE;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const MONTH_SHORT = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const toISODate = (d) => {
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const toISOMonth = (d) => {
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

const toISODateForWeekInput = (d) => {
    const target = new Date(
        Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()),
    );
    const dayNum = target.getUTCDay() || 7;
    target.setUTCDate(target.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((target - yearStart) / 86400000 + 1) / 7);
    const pad = (n) => String(n).padStart(2, '0');
    return `${target.getUTCFullYear()}-W${pad(weekNo)}`;
};

const daysAgoISO = (n) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return toISODate(d);
};

const toNumber = (value) => {
    const num = parseFloat(value);
    return Number.isFinite(num) ? num : 0;
};

const formatCurrency = (amount) =>
    `₱${toNumber(amount).toLocaleString('en-PH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const formatCompactCurrency = (amount) => {
    const num = toNumber(amount);
    if (Math.abs(num) >= 1_000_000)
        return `₱${(num / 1_000_000).toFixed(1)}M`;
    if (Math.abs(num) >= 1_000) return `₱${(num / 1_000).toFixed(1)}K`;
    return `₱${num.toFixed(0)}`;
};

const formatLongDate = (isoDate) => {
    if (!isoDate) return '—';
    try {
        const d = new Date(isoDate + 'T00:00:00');
        return d.toLocaleDateString('en-PH', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        });
    } catch {
        return isoDate;
    }
};

const formatShortDate = (isoDate) => {
    if (!isoDate) return '—';
    try {
        const d = new Date(isoDate + 'T00:00:00');
        return d.toLocaleDateString('en-PH', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    } catch {
        return isoDate;
    }
};

const getTotalFineFromTicket = (ticket) => {
    if (!ticket) return 0;
    if (Array.isArray(ticket.violations) && ticket.violations.length > 0) {
        return ticket.violations.reduce(
            (sum, v) => sum + toNumber(v?.fine_amount),
            0,
        );
    }
    return toNumber(ticket.total_fine);
};

const getInitials = (name) =>
    String(name || '')
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join('') || '?';

const readApiError = (error) =>
    error?.response?.data?.message ||
    error?.message ||
    'Something went wrong while loading this report.';

/* Count-up animation */
function useCountUp(target, ms = 900) {
    const [v, setV] = useState(0);
    useEffect(() => {
        if (
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        ) {
            setV(target);
            return;
        }
        let raf;
        let t0;
        const tick = (t) => {
            t0 ??= t;
            const p = Math.min((t - t0) / ms, 1);
            setV(target * (1 - Math.pow(1 - p, 3)));
            if (p < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [target, ms]);
    return v;
}

const AnimatedValue = ({
    value,
    prefix = '',
    suffix = '',
    integer = true,
}) => {
    const raw = toNumber(value);
    const v = useCountUp(raw);
    const display = integer
        ? Math.round(v).toLocaleString()
        : (Math.round(v * 10) / 10).toLocaleString();
    return (
        <>
            {prefix}
            {display}
            {suffix}
        </>
    );
};

/* ------------------------------------------------------------------ */
/* MiniPager                                                           */
/* ------------------------------------------------------------------ */

const MiniPager = ({
    page,
    onPageChange,
    total,
    perPage = ITEMS_PER_PAGE,
    label = 'items',
}) => {
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    if (total <= perPage) {
        return (
            <p className="text-xs text-[#94A3B8] mt-3">
                Showing{' '}
                <span className="font-medium text-[#64748B]">{total}</span>{' '}
                {total === 1 ? label.replace(/s$/, '') : label}
            </p>
        );
    }

    const from = (page - 1) * perPage + 1;
    const to = Math.min(page * perPage, total);

    return (
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-dashed border-[#CBD5E1] pt-3">
            <p className="text-xs text-[#94A3B8] tabular-nums">
                Showing{' '}
                <span className="font-medium text-[#64748B]">
                    {from}–{to}
                </span>{' '}
                of <span className="font-medium text-[#64748B]">{total}</span>{' '}
                {label}
            </p>
            <div className="flex items-center gap-1">
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onPageChange(page - 1)}
                    disabled={page <= 1}
                    className="h-7 w-7 p-0 rounded-full border-[#16233F]/20 text-[#16233F] hover:bg-[#16233F] hover:text-white disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-[#16233F]"
                    title="Previous"
                >
                    <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
                <span className="text-xs font-medium text-[#16233F] tabular-nums px-1">
                    {page} / {totalPages}
                </span>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onPageChange(page + 1)}
                    disabled={page >= totalPages}
                    className="h-7 w-7 p-0 rounded-full border-[#16233F]/20 text-[#16233F] hover:bg-[#16233F] hover:text-white disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-[#16233F]"
                    title="Next"
                >
                    <ChevronRight className="w-3.5 h-3.5" />
                </Button>
            </div>
        </div>
    );
};

/* ------------------------------------------------------------------ */
/* Small UI primitives                                                 */
/* ------------------------------------------------------------------ */

const Chip = ({ label, onClear }) => (
    <span className="inline-flex items-center gap-1 bg-[#E9ECF2] text-[#16233F] px-2.5 py-1 rounded-md text-xs">
        {label}
        <button onClick={onClear} className="hover:text-[#C8202F]">
            <X className="w-3 h-3" />
        </button>
    </span>
);

const FieldLabel = ({ icon: I, children }) => (
    <label className="text-xs font-semibold text-[#16233F] mb-1.5 flex items-center gap-1.5">
        {I && <I className="w-3.5 h-3.5 text-[#92600A]" />}
        {children}
    </label>
);

const ViewToggle = ({ view, setView }) => (
    <div
        className="no-print ml-auto flex bg-[#E9ECF2] rounded-full p-1 text-xs"
        role="group"
        aria-label="Choose layout"
    >
        {[['list', 'List', ListIcon], ['cards', 'Cards', LayoutGrid]].map(
            ([v, label, I]) => (
                <button
                    key={v}
                    type="button"
                    onClick={() => setView(v)}
                    aria-pressed={view === v}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full transition-all ${view === v
                        ? 'bg-[#16233F] text-white'
                        : 'text-[#64748B] hover:text-[#16233F]'
                        }`}
                >
                    <I className="w-3.5 h-3.5" />
                    {label}
                </button>
            ),
        )}
    </div>
);

/* One switch for every list/card section on the page */
const GlobalViewToggle = ({ views, onChange }) => {
    const current = views.every((v) => v === views[0]) ? views[0] : null; // null = mixed
    return (
        <div
            className="no-print flex items-center gap-2"
            role="group"
            aria-label="Switch all sections between list and cards"
        >
            <span className="hidden text-[11px] font-medium uppercase tracking-[0.14em] text-[#64748B] sm:inline">
                All sections
            </span>
            <div className="flex rounded-full bg-[#E9ECF2] p-1 text-xs">
                {[['list', 'List', ListIcon], ['cards', 'Cards', LayoutGrid]].map(([v, label, I]) => (
                    <button
                        key={v}
                        type="button"
                        onClick={() => onChange(v)}
                        aria-pressed={current === v}
                        title={`Show every section as ${label.toLowerCase()}`}
                        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 transition-all ${current === v
                            ? 'bg-[#16233F] text-white'
                            : 'text-[#64748B] hover:text-[#16233F]'
                            }`}
                    >
                        <I className="h-3.5 w-3.5" />
                        {label}
                    </button>
                ))}
            </div>
        </div>
    );
};

const DeltaBadge = ({ delta }) => {
    if (!delta) return null;

    const { direction, percent, change } = delta;
    const colorMap = { up: COLORS.green, down: COLORS.red, flat: COLORS.slate };
    const bgMap = { up: '#E5F2EA', down: '#FBE7E9', flat: '#F1F5F9' };
    const Icon =
        direction === 'up'
            ? TrendingUp
            : direction === 'down'
                ? TrendingDown
                : Minus;
    const color = colorMap[direction] || COLORS.slate;
    const bg = bgMap[direction] || '#F1F5F9';

    const sign = direction === 'up' ? '+' : direction === 'down' ? '' : '';
    const label = `${sign}${percent.toFixed(1)}%`;

    return (
        <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium print-pill"
            style={{ backgroundColor: bg, color }}
            title={`Change: ${change >= 0 ? '+' : ''}${change}`}
        >
            <Icon className="w-3 h-3" />
            {label}
        </span>
    );
};

/* ------------------------------------------------------------------ */
/* Print styles / header / footer                                      */
/* ------------------------------------------------------------------ */

const makeRefNo = (periodLabel, dateRange) =>
    `RTMO-${String(periodLabel || 'R').charAt(0).toUpperCase()}-${String(
        dateRange?.start || '',
    ).replace(/-/g, '')}`;

const PrintStyles = ({ refNo = 'RTMO-R' }) => (
    <style>{`
    .print-report { counter-reset: formpart; }

    @media print {
      .form-part::before { counter-increment: formpart; content: "PART " counter(formpart); }
      .print-report .form-dark, .print-report .form-dark * { color: #ffffff !important; }
      .print-report .print-note {
        font-size: 9.5px !important; line-height: 1.5 !important; color: #334155 !important;
        margin: 0 0 8px !important; text-align: justify;
      }
      @page {
        size: A4 portrait;
        margin: 12mm 11mm 20mm 11mm;
        @bottom-left {
          content: "FORM RTMO-R1  ·  Ref. ${refNo}";
          font: 7px Arial, Helvetica, sans-serif; color: #475569;
          border-top: 1.5px solid #16233F; padding-top: 4px; vertical-align: top;
        }
        @bottom-center {
          content: "Confidential — for official use only";
          font: 7px Arial, Helvetica, sans-serif; color: #475569;
          border-top: 1.5px solid #16233F; padding-top: 4px; vertical-align: top;
        }
        @bottom-right {
          content: "Page " counter(page) " of " counter(pages);
          font: 7px Arial, Helvetica, sans-serif; color: #475569;
          border-top: 1.5px solid #16233F; padding-top: 4px; vertical-align: top;
        }
      }

      html, body {
        background: #ffffff !important;
        color: #111827 !important;
        font-family: 'Inter', 'Helvetica Neue', Helvetica, Arial, sans-serif !important;
        font-size: 10px !important;
        line-height: 1.4 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }

      .no-print, nav, aside, header[role="banner"], .print\\:hidden { display: none !important; }
      .print-only { display: block !important; }

      /* Print the document, not the app shell: remove scroll containers & fixed heights */
      html, body, #root { height: auto !important; min-height: 0 !important; overflow: visible !important; }
      *:has(.print-report) {
        display: block !important; position: static !important;
        height: auto !important; min-height: 0 !important; max-height: none !important;
        width: auto !important; max-width: none !important;
        overflow: visible !important; margin: 0 !important; padding: 0 !important;
        transform: none !important;
      }
      * { scrollbar-width: none !important; }
      *::-webkit-scrollbar { display: none !important; }
      .print-report .overflow-x-auto, .print-report .overflow-auto, .print-report .overflow-y-auto {
        overflow: visible !important; margin-left: 0 !important; margin-right: 0 !important;
        padding-left: 0 !important; padding-right: 0 !important;
      }
      .print-report, .print-report * { font-family: Arial, Helvetica, sans-serif !important; }
      .print-report table { min-width: 0 !important; }

      .print-report, .print-report * {
        box-shadow: none !important;
        text-shadow: none !important;
        border-radius: 0 !important;
        background-image: none !important;
      }

      /* Each card is a boxed form part */
      .print-report .print-card {
        border: 1px solid #16233F !important;
        background: #ffffff !important;
        page-break-inside: avoid;
        break-inside: avoid;
        margin-bottom: 8px !important;
        padding: 0 8px 8px !important;
      }

      .print-report .form-bar {
        background: #E4E9F1 !important;
        border: 0 !important;
        border-bottom: 1px solid #16233F !important;
        margin: 0 -8px 8px !important;
        padding: 4px 8px !important;
      }
      .print-report h1, .print-report h2, .print-report h3 { page-break-after: avoid; break-after: avoid; }
      .print-report h2 {
        font-size: 9.5px !important;
        letter-spacing: 1.4px !important;
        text-transform: uppercase !important;
        color: #16233F !important;
      }
      .print-report h2 svg { display: none !important; }

      .print-report table { width: 100% !important; border-collapse: collapse !important; font-size: 9.5px !important; }
      .print-report table thead { display: table-header-group; }
      .print-report table th, .print-report table td {
        border: 1px solid #16233F !important;
        padding: 4px 6px !important;
        color: #111827 !important;
      }
      .print-report table th {
        background: #E4E9F1 !important;
        color: #16233F !important;
        font-weight: 700 !important;
        font-size: 8px !important;
        letter-spacing: 0.8px !important;
        text-transform: uppercase !important;
        text-align: left !important;
      }

      .print-report, .print-report p, .print-report span, .print-report div,
      .print-report li, .print-report h1, .print-report h3, .print-report h4,
      .print-report strong { color: #111827 !important; }
      .print-report .form-part { color: #C8202F !important; font-weight: 700 !important; }
      .print-report .text-muted-print { color: #475569 !important; }

      .print-report .print-pill {
        border: 1px solid #16233F !important;
        background: #ffffff !important;
        color: #111827 !important;
      }
      .print-report .print-bar { display: none !important; }
      .print-report .print-stat { border: 1px solid #16233F !important; padding: 6px 8px !important; background: #ffffff !important; }
      .print-report .print-stat-icon { display: none !important; }
      .print-report .print-stat-value { font-size: 15px !important; color: #16233F !important; }

      .print-break-before { page-break-before: always; break-before: page; }
      .print-break-after { page-break-after: always; break-after: page; }
      .print-avoid-break { page-break-inside: avoid; break-inside: avoid; }
    }

    @media screen {
      .print-only { display: none !important; }
    }
  `}</style>
);

/* Form primitives (print) */
const FORM_INK = '#16233F';
const FormField = ({ label, children, flex = 1, minHeight }) => (
    <div
        style={{
            flex,
            borderRight: `1px solid ${FORM_INK}`,
            padding: '2px 6px 4px',
            minHeight,
        }}
    >
        <div style={{ fontSize: '6.5px', letterSpacing: '1px', textTransform: 'uppercase', color: '#64748B' }}>
            {label}
        </div>
        <div style={{ fontSize: '10px', fontWeight: 600, color: FORM_INK, marginTop: '1px' }}>{children}</div>
    </div>
);
const FormRow = ({ children, last }) => (
    <div style={{ display: 'flex', borderBottom: last ? 'none' : `1px solid ${FORM_INK}` }}>{children}</div>
);
const Check = ({ on, label }) => (
    <span style={{ marginRight: '14px', fontSize: '9px', color: '#111827' }}>
        <span
            style={{
                display: 'inline-block',
                width: '9px',
                height: '9px',
                border: `1px solid ${FORM_INK}`,
                marginRight: '4px',
                verticalAlign: '-1px',
                textAlign: 'center',
                lineHeight: '8px',
                fontSize: '9px',
                fontWeight: 700,
            }}
        >
            {on ? '✕' : ''}
        </span>
        {label}
    </span>
);

const PrintHeader = ({
    periodLabel,
    dateRange,
    compareRange,
    generatedAt,
    includeArchived,
    summary = {},
}) => {
    const fmtRange = (r) =>
        r.start === r.end
            ? formatLongDate(r.start)
            : `${formatLongDate(r.start)} — ${formatLongDate(r.end)}`;
    const refNo = makeRefNo(periodLabel, dateRange);

    return (
        <div className="print-only" style={{ marginBottom: '10px' }}>
            <div style={{ border: `1.5px solid ${FORM_INK}` }}>
                {/* Title row */}
                <FormRow>
                    <div style={{ width: '74px', borderRight: `1px solid ${FORM_INK}`, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '6px' }}>
                        <img src={rtmoLogo} alt="RTMO" style={{ width: '58px', height: '58px', objectFit: 'contain' }} />
                    </div>
                    <div style={{ flex: 1, borderRight: `1px solid ${FORM_INK}`, padding: '6px 10px' }}>
                        <div style={{ fontSize: '7.5px', letterSpacing: '2.5px', textTransform: 'uppercase', color: '#64748B' }}>
                            Opol Misamis Oriental · Road Traffic Management Office
                        </div>
                        <div style={{ fontSize: '17px', fontWeight: 800, color: FORM_INK, letterSpacing: '0.5px', marginTop: '3px' }}>
                            TRAFFIC ENFORCEMENT REPORT
                        </div>
                        <div style={{ fontSize: '9px', color: '#475569' }}>Violations, enforcement &amp; collections summary</div>
                    </div>
                    <div style={{ width: '128px', padding: '6px 8px' }}>
                        <div style={{ fontSize: '6.5px', letterSpacing: '1px', textTransform: 'uppercase', color: '#64748B' }}>Form No.</div>
                        <div style={{ fontSize: '13px', fontWeight: 800, color: '#C8202F' }}>RTMO-R1</div>
                        <div style={{ fontSize: '6.5px', letterSpacing: '1px', textTransform: 'uppercase', color: '#64748B', marginTop: '4px' }}>Reference No.</div>
                        <div style={{ fontSize: '9.5px', fontWeight: 700, color: FORM_INK }}>{refNo}</div>
                    </div>
                </FormRow>

                {/* Identification fields */}
                <div className="form-dark" style={{ background: FORM_INK, color: '#fff', fontSize: '7.5px', letterSpacing: '2px', padding: '2px 8px', borderTop: `1px solid ${FORM_INK}` }}>
                    <span style={{ color: '#fff' }}>REPORT IDENTIFICATION</span>
                </div>
                <FormRow>
                    <FormField label="1. Report type" flex={1}>{periodLabel}</FormField>
                    <FormField label="2. Coverage period" flex={2.4}>{fmtRange(dateRange)}</FormField>
                    <FormField label="3. Date generated" flex={1.4}>
                        {generatedAt.toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}
                    </FormField>
                </FormRow>
                <FormRow>
                    <FormField label="4. Compared against" flex={2.4}>
                        {compareRange ? fmtRange(compareRange) : 'N/A'}
                    </FormField>
                    <FormField label="5. Classification" flex={1.4}>Confidential</FormField>
                    <div style={{ flex: 2, padding: '2px 6px 4px' }}>
                        <div style={{ fontSize: '6.5px', letterSpacing: '1px', textTransform: 'uppercase', color: '#64748B' }}>6. Options</div>
                        <div style={{ marginTop: '2px' }}>
                            <Check on={includeArchived} label="Archived included" />
                            <Check on={!!compareRange} label="Comparison" />
                        </div>
                    </div>
                </FormRow>

                {/* Key figures */}
                <div className="form-dark" style={{ background: FORM_INK, color: '#fff', fontSize: '7.5px', letterSpacing: '2px', padding: '2px 8px', borderTop: `1px solid ${FORM_INK}` }}>
                    <span style={{ color: '#fff' }}>SUMMARY OF FIGURES</span>
                </div>
                <FormRow last>
                    <FormField label="7. Total violations">{summary.total_tickets || 0}</FormField>
                    <FormField label="8. Resolved (paid)">{summary.paid_tickets || 0}</FormField>
                    <FormField label="9. Active (issued)">{summary.issued_tickets || 0}</FormField>
                    <FormField label="10. Archived">{summary.archived_tickets || 0}</FormField>
                    <div style={{ flex: 1, padding: '2px 6px 4px' }}>
                        <div style={{ fontSize: '6.5px', letterSpacing: '1px', textTransform: 'uppercase', color: '#64748B' }}>11. Collection rate</div>
                        <div style={{ fontSize: '10px', fontWeight: 600, color: FORM_INK, marginTop: '1px' }}>{summary.collection_rate || 0}%</div>
                    </div>
                </FormRow>
            </div>
        </div>
    );
};

const FormBar = ({ children }) => (
    <div className="form-dark" style={{ background: FORM_INK, fontSize: '7.5px', letterSpacing: '2px', padding: '3px 8px' }}>
        {children}
    </div>
);

const maxBy = (rows, key) =>
    rows.reduce((best, r) => (toNumber(r?.[key]) > toNumber(best?.[key]) ? r : best), rows[0]);

/* Printed report only: overview paragraph + auto-written key findings */
const PrintNarrative = ({
    periodLabel, dateRange, rangeDays, summary, chartStats, payments,
    violations, violators, enforcers, compare, includeArchived, generatedAt,
}) => {
    const n = toNumber;
    const total = n(summary.total_tickets);
    const pct = (v) => (total > 0 ? Math.round((n(v) / total) * 100) : 0);
    const range =
        dateRange.start === dateRange.end
            ? formatLongDate(dateRange.start)
            : `${formatLongDate(dateRange.start)} to ${formatLongDate(dateRange.end)}`;

    const findings = [
        `A total of ${total} violation ticket(s) were issued during the period, an average of ${chartStats.avg.toFixed(1)} per day over ${rangeDays} day(s).`,
        `${n(summary.paid_tickets)} ticket(s) (${pct(summary.paid_tickets)}%) have been paid, ${n(summary.issued_tickets)} remain issued and awaiting settlement, and ${n(summary.archived_tickets)} were archived.`,
        `Fines issued amounted to ${formatCurrency(n(summary.total_fines))}. The collection rate reported by the system for the period is ${n(summary.collection_rate)}%.`,
    ];
    if (payments)
        findings.push(
            `Net collections totaled ${formatCurrency(n(payments.net_collected))} from ${n(payments.payments_count)} payment(s) covering ${n(payments.unique_tickets)} ticket(s), with an average payment of ${formatCurrency(n(payments.average_payment))}.`,
        );
    if (chartStats.peakCount > 0)
        findings.push(`The busiest day was ${formatLongDate(chartStats.peakDate)}, with ${chartStats.peakCount} ticket(s) issued.`);
    if (violations.length) {
        const v = maxBy(violations, 'count');
        findings.push(`The most frequently recorded violation was "${v.violation_name}", with ${n(v.count)} occurrence(s) and total fines of ${formatCurrency(n(v.total_fine))}.`);
    }
    if (violators.length) {
        const v = maxBy(violators, 'tickets_count');
        findings.push(`${[v.firstname, v.lastname].filter(Boolean).join(' ') || 'The top violator'}${v.license ? ` (license ${v.license})` : ''} recorded the most tickets in the period, with ${n(v.tickets_count)}.`);
    }
    if (enforcers.length) {
        const v = maxBy(enforcers, 'tickets_count');
        findings.push(`${v.name} issued the most tickets among enforcers, with ${n(v.tickets_count)}.`);
    }
    if (compare?.summary) {
        const a = total;
        const b = n(compare.summary.total_tickets);
        const diff = a - b;
        const change = b > 0 ? ` (${Math.abs((diff / b) * 100).toFixed(1)}%)` : '';
        findings.push(
            diff === 0
                ? `Ticket volume was unchanged compared with the comparison range (${b} ticket(s)).`
                : `Ticket volume ${diff > 0 ? 'rose' : 'fell'} by ${Math.abs(diff)}${change} compared with the comparison range (${b} ticket(s)).`,
        );
    }

    const para = { fontSize: '9.5px', lineHeight: 1.55, color: '#1F2937', textAlign: 'justify', margin: 0 };
    return (
        <div className="print-only" style={{ border: `1.5px solid ${FORM_INK}`, marginBottom: '10px' }}>
            <FormBar><span>REPORT OVERVIEW</span></FormBar>
            <div style={{ padding: '7px 9px', borderBottom: `1px solid ${FORM_INK}` }}>
                <p style={para}>
                    This {String(periodLabel).toLowerCase()} presents the traffic violations recorded, the enforcement
                    activity and the fines collected by the Road Traffic Management Office (RTMO) of the City
                    of Opol for the period {range} ({rangeDays} day(s)).
                    {includeArchived ? ' Archived records are included in the figures.' : ''} It was generated from the
                    RTMO Command Center records on{' '}
                    {generatedAt.toLocaleString('en-PH', { dateStyle: 'long', timeStyle: 'short' })} and is intended
                    for official monitoring, planning and accountability.
                </p>
            </div>
            <FormBar><span>KEY FINDINGS</span></FormBar>
            <ol style={{ margin: 0, padding: '7px 9px 7px 26px' }}>
                {findings.map((f, i) => (
                    <li key={i} style={{ ...para, marginBottom: '3px' }}>{f}</li>
                ))}
            </ol>
        </div>
    );
};

/* Printed report only: definitions, basis of preparation, remarks box */
const PrintNotes = ({ generatedAt, includeArchived }) => {
    const defs = [
        ['Issued', 'A ticket that has been recorded and is awaiting payment or action.'],
        ['Paid', 'A ticket that has been settled through a recorded payment.'],
        ['Archived', 'A ticket that has been moved to the archive; it no longer appears in active totals.'],
        ['Collection rate', 'The share of tickets settled in the period, as computed by the system.'],
        ['Net collected', 'Total payments received less any refunds.'],
        ['Peak day', 'The day in the period with the highest number of tickets issued.'],
        ['Amounts', 'All amounts are in Philippine Peso (₱).'],
    ];
    const small = { fontSize: '9px', lineHeight: 1.5, color: '#1F2937', margin: 0, textAlign: 'justify' };
    return (
        <div className="print-only print-avoid-break" style={{ marginTop: '14px', border: `1.5px solid ${FORM_INK}` }}>
            <FormBar><span>NOTES AND DEFINITIONS</span></FormBar>
            <div style={{ display: 'flex', flexWrap: 'wrap', padding: '6px 9px', gap: '3px 18px' }}>
                {defs.map(([t, d]) => (
                    <p key={t} style={{ ...small, flex: '1 1 45%' }}>
                        <strong>{t}.</strong> {d}
                    </p>
                ))}
            </div>
            <FormBar><span>BASIS OF PREPARATION</span></FormBar>
            <div style={{ padding: '6px 9px' }}>
                <p style={small}>
                    Figures reflect the records held in the RTMO Command Center as of{' '}
                    {generatedAt.toLocaleString('en-PH', { dateStyle: 'long', timeStyle: 'short' })}
                    {includeArchived ? ', including archived records' : ', excluding archived records'}. Payments,
                    cancellations or corrections recorded after this time are not reflected. Percentages are rounded and
                    may not add up to exactly 100%. This document is confidential and for official use only; it should
                    not be reproduced or shared without the approval of the issuing office.
                </p>
            </div>
            <FormBar><span>REMARKS / RECOMMENDATIONS</span></FormBar>
            <div style={{ padding: '4px 9px 8px' }}>
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} style={{ height: '19px', borderBottom: '1px solid #94A3B8' }} />
                ))}
            </div>
        </div>
    );
};

const PrintEndFooter = ({ refNo, generatedAt }) => (
    <div className="print-only print-avoid-break" style={{ marginTop: '12px', borderTop: `2px solid ${FORM_INK}`, paddingTop: '6px' }}>
        <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
            <img src={rtmoLogo} alt="" style={{ width: '30px', height: '30px', objectFit: 'contain' }} />
            <div style={{ flex: 1 }}>
                <div style={{ fontSize: '9px', fontWeight: 700, color: FORM_INK, letterSpacing: '0.4px' }}>
                    Road Traffic Management Office · Opol Misamis Oriental
                </div>
                <div style={{ fontSize: '8px', color: '#475569', lineHeight: 1.5, marginTop: '2px' }}>
                    This report was generated by the RTMO Command Center and is valid only as an unaltered, complete
                    document. For questions or corrections, please contact the issuing office and quote the reference
                    number below.
                </div>
            </div>
            <div style={{ textAlign: 'right', fontSize: '8px', color: '#475569', lineHeight: 1.5 }}>
                <div>Ref. No. <strong style={{ color: FORM_INK }}>{refNo}</strong></div>
                <div>Form RTMO-R1</div>
                <div>{generatedAt.toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}</div>
            </div>
        </div>
        <div style={{ marginTop: '8px', textAlign: 'center', fontSize: '7.5px', letterSpacing: '3px', textTransform: 'uppercase', color: '#64748B' }}>
            — End of report —
        </div>
    </div>
);

const PrintSignatures = () => (
    <div className="print-only print-avoid-break" style={{ marginTop: '14px', border: `1.5px solid ${FORM_INK}` }}>
        <div className="form-dark" style={{ background: FORM_INK, fontSize: '7.5px', letterSpacing: '2px', padding: '2px 8px' }}>
            <span style={{ color: '#fff' }}>CERTIFICATION</span>
        </div>
        <FormRow>
            {['Prepared by', 'Reviewed by', 'Approved by'].map((r, i) => (
                <FormField key={r} label={`${i + 1}. ${r} — name, signature &amp; date`} minHeight="46px">
                    &nbsp;
                </FormField>
            ))}
        </FormRow>
        <FormRow last>
            <FormField label="Date received" flex={1}>&nbsp;</FormField>
            <FormField label="Control no." flex={1}>&nbsp;</FormField>
            <div style={{ flex: 1, padding: '2px 6px 4px', fontSize: '7px', letterSpacing: '1px', textTransform: 'uppercase', color: '#64748B' }}>
                For official use only
            </div>
        </FormRow>
    </div>
);

/* Footer + page numbers are drawn by the @page margin boxes in PrintStyles */
const PrintFooter = () => null;

/* ------------------------------------------------------------------ */
/* Report-specific components                                          */
/* ------------------------------------------------------------------ */

const EmptyState = ({ message, hint }) => (
    <div className="flex flex-col items-center justify-center py-10 text-center">
        <Inbox className="mb-3 h-8 w-8 text-[#CBD5E1]" aria-hidden="true" />
        <p className="text-sm text-[#64748B]">{message}</p>
        {hint && <p className="mt-1 text-xs text-[#94A3B8]">{hint}</p>}
    </div>
);

const ErrorState = ({ message, onRetry }) => (
    <Card className="border-[#C8202F]/30 bg-[#FBE7E9]/40">
        <CardContent className="flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
                <AlertCircle
                    className="mt-0.5 h-5 w-5 shrink-0 text-[#C8202F]"
                    aria-hidden="true"
                />
                <div>
                    <p className="font-medium text-[#C8202F]">
                        Report didn’t load
                    </p>
                    <p className="text-sm text-[#7F1D1D]/80">{message}</p>
                </div>
            </div>
            <Button
                onClick={onRetry}
                variant="outline"
                className="shrink-0 border-[#C8202F]/30 text-[#C8202F] hover:bg-[#FBE7E9]"
            >
                <RefreshCw className="mr-2 h-4 w-4" />
                Try again
            </Button>
        </CardContent>
    </Card>
);

const SkeletonBlock = ({ className = '' }) => (
    <div className={`animate-pulse rounded bg-[#E9ECF2] ${className}`} />
);

const ReportSkeleton = () => (
    <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-0 rounded-xl border border-[#E3E7EE] overflow-hidden">
            {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                    key={i}
                    className="p-5 border-r border-b border-dashed border-[#CBD5E1]"
                >
                    <SkeletonBlock className="h-4 w-16 mb-3" />
                    <SkeletonBlock className="h-8 w-20" />
                </div>
            ))}
        </div>
        <Card className="border-[#E3E7EE]">
            <CardContent className="p-6">
                <SkeletonBlock className="h-5 w-40" />
                <SkeletonBlock className="mt-4 h-64 w-full" />
            </CardContent>
        </Card>
    </div>
);

const SectionHeader = ({ icon: Icon, color, children, action, note }) => (
    <>
        <div className="form-bar flex items-center justify-between gap-3 mb-5 px-3 py-2 bg-[#16233F]">
            <h2 className="flex items-center gap-3 text-[13px] font-['Oswald'] font-medium uppercase tracking-[0.14em] text-white">
                <span className="form-part hidden print:inline text-[11px] font-semibold tracking-[0.18em] text-[#F0B429]" />
                {Icon && <Icon className="w-4 h-4 text-white/80" />}
                {children}
            </h2>
            {action}
        </div>
        {note && <p className="print-only print-note">{note}</p>}
    </>
);

const RankedRow = ({ rank, primary, secondary, value, share, color }) => (
    <li className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
                {rank != null && (
                    <span className="w-5 shrink-0 text-sm font-bold text-[#94A3B8]">
                        {rank}
                    </span>
                )}
                <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#1F2937]">
                        {primary}
                    </p>
                    {secondary && (
                        <p className="truncate text-xs text-[#64748B]">
                            {secondary}
                        </p>
                    )}
                </div>
            </div>
            <span
                className="shrink-0 text-sm font-semibold tabular-nums"
                style={{ color }}
            >
                {value}
            </span>
        </div>
        <div className="print-bar h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
            <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{ width: `${Math.max(share, 2)}%`, backgroundColor: color }}
            />
        </div>
    </li>
);

const RankedCard = ({
    rank,
    primary,
    secondary,
    value,
    share,
    color,
    label,
}) => (
    <article className="rounded-xl bg-white border border-[#E3E7EE] overflow-hidden hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200">
        <div className="h-2" style={{ background: color }} />
        <div className="p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
                {rank != null && (
                    <span className="text-xs font-semibold text-[#94A3B8]">
                        #{rank}
                    </span>
                )}
                <span
                    className="text-sm font-semibold tabular-nums"
                    style={{ color }}
                >
                    {value}
                </span>
            </div>
            <p className="font-['Oswald'] text-base leading-tight text-[#1F2937] truncate">
                {primary}
            </p>
            {secondary && (
                <p className="text-xs text-[#64748B] mt-1 truncate">
                    {secondary}
                </p>
            )}
            {label && <p className="text-[10px] text-[#94A3B8] mt-2">{label}</p>}
            <div className="print-bar mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{
                        width: `${Math.max(share, 2)}%`,
                        backgroundColor: color,
                    }}
                />
            </div>
        </div>
    </article>
);

const PaymentMethodRow = ({ method, count, total, maxTotal }) => {
    const meta = PAYMENT_METHOD_META[method] || {
        label: method,
        color: COLORS.slate,
        bg: '#F1F5F9',
        Icon: CreditCard,
    };
    const share = maxTotal > 0 ? (total / maxTotal) * 100 : 0;
    const Icon = meta.Icon;

    return (
        <li className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                        style={{ backgroundColor: meta.bg }}
                    >
                        <Icon className="h-4 w-4" style={{ color: meta.color }} />
                    </div>
                    <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#1F2937]">
                            {meta.label}
                        </p>
                        <p className="truncate text-xs text-[#64748B]">
                            {count} {count === 1 ? 'payment' : 'payments'}
                        </p>
                    </div>
                </div>
                <span
                    className="shrink-0 text-sm font-semibold tabular-nums"
                    style={{ color: meta.color }}
                >
                    {formatCurrency(total)}
                </span>
            </div>
            <div className="print-bar h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{
                        width: `${Math.max(share, 2)}%`,
                        backgroundColor: meta.color,
                    }}
                />
            </div>
        </li>
    );
};

/* ------------------------------------------------------------------ */
/* Summary table (replaces the old stat-card strip)                    */
/* ------------------------------------------------------------------ */

const SummaryTable = ({ summary, rangeDays, focusTile, onFocus }) => {
    const total = toNumber(summary.total_tickets);
    const paid = toNumber(summary.paid_tickets);
    const issued = toNumber(summary.issued_tickets);
    const archived = toNumber(summary.archived_tickets);
    const rate = toNumber(summary.collection_rate);

    const share = (v) => (total > 0 ? Math.round((v / total) * 100) : 0);
    const avg = rangeDays > 0 ? (total / rangeDays).toFixed(1) : '0.0';

    const rows = [
        {
            key: 'total_tickets',
            icon: Ticket,
            color: COLORS.navy,
            tint: '#E9ECF2',
            label: 'Total tickets',
            value: total,
            suffix: '',
            sub: rangeDays > 0 ? `${avg} per day · ${rangeDays} day(s)` : '—',
        },
        {
            key: 'paid_tickets',
            icon: CheckCircle,
            color: COLORS.green,
            tint: '#E5F2EA',
            label: 'Paid tickets',
            value: paid,
            suffix: '',
            sub: total > 0 ? `${share(paid)}% of total` : '—',
        },
        {
            key: 'issued_tickets',
            icon: Clock,
            color: COLORS.amber,
            tint: '#FBF1DC',
            label: 'Issued / Pending',
            value: issued,
            suffix: '',
            sub: total > 0 ? `${share(issued)}% of total` : '—',
        },
        {
            key: 'archived_tickets',
            icon: Archive,
            color: COLORS.red,
            tint: '#FBE7E9',
            label: 'Archived',
            value: archived,
            suffix: '',
            sub: total > 0 ? `${share(archived)}% of total` : '—',
        },
        {
            key: 'collection_rate',
            icon: TrendingUp,
            color: COLORS.compare,
            tint: '#EEF1F5',
            label: 'Collection rate',
            value: rate,
            suffix: '%',
            sub: `${formatCurrency(summary.total_fines)} fines issued`,
        },
    ];

    return (
        <section className="bg-white rounded-xl border border-[#E3E7EE] overflow-hidden print-card">
            <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-[#E3E7EE] bg-[#F8F9FB] no-print">
                <h2 className="font-['Oswald'] font-medium text-sm uppercase tracking-[0.14em] text-[#16233F] flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#16233F]" />
                    Summary of figures
                </h2>
                <span className="text-xs text-[#64748B] tabular-nums">
                    {total.toLocaleString()} total ticket{total === 1 ? '' : 's'}
                </span>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full min-w-[640px]">
                    <thead>
                        <tr className="border-b-2 border-[#E3E7EE] bg-white">
                            <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B] w-[38%]">
                                Metric
                            </th>
                            <th className="text-right px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B]">
                                Value
                            </th>
                            <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B]">
                                Context
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((r) => {
                            const Icon = r.icon;
                            const active = focusTile === r.key;
                            return (
                                <tr
                                    key={r.key}
                                    onClick={() => onFocus(active ? null : r.key)}
                                    className={`cursor-pointer transition-colors border-b border-[#F3F4F6] last:border-0 ${active ? 'bg-[#F8F9FB]' : 'hover:bg-[#F8F9FB]'
                                        }`}
                                >
                                    <td className="px-5 py-3">
                                        <div className="flex items-center gap-3">
                                            <span
                                                className="w-1 h-8 rounded-full shrink-0"
                                                style={{ background: r.color }}
                                            />
                                            <div
                                                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                                                style={{ background: r.tint }}
                                            >
                                                <Icon className="w-4 h-4" style={{ color: r.color }} />
                                            </div>
                                            <span className="text-sm font-medium text-[#1F2937]">
                                                {r.label}
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-5 py-3 text-right">
                                        <span className="font-['Oswald'] text-2xl font-semibold tabular-nums text-[#16233F]">
                                            <AnimatedValue value={r.value} suffix={r.suffix} integer />
                                        </span>
                                    </td>
                                    <td className="px-5 py-3">
                                        <span className="text-xs text-[#64748B]">{r.sub}</span>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                    <tfoot>
                        <tr className="bg-[#16233F] text-white">
                            <td className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em]">
                                Totals
                            </td>
                            <td className="px-5 py-2.5 text-right font-['Oswald'] text-lg font-semibold tabular-nums">
                                {total.toLocaleString()}
                            </td>
                            <td className="px-5 py-2.5 text-[11px] text-[#C7CEDB]">
                                Across {rangeDays} day(s) · {formatCurrency(summary.total_fines)} fines
                            </td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        </section>
    );
};

const PaymentSummaryTable = ({ rows }) => (
    <section className="bg-white rounded-xl border border-[#E3E7EE] overflow-hidden print-card">
        <div className="no-print flex items-center gap-3 px-5 py-3 border-b border-[#E3E7EE] bg-[#F8F9FB]">
            <h2 className="font-['Oswald'] font-medium text-sm uppercase tracking-[0.14em] text-[#16233F] flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#16233F]" />
                Payment summary
            </h2>
        </div>
        <p className="print-only print-note" style={{ padding: '6px 8px 0' }}>
            Summary of payments received in the period: net collections, number of payments, average payment and refunded or voided amounts.
        </p>
        <div className="overflow-x-auto">
            <table className="w-full min-w-[480px]">
                <thead>
                    <tr className="border-b-2 border-[#E3E7EE] bg-white">
                        <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B] w-[38%]">
                            Metric
                        </th>
                        <th className="text-right px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B]" style={{ textAlign: 'right' }}>
                            Value
                        </th>
                        <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B]">
                            Context
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => (
                        <tr key={r.label} className="border-b border-[#F3F4F6] last:border-0 hover:bg-[#F8F9FB] transition-colors">
                            <td className="px-5 py-3">
                                <div className="flex items-center gap-3">
                                    <span className="w-1 h-6 rounded-full shrink-0" style={{ background: r.color }} />
                                    <span className="text-sm font-medium text-[#1F2937]">{r.label}</span>
                                </div>
                            </td>
                            <td className="px-5 py-3 text-right font-['Oswald'] text-xl font-semibold tabular-nums text-[#16233F]" style={{ textAlign: 'right' }}>
                                {r.display}
                            </td>
                            <td className="px-5 py-3 text-xs text-[#64748B]">{r.sub || '—'}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    </section>
);

const PaymentsSection = ({ paymentsSummary }) => {
    const [recentPage, setRecentPage] = useState(1);

    useEffect(() => {
        setRecentPage(1);
    }, [paymentsSummary]);

    if (!paymentsSummary) return null;

    const {
        total_collected = 0,
        refunded_total = 0,
        net_collected = 0,
        payments_count = 0,
        unique_tickets = 0,
        average_payment = 0,
        by_method = [],
        recent_payments = [],
    } = paymentsSummary;

    const maxMethodTotal = Math.max(1, ...by_method.map((m) => m.total));

    const totalRecent = recent_payments.length;
    const totalRecentPages = Math.max(
        1,
        Math.ceil(totalRecent / ITEMS_PER_PAGE),
    );
    const safePage = Math.min(recentPage, totalRecentPages);
    const recentPageItems = recent_payments.slice(
        (safePage - 1) * ITEMS_PER_PAGE,
        safePage * ITEMS_PER_PAGE,
    );

    return (
        <div className="space-y-6">
            <PaymentSummaryTable
                rows={[
                    {
                        label: 'Net Collected',
                        color: '#1E8449',
                        display: formatCurrency(net_collected),
                        sub:
                            refunded_total > 0
                                ? `Gross ${formatCurrency(total_collected)} − refunds ${formatCurrency(refunded_total)}`
                                : 'Total payments received',
                    },
                    {
                        label: 'Payments Received',
                        color: '#F0B429',
                        display: Number(payments_count).toLocaleString(),
                        sub: `${unique_tickets} unique ${unique_tickets === 1 ? 'ticket' : 'tickets'}`,
                    },
                    {
                        label: 'Average Payment',
                        color: '#3B5170',
                        display: formatCurrency(average_payment),
                        sub: 'Per payment received',
                    },
                    {
                        label: 'Refunded / Voided',
                        color: '#C8202F',
                        display: formatCurrency(refunded_total),
                        sub: refunded_total > 0 ? 'Deducted from gross collections' : 'No refunds or voids',
                    },
                ]}
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="bg-white rounded-sm border border-[#16233F]/70 p-6 shadow-[3px_3px_0_0_rgba(22,35,63,0.08)]">
                    <SectionHeader note={`Shows how payments received in the period were settled, by payment method. ${by_method.length} method(s) recorded, with net collections of ${formatCurrency(net_collected)} after refunds of ${formatCurrency(refunded_total)}.`} icon={Wallet} color={COLORS.navy}>
                        Collections by payment method
                    </SectionHeader>
                    {by_method.length > 0 ? (
                        <ul className="space-y-4">
                            {by_method.map((m) => (
                                <PaymentMethodRow
                                    key={m.method}
                                    method={m.method}
                                    count={m.count}
                                    total={m.total}
                                    maxTotal={maxMethodTotal}
                                />
                            ))}
                        </ul>
                    ) : (
                        <EmptyState
                            message="No payments collected in this period."
                            hint="Recorded receipts will appear here as staff complete them."
                        />
                    )}
                </div>

                <div className="bg-white rounded-sm border border-[#16233F]/70 p-6 shadow-[3px_3px_0_0_rgba(22,35,63,0.08)]">
                    <SectionHeader note="Lists the most recent payment transactions in the period, with the receipt and ticket reference, the violator, the payment method, the amount and the date and time of payment."
                        icon={Receipt}
                        color={COLORS.navy}
                        action={
                            totalRecent > 0 ? (
                                <span className="text-xs text-[#64748B]">
                                    {totalRecent} total
                                </span>
                            ) : null
                        }
                    >
                        Recent payments
                    </SectionHeader>
                    {totalRecent > 0 ? (
                        <>
                            <div className="-mx-2 overflow-x-auto px-2">
                                <table className="w-full min-w-[520px]">
                                    <thead className="border-b border-[#E9ECF2]">
                                        <tr>
                                            {[
                                                'Receipt #',
                                                'Ticket #',
                                                'Violator',
                                                'Method',
                                                'Amount',
                                                'Date',
                                            ].map((h) => (
                                                <th
                                                    key={h}
                                                    scope="col"
                                                    className={`py-3 font-['Inter'] text-xs font-semibold text-[#16233F] ${h === 'Amount'
                                                        ? 'text-right'
                                                        : 'text-left'
                                                        }`}
                                                >
                                                    {h}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {recentPageItems.map((p) => {
                                            const meta =
                                                PAYMENT_METHOD_META[
                                                p.payment_method
                                                ] || {};
                                            return (
                                                <tr
                                                    key={p.payment_id}
                                                    className="border-b border-[#F3F4F6] transition-colors hover:bg-[#F8F9FA]"
                                                >
                                                    <td className="py-2.5 font-mono text-xs text-[#16233F]">
                                                        {p.receipt_number || '—'}
                                                    </td>
                                                    <td className="py-2.5 font-mono text-xs text-[#64748B]">
                                                        {p.ticket_number || '—'}
                                                    </td>
                                                    <td className="py-2.5 text-sm text-[#1F2937]">
                                                        {p.violator_name || '—'}
                                                    </td>
                                                    <td className="py-2.5 text-xs capitalize text-[#64748B]">
                                                        {meta.label ||
                                                            p.payment_method}
                                                    </td>
                                                    <td className="py-2.5 text-right text-sm font-semibold text-[#1E8449] tabular-nums">
                                                        {formatCurrency(
                                                            p.amount_paid,
                                                        )}
                                                    </td>
                                                    <td className="py-2.5 text-xs text-[#64748B]">
                                                        {p.payment_date
                                                            ? new Date(
                                                                p.payment_date,
                                                            ).toLocaleString(
                                                                'en-PH',
                                                                {
                                                                    month: 'short',
                                                                    day: 'numeric',
                                                                    hour: '2-digit',
                                                                    minute: '2-digit',
                                                                },
                                                            )
                                                            : '—'}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            <MiniPager
                                page={safePage}
                                onPageChange={setRecentPage}
                                total={totalRecent}
                                label="payments"
                            />
                        </>
                    ) : (
                        <EmptyState message="No recent payments to show." />
                    )}
                </div>
            </div>
        </div>
    );
};

/* ------------------------------------------------------------------ */
/* Period / compare pickers                                            */
/* ------------------------------------------------------------------ */

const ChartStatsStrip = ({ stats }) => {
    const cells = [
        {
            label: 'Peak day',
            value: stats.peakCount > 0 ? `${stats.peakCount} tickets` : '—',
            sub: stats.peakCount > 0 ? formatShortDate(stats.peakDate) : 'No violations',
            accent: COLORS.red,
        },
        {
            label: 'Average per day',
            value: stats.avg.toFixed(1),
            sub: 'tickets',
            accent: COLORS.navy,
        },
        {
            label: 'Fines issued',
            value: formatCompactCurrency(stats.totalFines),
            sub: `${stats.totalTickets} tickets`,
            accent: COLORS.amberDark,
        },
        {
            label: 'Collected',
            value: formatCompactCurrency(stats.totalCollected),
            sub: stats.totalFines > 0 ? `${Math.round((stats.totalCollected / stats.totalFines) * 100)}% of fines issued` : 'no fines issued',
            accent: COLORS.green,
        },
    ];
    return (
        <div className="mb-5 grid grid-cols-2 border border-[#E3E7EE] md:grid-cols-4 md:divide-x divide-[#E3E7EE]">
            {cells.map((c) => (
                <div key={c.label} className="relative px-4 py-3">
                    <span className="absolute left-0 top-0 h-full w-1" style={{ background: c.accent }} />
                    <p className="text-[10px] uppercase tracking-[0.14em] text-[#64748B]">{c.label}</p>
                    <p className="mt-0.5 font-['Oswald'] text-2xl font-semibold tabular-nums text-[#16233F]">{c.value}</p>
                    <p className="text-[11px] text-[#64748B]">{c.sub}</p>
                </div>
            ))}
        </div>
    );
};

/* Plain-language description of the daily figures (replaces the old chart) */
const DailyNarrative = ({ rows, stats, rangeDays }) => {
    const n = toNumber;
    const activeDays = rows.filter((r) => n(r.tickets_count) > 0);
    const quietDays = rows.length - activeDays.length;
    const peakRow = rows.find((r) => r.date === stats.peakDate);
    const bestCollect = rows.reduce(
        (best, r) => (n(r.collected) > n(best?.collected) ? r : best),
        rows[0],
    );

    const lines = [
        `Over ${rangeDays} day(s), ${stats.totalTickets} ticket(s) were issued, an average of ${stats.avg.toFixed(1)} per day, with fines issued of ${formatCurrency(stats.totalFines)}.`,
    ];

    if (stats.peakCount > 0) {
        lines.push(
            `The busiest day was ${formatLongDate(stats.peakDate)}, with ${stats.peakCount} ticket(s) and ${formatCurrency(n(peakRow?.total_fines))} in fines issued.`,
        );
        if (quietDays > 0)
            lines.push(`${quietDays} day(s) in the period had no tickets issued.`);
    } else {
        lines.push('No tickets were issued in this period.');
    }

    if (stats.totalCollected > 0) {
        const pct =
            stats.totalFines > 0
                ? ` — ${Math.round((stats.totalCollected / stats.totalFines) * 100)}% of the fines issued`
                : '';
        lines.push(`Collections totaled ${formatCurrency(stats.totalCollected)}${pct}.`);
        lines.push(
            `The highest collection was on ${formatLongDate(bestCollect?.date)}, at ${formatCurrency(n(bestCollect?.collected))}.`,
        );
    } else {
        lines.push('No payments were collected in this period.');
    }

    const gap = stats.totalFines - stats.totalCollected;
    if (stats.totalFines > 0 && gap > 0)
        lines.push(`Fines issued exceeded collections by ${formatCurrency(gap)} during the period.`);
    else if (stats.totalFines > 0)
        lines.push('Collections matched or exceeded the fines issued during the period.');

    return (
        <ul className="mb-5 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[#1F2937] marker:text-[#16233F]">
            {lines.map((l, i) => (
                <li key={i}>{l}</li>
            ))}
        </ul>
    );
};

const DAILY_PER_PAGE = 10;

const DailyFiguresTable = ({ rows, stats }) => {
    const [page, setPage] = useState(1);
    useEffect(() => {
        setPage(1);
    }, [rows]);

    if (!rows.length) return null;
    const tooMany = rows.length > 31;
    const shown = tooMany
        ? rows.filter((r) => toNumber(r.tickets_count) > 0 || toNumber(r.collected) > 0)
        : rows;
    /* 10 per page on screen; every row while printing (ITEMS_PER_PAGE is expanded then) */
    const perPage = ITEMS_PER_PAGE > SCREEN_PER_PAGE ? ITEMS_PER_PAGE : DAILY_PER_PAGE;
    const totalPages = Math.max(1, Math.ceil(shown.length / perPage));
    const safePage = Math.min(page, totalPages);
    const pageRows = shown.slice((safePage - 1) * perPage, safePage * perPage);
    const right = { textAlign: 'right' };
    const th = 'px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B]';
    const td = 'px-3 py-2 text-sm tabular-nums';
    return (
        <div>
            {tooMany && (
                <p className="mb-2 text-xs text-[#64748B]">
                    Showing only the {shown.length} day(s) with activity, out of {rows.length}.
                </p>
            )}
            <div className="overflow-x-auto border border-[#E3E7EE]">
                <table className="w-full min-w-[480px]">
                    <thead>
                        <tr className="border-b-2 border-[#E3E7EE] bg-[#F8F9FB]">
                            <th className={`${th} text-left`}>Date</th>
                            <th className={`${th} text-right`} style={right}>Tickets</th>
                            <th className={`${th} text-right`} style={right}>Fines issued</th>
                            <th className={`${th} text-right`} style={right}>Collected</th>
                        </tr>
                    </thead>
                    <tbody>
                        {pageRows.map((r) => (
                            <tr key={r.date} className="border-b border-[#F3F4F6]">
                                <td className={`${td} text-[#1F2937]`}>{formatShortDate(r.date)}</td>
                                <td className={`${td} text-right`} style={right}>{toNumber(r.tickets_count)}</td>
                                <td className={`${td} text-right`} style={right}>{formatCurrency(toNumber(r.total_fines))}</td>
                                <td className={`${td} text-right text-[#1E8449]`} style={right}>{formatCurrency(toNumber(r.collected))}</td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr className="bg-[#F8F9FB] font-semibold">
                            <td className={`${td} text-[#16233F]`}>Total</td>
                            <td className={`${td} text-right`} style={right}>{stats.totalTickets}</td>
                            <td className={`${td} text-right`} style={right}>{formatCurrency(stats.totalFines)}</td>
                            <td className={`${td} text-right`} style={right}>{formatCurrency(stats.totalCollected)}</td>
                        </tr>
                    </tfoot>
                </table>
            </div>
            <MiniPager
                page={safePage}
                onPageChange={setPage}
                total={shown.length}
                perPage={perPage}
                label="days"
            />
        </div>
    );
};

const PeriodPicker = ({ period, value, onChange }) => {
    if (period === 'daily') {
        return (
            <Input
                type="date"
                aria-label="Report date"
                value={value.date}
                onChange={(e) => onChange({ date: e.target.value })}
                className="w-44 focus-visible:ring-[#F0B429]"
            />
        );
    }
    if (period === 'weekly') {
        return (
            <Input
                type="week"
                aria-label="Report week"
                value={value.week}
                onChange={(e) => onChange({ week: e.target.value })}
                className="w-44 focus-visible:ring-[#F0B429]"
            />
        );
    }
    if (period === 'monthly') {
        return (
            <Input
                type="month"
                aria-label="Report month"
                value={value.month}
                onChange={(e) => onChange({ month: e.target.value })}
                className="w-44 focus-visible:ring-[#F0B429]"
            />
        );
    }
    if (period === 'yearly') {
        return (
            <Input
                type="number"
                aria-label="Report year"
                min="2000"
                max="2100"
                value={value.year}
                onChange={(e) => onChange({ year: e.target.value })}
                className="w-28 focus-visible:ring-[#F0B429]"
            />
        );
    }
    return (
        <div className="flex flex-wrap items-center gap-2">
            <Input
                type="date"
                aria-label="Start date"
                value={value.start_date}
                onChange={(e) => onChange({ start_date: e.target.value })}
                className="w-40 focus-visible:ring-[#F0B429]"
            />
            <span className="text-[#64748B]">to</span>
            <Input
                type="date"
                aria-label="End date"
                value={value.end_date}
                onChange={(e) => onChange({ end_date: e.target.value })}
                className="w-40 focus-visible:ring-[#F0B429]"
            />
        </div>
    );
};

const CompareRangePicker = ({ value, onChange, disabled }) => (
    <div className="flex flex-wrap items-center gap-2">
        <Input
            type="date"
            aria-label="Compare start date"
            value={value.compare_start}
            onChange={(e) => onChange({ compare_start: e.target.value })}
            disabled={disabled}
            className="w-40 focus-visible:ring-[#F0B429]"
        />
        <span className="text-[#64748B]">to</span>
        <Input
            type="date"
            aria-label="Compare end date"
            value={value.compare_end}
            onChange={(e) => onChange({ compare_end: e.target.value })}
            disabled={disabled}
            className="w-40 focus-visible:ring-[#F0B429]"
        />
    </div>
);

/* ------------------------------------------------------------------ */
/* CSV tidy-up: consistent quoting, Excel-friendly BOM, "Total Fine" last */
/* ------------------------------------------------------------------ */

const parseCsv = (text) => {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (inQuotes) {
            if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
            else if (c === '"') inQuotes = false;
            else cell += c;
        } else if (c === '"') inQuotes = true;
        else if (c === ',') { row.push(cell); cell = ''; }
        else if (c === '\n' || c === '\r') {
            if (c === '\r' && text[i + 1] === '\n') i++;
            row.push(cell); rows.push(row); row = []; cell = '';
        } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
};

const toCsvCell = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const isTotalFineHeader = (cell) =>
    /^total[\s_-]*fines?\b/i.test(String(cell || '').trim());

/* Moves the "Total Fine" column to the end of every table block in the file. */
const arrangeCsv = (rawText) => {
    const rows = parseCsv(rawText.replace(/^\uFEFF/, ''));
    let col = -1;
    const out = rows.map((row) => {
        const blank = row.every((c) => String(c).trim() === '');
        if (blank) { col = -1; return row; }
        if (col === -1) {
            const idx = row.findIndex(isTotalFineHeader);
            if (idx === -1) return row;
            col = idx;
        }
        if (col >= row.length) return row;
        const copy = row.slice();
        const [moved] = copy.splice(col, 1);
        copy.push(moved);
        return copy;
    });
    return '\uFEFF' + out.map((r) => r.map(toCsvCell).join(',')).join('\r\n') + '\r\n';
};

/* ================================================================== */
/* Page                                                                */
/* ================================================================== */

/* ------------------------------------------------------------------ */
/* Compare table (primary range vs. compare range)                     */
/* ------------------------------------------------------------------ */

const buildDelta = (current, previous) => {
    const change = current - previous;
    const direction = change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
    const percent = previous !== 0 ? Math.abs((change / previous) * 100) : 0;
    return { direction, percent, change };
};

const CompareTable = ({ primary = {}, compare = {}, primaryRange, compareRange }) => {
    const fmtRange = (r) => {
        if (!r) return '—';
        return r.start === r.end
            ? formatShortDate(r.start)
            : `${formatShortDate(r.start)} – ${formatShortDate(r.end)}`;
    };

    const rows = [
        { key: 'total_tickets', label: 'Total tickets', color: COLORS.navy },
        { key: 'paid_tickets', label: 'Paid tickets', color: COLORS.green },
        { key: 'issued_tickets', label: 'Issued / Pending', color: COLORS.amber },
        { key: 'archived_tickets', label: 'Archived', color: COLORS.red },
        { key: 'total_fines', label: 'Total fines issued', color: COLORS.compare, currency: true },
        { key: 'collection_rate', label: 'Collection rate', color: COLORS.compare, percentPoints: true },
    ].map((r) => {
        const a = toNumber(primary?.[r.key]);
        const b = toNumber(compare?.[r.key]);
        const fmt = (v) =>
            r.currency
                ? formatCurrency(v)
                : r.percentPoints
                    ? `${v.toFixed(1)}%`
                    : v.toLocaleString();
        return { ...r, a, b, fa: fmt(a), fb: fmt(b), delta: buildDelta(a, b) };
    });

    const thBase =
        'px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B]';

    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
                <thead>
                    <tr className="border-b-2 border-[#E3E7EE] bg-white">
                        <th className={`text-left ${thBase} w-[30%]`}>Metric</th>
                        <th className={`text-right ${thBase}`}>
                            Primary
                            <span className="block normal-case tracking-normal font-normal text-[10px] text-[#94A3B8]">
                                {fmtRange(primaryRange)}
                            </span>
                        </th>
                        <th className={`text-right ${thBase}`}>
                            Compare
                            <span className="block normal-case tracking-normal font-normal text-[10px] text-[#94A3B8]">
                                {fmtRange(compareRange)}
                            </span>
                        </th>
                        <th className={`text-right ${thBase}`}>Change</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => {
                        const { delta } = r;
                        const isNew = r.b === 0 && r.a !== 0;
                        const absChange = Math.abs(delta.change);
                        const sign = delta.change > 0 ? '+' : delta.change < 0 ? '−' : '';
                        const absLabel = r.currency
                            ? formatCurrency(absChange)
                            : r.percentPoints
                                ? `${absChange.toFixed(1)} pts`
                                : absChange.toLocaleString();
                        return (
                            <tr
                                key={r.key}
                                className="border-b border-[#F3F4F6] last:border-0 hover:bg-[#F8F9FB] transition-colors"
                            >
                                <td className="px-5 py-3">
                                    <div className="flex items-center gap-3">
                                        <span
                                            className="w-1 h-6 rounded-full shrink-0"
                                            style={{ background: r.color }}
                                        />
                                        <span className="text-sm font-medium text-[#1F2937]">
                                            {r.label}
                                        </span>
                                    </div>
                                </td>
                                <td className="px-5 py-3 text-right font-['Oswald'] text-lg font-semibold tabular-nums text-[#16233F]">
                                    {r.fa}
                                </td>
                                <td className="px-5 py-3 text-right font-['Oswald'] text-lg tabular-nums text-[#64748B]">
                                    {r.fb}
                                </td>
                                <td className="px-5 py-3 text-right">
                                    <div className="inline-flex items-center justify-end gap-2">
                                        <span className="text-xs text-[#64748B] tabular-nums">
                                            {sign}
                                            {absLabel}
                                        </span>
                                        {isNew ? (
                                            <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium bg-[#F1F5F9] text-[#64748B] print-pill">
                                                New
                                            </span>
                                        ) : (
                                            <DeltaBadge delta={delta} />
                                        )}
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
};

const Reports = () => {
    const [period, setPeriod] = useState('daily');
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [error, setError] = useState(null);
    const [lastUpdated, setLastUpdated] = useState(null);
    const [includeArchived, setIncludeArchived] = useState(false);
    const [showFilters, setShowFilters] = useState(false);
    const [focusTile, setFocusTile] = useState(null);

    const [violationsView, setViolationsView] = useState('list');
    const [violatorsView, setViolatorsView] = useState('list');
    const [enforcersView, setEnforcersView] = useState('list');

    const [violationsPage, setViolationsPage] = useState(1);
    const [violatorsPage, setViolatorsPage] = useState(1);
    const [enforcersPage, setEnforcersPage] = useState(1);
    const [recentTicketsPage, setRecentTicketsPage] = useState(1);

    const [compareEnabled, setCompareEnabled] = useState(false);
    const today = new Date();
    const [picker, setPicker] = useState({
        date: toISODate(today),
        week: toISODateForWeekInput(today),
        month: toISOMonth(today),
        year: String(today.getFullYear()),
        start_date: daysAgoISO(6),
        end_date: toISODate(today),
        compare_start: daysAgoISO(13),
        compare_end: daysAgoISO(7),
    });

    useEffect(() => {
        setViolationsPage(1);
        setViolatorsPage(1);
        setEnforcersPage(1);
        setRecentTicketsPage(1);
    }, [data]);

    const buildParams = useCallback(() => {
        const params = {
            period,
            include_archived: includeArchived ? 1 : undefined,
        };
        if (period === 'daily') params.date = picker.date;
        else if (period === 'weekly') {
            if (picker.week) params.week = picker.week;
        } else if (period === 'monthly') params.month = picker.month;
        else if (period === 'yearly') params.year = picker.year;
        else if (period === 'custom') {
            params.start_date = picker.start_date;
            params.end_date = picker.end_date;
        }

        if (compareEnabled) {
            params.compare = 1;
            params.compare_start = picker.compare_start;
            params.compare_end = picker.compare_end;
        }
        return params;
    }, [period, picker, includeArchived, compareEnabled]);

    const fetchReport = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const response = await getReport(buildParams());
            setData(response.data);
            setLastUpdated(new Date());
        } catch (err) {
            console.error('Error fetching report:', err);
            setError(readApiError(err));
        } finally {
            setLoading(false);
        }
    }, [buildParams]);

    useEffect(() => {
        if (period === 'custom' && (!picker.start_date || !picker.end_date))
            return;
        if (compareEnabled && (!picker.compare_start || !picker.compare_end))
            return;
        fetchReport();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [period, includeArchived, compareEnabled]);

    useEffect(() => {
        const style = document.createElement('style');
        style.id = 'reports-print-counters';
        style.textContent = `
      @media print {
        
      }
    `;
        document.head.appendChild(style);
        return () => {
            const el = document.getElementById('reports-print-counters');
            if (el) el.remove();
        };
    }, []);

    /* While printing: show ALL rows (no pager) in list layout, then restore */
    useEffect(() => {
        let saved = null;
        const before = () => {
            saved = { violationsView, violatorsView, enforcersView };
            ITEMS_PER_PAGE = 100000;
            flushSync(() => {
                setViolationsView('list');
                setViolatorsView('list');
                setEnforcersView('list');
                setViolationsPage(1);
                setViolatorsPage(1);
                setEnforcersPage(1);
                setRecentTicketsPage(1);
            });
        };
        const after = () => {
            ITEMS_PER_PAGE = SCREEN_PER_PAGE;
            flushSync(() => {
                if (saved) {
                    setViolationsView(saved.violationsView);
                    setViolatorsView(saved.violatorsView);
                    setEnforcersView(saved.enforcersView);
                }
            });
        };
        window.addEventListener('beforeprint', before);
        window.addEventListener('afterprint', after);
        return () => {
            window.removeEventListener('beforeprint', before);
            window.removeEventListener('afterprint', after);
        };
    }, [violationsView, violatorsView, enforcersView]);

    const handleExportCSV = async () => {
        let range;
        if (period === 'daily')
            range = { start_date: picker.date, end_date: picker.date };
        else if (period === 'custom')
            range = {
                start_date: picker.start_date,
                end_date: picker.end_date,
            };
        else if (data?.date_range)
            range = {
                start_date: data.date_range.start,
                end_date: data.date_range.end,
            };
        else
            range = {
                start_date: picker.start_date,
                end_date: picker.end_date,
            };

        setExporting(true);
        let url;
        try {
            const response = await exportReport({
                ...range,
                include_archived: includeArchived ? 1 : undefined,
            });
            const rawCsv = await response.data.text();
            const blob = new Blob([arrangeCsv(rawCsv)], {
                type: 'text/csv;charset=utf-8;',
            });
            url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `rtmo_report_${range.start_date}_to_${range.end_date}.csv`;
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (err) {
            console.error('Error exporting report:', err);
            setError(readApiError(err));
        } finally {
            if (url) window.URL.revokeObjectURL(url);
            setExporting(false);
        }
    };

    /* ---- Derived ---- */
    const summary = data?.summary || {};
    const compare = data?.compare || null;
    const deltas = compare?.deltas || null;

    const reportRange = data?.date_range || {
        start: picker.date || picker.start_date,
        end: picker.date || picker.end_date,
    };

    const compareRange = compare?.date_range || null;

    /* rangeDays: how many calendar days the primary range spans */
    const rangeDays = useMemo(() => {
        const start = reportRange?.start;
        const end = reportRange?.end;
        if (!start || !end) return 0;
        try {
            const s = new Date(start + 'T00:00:00');
            const e = new Date(end + 'T00:00:00');
            return Math.round((e - s) / 86400000) + 1;
        } catch {
            return 0;
        }
    }, [reportRange.start, reportRange.end]);

    const allViolations = data?.top_violations || [];
    const allViolators = data?.top_violators || [];
    const allEnforcers = data?.enforcer_performance || [];
    const allRecentTickets = data?.recent_tickets || [];

    const violationsTotalPages = Math.max(
        1,
        Math.ceil(allViolations.length / ITEMS_PER_PAGE),
    );
    const violatorsTotalPages = Math.max(
        1,
        Math.ceil(allViolators.length / ITEMS_PER_PAGE),
    );
    const enforcersTotalPages = Math.max(
        1,
        Math.ceil(allEnforcers.length / ITEMS_PER_PAGE),
    );
    const recentTicketsTotalPages = Math.max(
        1,
        Math.ceil(allRecentTickets.length / ITEMS_PER_PAGE),
    );

    const violationsSafePage = Math.min(violationsPage, violationsTotalPages);
    const violatorsSafePage = Math.min(violatorsPage, violatorsTotalPages);
    const enforcersSafePage = Math.min(enforcersPage, enforcersTotalPages);
    const recentTicketsSafePage = Math.min(
        recentTicketsPage,
        recentTicketsTotalPages,
    );

    const shownViolations = allViolations.slice(
        (violationsSafePage - 1) * ITEMS_PER_PAGE,
        violationsSafePage * ITEMS_PER_PAGE,
    );
    const shownViolators = allViolators.slice(
        (violatorsSafePage - 1) * ITEMS_PER_PAGE,
        violatorsSafePage * ITEMS_PER_PAGE,
    );
    const shownEnforcers = allEnforcers.slice(
        (enforcersSafePage - 1) * ITEMS_PER_PAGE,
        enforcersSafePage * ITEMS_PER_PAGE,
    );
    const shownRecentTickets = allRecentTickets.slice(
        (recentTicketsSafePage - 1) * ITEMS_PER_PAGE,
        recentTicketsSafePage * ITEMS_PER_PAGE,
    );

    const maxTopViolation = Math.max(
        1,
        ...allViolations.map((v) => Number(v.count) || 0),
    );
    const maxTopEnforcer = Math.max(
        1,
        ...allEnforcers.map((e) => Number(e.tickets_count) || 0),
    );
    const maxTopViolator = Math.max(
        1,
        ...allViolators.map((v) => Number(v.tickets_count) || 0),
    );

    /* Status donut data — reads archived_tickets (the is_archived flag). */
    const weeklyStatusData = useMemo(() => {
        if (!summary) return [];
        const buckets = [
            { key: 'issued', value: Number(summary.issued_tickets) || 0 },
            { key: 'paid', value: Number(summary.paid_tickets) || 0 },
            { key: 'archived', value: Number(summary.archived_tickets) || 0 },
        ];
        return buckets
            .filter((b) => b.value > 0)
            .map((b) => ({ ...b, name: STATUS_META[b.key].label }));
    }, [summary]);

    const weeklyStatusTotal = weeklyStatusData.reduce(
        (sum, d) => sum + d.value,
        0,
    );

    const busiestDay = useMemo(() => {
        const days = data?.daily_breakdown || [];
        if (!days.length) return null;
        return days.reduce((best, d) =>
            (Number(d.tickets_count) || 0) > (Number(best.tickets_count) || 0)
                ? d
                : best,
        );
    }, [data]);

    const dailyChartData = useMemo(() => {
        const base = data?.daily_breakdown || [];
        const paymentsByDate = new Map(
            (data?.payments_summary?.daily || []).map((d) => [
                d.date,
                Number(d.total) || 0,
            ]),
        );
        return base.map((d) => ({
            ...d,
            __rangeDays: rangeDays,
            collected: paymentsByDate.get(d.date) || 0,
        }));
    }, [data, rangeDays]);

    const chartStats = useMemo(() => {
        const rows = dailyChartData;
        const totalTickets = rows.reduce((a, r) => a + toNumber(r.tickets_count), 0);
        const totalFines = rows.reduce((a, r) => a + toNumber(r.total_fines), 0);
        const totalCollected = rows.reduce((a, r) => a + toNumber(r.collected), 0);
        const peak = rows.reduce(
            (best, r) => (toNumber(r.tickets_count) > toNumber(best?.tickets_count) ? r : best),
            rows[0],
        );
        return {
            totalTickets,
            totalFines,
            totalCollected,
            avg: rows.length ? totalTickets / rows.length : 0,
            peakDate: peak?.date,
            peakCount: toNumber(peak?.tickets_count),
        };
    }, [dailyChartData]);

    const periodLabel =
        PERIODS.find((p) => p.key === period)?.label + ' Report' || 'Report';

    const showSkeleton = loading && !data;

    const compareValid =
        !compareEnabled ||
        (picker.compare_start &&
            picker.compare_end &&
            picker.compare_start <= picker.compare_end);

    const pendingFines = Math.max(
        0,
        toNumber(summary.total_fines) -
        toNumber(data?.payments_summary?.net_collected),
    );

    const chips = [
        includeArchived && [
            'Including archived',
            () => setIncludeArchived(false),
        ],
        compareEnabled && [
            `Compare: ${picker.compare_start || '…'} → ${picker.compare_end || '…'
            }`,
            () => setCompareEnabled(false),
        ],
    ].filter((x) => x && x[1]);

    const panel = (
        <aside className="self-start rounded-xl bg-[#FBF1DC] border-t-4 border-[#F0B429] p-5 space-y-5 lg:sticky lg:top-4">
            <div className="flex justify-between items-center">
                <h3 className="text-base font-['Oswald'] font-medium text-[#16233F]">
                    Report Options
                </h3>
                <button
                    onClick={() => setShowFilters(false)}
                    className="p-1 rounded hover:bg-[#F0B429]/25"
                >
                    <X className="w-4 h-4 text-[#92600A]" />
                </button>
            </div>

            <div>
                <FieldLabel icon={Calendar}>Primary period</FieldLabel>
                <p className="text-xs text-[#64748B] mb-2">
                    Controlled by the tabs above. Switch tabs or use the
                    pickers next to them to change.
                </p>
                <div className="text-sm font-medium text-[#16233F] p-2 rounded bg-white border border-[#E3E7EE]">
                    {data?.label || periodLabel}
                </div>
            </div>

            <div>
                <FieldLabel icon={Scale}>Compare with another range</FieldLabel>
                <label className="flex items-center gap-2 text-sm text-[#92600A] cursor-pointer mb-2">
                    <input
                        type="checkbox"
                        checked={compareEnabled}
                        onChange={(e) => setCompareEnabled(e.target.checked)}
                        className="w-4 h-4 accent-[#92600A]"
                    />
                    Enable comparison
                </label>
                {compareEnabled && (
                    <>
                        <CompareRangePicker
                            value={picker}
                            onChange={(patch) =>
                                setPicker((prev) => ({ ...prev, ...patch }))
                            }
                        />
                        {!compareValid && (
                            <p className="text-xs text-[#C8202F] mt-2">
                                Compare start date must be before or equal to
                                the end date.
                            </p>
                        )}
                    </>
                )}
            </div>

            <div>
                <FieldLabel icon={Archive}>Archived records</FieldLabel>
                <label className="flex items-center gap-2 text-sm text-[#92600A] cursor-pointer">
                    <input
                        type="checkbox"
                        checked={includeArchived}
                        onChange={(e) => setIncludeArchived(e.target.checked)}
                        className="w-4 h-4 accent-[#92600A]"
                    />
                    Include archived records in this report
                </label>
            </div>

            <div className="flex gap-2 pt-3 border-t border-[#F0B429]/30">
                <Button
                    onClick={() => setShowFilters(false)}
                    className="bg-[#1E8449] hover:bg-[#186B3B]"
                >
                    Apply Options
                </Button>
                <Button
                    onClick={() => {
                        setCompareEnabled(false);
                        setIncludeArchived(false);
                    }}
                    variant="ghost"
                    className="text-[#64748B] hover:text-[#C8202F]"
                >
                    <X className="w-4 h-4 mr-1" />
                    Reset
                </Button>
            </div>
        </aside>
    );

    return (
        <div className="pb-10 print-report space-y-6 font-['Inter']">
            <PrintStyles refNo={makeRefNo(periodLabel, reportRange)} />
            <PrintHeader
                periodLabel={periodLabel}
                dateRange={reportRange}
                compareRange={compareRange}
                generatedAt={lastUpdated || new Date()}
                includeArchived={includeArchived}
                summary={summary}
            />
            <PrintFooter />
            <PrintNarrative
                periodLabel={periodLabel}
                dateRange={reportRange}
                rangeDays={rangeDays}
                summary={summary}
                chartStats={chartStats}
                payments={data?.payments_summary}
                violations={allViolations}
                violators={allViolators}
                enforcers={allEnforcers}
                compare={compare}
                includeArchived={includeArchived}
                generatedAt={lastUpdated || new Date()}
            />

            <header className="relative overflow-hidden rounded-2xl bg-[#16233F] text-white px-6 py-7 flex flex-wrap items-center justify-between gap-4 print:hidden">
                <div
                    className="absolute inset-0 opacity-[0.07] pointer-events-none"
                    style={{
                        backgroundImage:
                            'repeating-linear-gradient(115deg, transparent 0 40px, #F0B429 40px 42px)',
                    }}
                />
                <span className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-[#16233F] via-[#C8202F] to-[#F0B429]" />
                <div className="relative">
                    <p className="text-[11px] uppercase tracking-[0.3em] text-[#F0B429] mb-1.5">
                        RTMO Command Center · Official Records
                    </p>
                    <h1 className="text-4xl font-['Oswald'] font-semibold tracking-tight">
                        Reports &amp; Analytics
                    </h1>
                    <p className="text-[#C7CEDB] text-sm mt-1">
                        {lastUpdated
                            ? `Updated ${lastUpdated.toLocaleTimeString('en-PH', {
                                hour: '2-digit',
                                minute: '2-digit',
                            })}${data?.label ? ` · ${data.label}` : ''}`
                            : 'Generate and view detailed reports'}
                    </p>
                </div>
                <div className="relative flex flex-wrap items-center gap-3">
                    <div className="hidden sm:flex gap-1.5">
                        {['#C8202F', '#F0B429', '#1E8449'].map((c) => (
                            <span
                                key={c}
                                className="w-3 h-3 rounded-full"
                                style={{ background: c }}
                            />
                        ))}
                    </div>
                    <Button
                        onClick={fetchReport}
                        variant="outline"
                        disabled={loading}
                        className="bg-transparent border-white/30 text-white hover:bg-white/10 hover:text-white"
                    >
                        <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                        Refresh
                    </Button>
                    <Button
                        onClick={() => window.print()}
                        variant="outline"
                        className="bg-transparent border-white/30 text-white hover:bg-white/10 hover:text-white"
                    >
                        <Printer className="mr-2 h-4 w-4" />
                        Print
                    </Button>
                    <Button
                        onClick={handleExportCSV}
                        variant="outline"
                        disabled={exporting}
                        className="bg-transparent border-white/30 text-white hover:bg-white/10 hover:text-white"
                    >
                        {exporting ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                            <Download className="mr-2 h-4 w-4" />
                        )}
                        {exporting ? 'Exporting…' : 'CSV'}
                    </Button>
                </div>
            </header>

            <Tabs
                value={period}
                onValueChange={(v) => {
                    setPeriod(v);
                    setData(null);
                    setFocusTile(null);
                }}
                className="space-y-6"
            >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between print:hidden">
                    <TabsList className="bg-[#E9ECF2] flex-wrap h-auto">
                        {PERIODS.map((p) => (
                            <TabsTrigger
                                key={p.key}
                                value={p.key}
                                className="data-[state=active]:bg-[#16233F] data-[state=active]:text-white"
                            >
                                {p.label}
                            </TabsTrigger>
                        ))}
                    </TabsList>

                    <div className="flex flex-wrap items-center gap-3">
                        <PeriodPicker
                            period={period}
                            value={picker}
                            onChange={(patch) =>
                                setPicker((prev) => ({ ...prev, ...patch }))
                            }
                        />
                        <GlobalViewToggle
                            views={[violationsView, violatorsView, enforcersView]}
                            onChange={(v) => {
                                setViolationsView(v);
                                setViolatorsView(v);
                                setEnforcersView(v);
                            }}
                        />
                        <Button
                            variant="outline"
                            onClick={() => setShowFilters((v) => !v)}
                            className="border-[#16233F]/20 text-[#16233F] hover:bg-[#E9ECF2]"
                        >
                            <Filter className="w-4 h-4 mr-2" />
                            Options
                            {(compareEnabled || includeArchived) && (
                                <span className="ml-2 bg-[#16233F] text-white text-xs rounded-full px-2 py-0.5">
                                    {(compareEnabled ? 1 : 0) +
                                        (includeArchived ? 1 : 0)}
                                </span>
                            )}
                        </Button>
                        <Button
                            onClick={fetchReport}
                            disabled={loading || !compareValid}
                            className="bg-[#16233F] text-white hover:bg-[#16233F]/90"
                        >
                            Apply
                        </Button>
                    </div>
                </div>

                {chips.length > 0 && (
                    <div className="flex flex-wrap gap-2 print:hidden">
                        {chips.map(([label, clear]) => (
                            <Chip key={label} label={label} onClear={clear} />
                        ))}
                    </div>
                )}

                <div
                    className={`grid gap-6 ${showFilters ? 'lg:grid-cols-[300px_minmax(0,1fr)]' : ''
                        }`}
                >
                    {showFilters && panel}

                    <div className="space-y-6 min-w-0">
                        {error && (
                            <ErrorState message={error} onRetry={fetchReport} />
                        )}

                        <TabsContent value={period} className="mt-0 space-y-6">
                            {showSkeleton ? (
                                <ReportSkeleton />
                            ) : data ? (
                                <>
                                    {/* ⬇️ Summary is now a table instead of stat-card tiles */}
                                    <SummaryTable
                                        summary={summary}
                                        rangeDays={rangeDays}
                                        focusTile={focusTile}
                                        onFocus={setFocusTile}
                                    />

                                    {/* DAILY FIGURES — written out instead of charted */}
                                    <section className="bg-white border-t-4 border-[#16233F] rounded-b-xl p-6 shadow-sm print-card">
                                        <SectionHeader note={`Daily account of tickets issued, fines issued and amounts collected over ${rangeDays} day(s). The average is ${chartStats.avg.toFixed(1)} ticket(s) per day.${chartStats.peakCount > 0 ? ` The peak was ${formatLongDate(chartStats.peakDate)} with ${chartStats.peakCount} ticket(s).` : ''} The table gives the exact daily figures.`}
                                            icon={BarChart3}
                                            color={COLORS.navy}
                                        >
                                            Tickets, fines &amp; collections
                                            per day
                                            <span className="text-xs font-normal text-[#64748B] font-['Inter'] ml-2">
                                                (primary range)
                                            </span>
                                        </SectionHeader>
                                        {dailyChartData.length === 0 ? (
                                            <EmptyState message="No data available for this period." />
                                        ) : (
                                            <>
                                                <ChartStatsStrip stats={chartStats} />
                                                <DailyNarrative rows={dailyChartData} stats={chartStats} rangeDays={rangeDays} />
                                                <DailyFiguresTable rows={dailyChartData} stats={chartStats} />
                                            </>
                                        )}
                                    </section>

                                    {/* STATUS DISTRIBUTION — written out instead of a donut */}
                                    <section className="bg-[#F6F1E4] rounded-xl p-6 print-card">
                                        <SectionHeader note={`Breakdown of the ${weeklyStatusTotal} ticket(s) by current status: issued, paid, and archived. Percentages are computed on the total shown.`}
                                            icon={TrendingUp}
                                            color={COLORS.compare}
                                        >
                                            Status Distribution
                                        </SectionHeader>
                                        {weeklyStatusData.length === 0 ? (
                                            <EmptyState message="No data available." />
                                        ) : (
                                            <>
                                                <p className="mb-4 text-sm leading-relaxed text-[#1F2937]">
                                                    Of the {weeklyStatusTotal.toLocaleString()} ticket(s) in this period,{' '}
                                                    {(() => {
                                                        const top = weeklyStatusData.reduce((a, b) => (b.value > a.value ? b : a));
                                                        const pct = Math.round((top.value / weeklyStatusTotal) * 100);
                                                        return `the largest share is ${STATUS_META[top.key].label.toLowerCase()} with ${top.value.toLocaleString()} ticket(s) (${pct}%).`;
                                                    })()}
                                                </p>
                                                <ul className="space-y-3">
                                                    {weeklyStatusData.map((entry) => {
                                                        const meta = STATUS_META[entry.key];
                                                        const share = Math.round((entry.value / weeklyStatusTotal) * 100);
                                                        const blurb = {
                                                            issued: 'recorded and awaiting payment or action.',
                                                            paid: 'settled through a recorded payment.',
                                                            archived: 'moved to the archive.',
                                                        }[entry.key];
                                                        const active = focusTile === entry.key;
                                                        return (
                                                            <li
                                                                key={entry.key}
                                                                onClick={() => setFocusTile(active ? null : entry.key)}
                                                                className={`flex cursor-pointer items-start gap-3 rounded-md border bg-white/70 px-4 py-3 transition-colors ${active ? 'border-[#16233F]' : 'border-transparent hover:border-[#16233F]/30'}`}
                                                            >
                                                                <span
                                                                    className="mt-1.5 h-3 w-3 shrink-0 rounded-full"
                                                                    style={{ background: meta.color }}
                                                                />
                                                                <p className="flex-1 text-sm text-[#1F2937]">
                                                                    <strong>{meta.label}:</strong>{' '}
                                                                    {entry.value.toLocaleString()} ticket(s), {share}% of the total — {blurb}
                                                                </p>
                                                            </li>
                                                        );
                                                    })}
                                                </ul>
                                            </>
                                        )}
                                    </section>

                                    {compare && compareRange && (
                                        <section className="bg-white rounded-sm border border-[#16233F]/70 p-6 shadow-[3px_3px_0_0_rgba(22,35,63,0.08)] print-card print-avoid-break">
                                            <SectionHeader note="Side-by-side comparison of the primary and compare ranges. The change column shows the movement of each measure relative to the compare range."
                                                icon={Scale}
                                                color={COLORS.compare}
                                            >
                                                Detailed comparison
                                            </SectionHeader>
                                            <CompareTable
                                                primary={summary}
                                                compare={compare.summary}
                                                primaryRange={reportRange}
                                                compareRange={compareRange}
                                            />
                                        </section>
                                    )}

                                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                                        <section className="lg:col-span-6 bg-white rounded-sm border border-[#16233F]/70 p-6 shadow-[3px_3px_0_0_rgba(22,35,63,0.08)] print-card">
                                            <SectionHeader note={`The most frequently recorded violations in the period, ranked by number of occurrences, with the total fines attached to each. ${allViolations.length} violation type(s) recorded.`}
                                                icon={AlertTriangleIcon}
                                                color={COLORS.amberDark}
                                                action={
                                                    <ViewToggle
                                                        view={violationsView}
                                                        setView={setViolationsView}
                                                    />
                                                }
                                            >
                                                Top violations
                                                <span className="text-xs font-normal text-[#64748B] font-['Inter'] ml-2">
                                                    (primary range)
                                                </span>
                                            </SectionHeader>
                                            {allViolations.length ? (
                                                <>
                                                    {violationsView === 'cards' ? (
                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                            {shownViolations.map((v, idx) => (
                                                                <RankedCard
                                                                    key={v.violation_id ?? v.violation_name ?? idx}
                                                                    rank={
                                                                        (violationsSafePage - 1) * ITEMS_PER_PAGE +
                                                                        idx +
                                                                        1
                                                                    }
                                                                    primary={v.violation_name}
                                                                    secondary={`${formatCurrency(v.total_fine)} in fines`}
                                                                    value={`${v.count}×`}
                                                                    share={
                                                                        ((Number(v.count) || 0) /
                                                                            maxTopViolation) *
                                                                        100
                                                                    }
                                                                    color={COLORS.amberDark}
                                                                />
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <ul className="space-y-4">
                                                            {shownViolations.map((v, idx) => (
                                                                <RankedRow
                                                                    key={v.violation_id ?? v.violation_name ?? idx}
                                                                    rank={
                                                                        (violationsSafePage - 1) * ITEMS_PER_PAGE +
                                                                        idx +
                                                                        1
                                                                    }
                                                                    primary={v.violation_name}
                                                                    secondary={`${formatCurrency(v.total_fine)} in fines`}
                                                                    value={`${v.count}×`}
                                                                    share={
                                                                        ((Number(v.count) || 0) /
                                                                            maxTopViolation) *
                                                                        100
                                                                    }
                                                                    color={COLORS.amberDark}
                                                                />
                                                            ))}
                                                        </ul>
                                                    )}
                                                    <MiniPager
                                                        page={violationsSafePage}
                                                        onPageChange={setViolationsPage}
                                                        total={allViolations.length}
                                                        label="violations"
                                                    />
                                                </>
                                            ) : (
                                                <EmptyState message="No violations recorded in this period." />
                                            )}
                                        </section>

                                        <section className="lg:col-span-6 bg-white rounded-sm border border-[#16233F]/70 p-6 shadow-[3px_3px_0_0_rgba(22,35,63,0.08)] print-card">
                                            <SectionHeader note={`Violators who received the highest number of tickets during the period, ranked by ticket count. ${allViolators.length} violator(s) recorded.`}
                                                icon={Users}
                                                color={COLORS.red}
                                                action={
                                                    <ViewToggle
                                                        view={violatorsView}
                                                        setView={setViolatorsView}
                                                    />
                                                }
                                            >
                                                Top violators
                                                <span className="text-xs font-normal text-[#64748B] font-['Inter'] ml-2">
                                                    (primary range)
                                                </span>
                                            </SectionHeader>
                                            {allViolators.length ? (
                                                <>
                                                    {violatorsView === 'cards' ? (
                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                            {shownViolators.map((v, idx) => (
                                                                <RankedCard
                                                                    key={`${v.license ?? idx}-${idx}`}
                                                                    rank={
                                                                        (violatorsSafePage - 1) * ITEMS_PER_PAGE +
                                                                        idx +
                                                                        1
                                                                    }
                                                                    primary={`${v.firstname ?? ''} ${v.lastname ?? ''}`.trim()}
                                                                    secondary={v.license ? `License ${v.license}` : undefined}
                                                                    value={`${v.tickets_count}×`}
                                                                    share={
                                                                        ((Number(v.tickets_count) || 0) /
                                                                            maxTopViolator) *
                                                                        100
                                                                    }
                                                                    color={COLORS.red}
                                                                />
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <ul className="space-y-4">
                                                            {shownViolators.map((v, idx) => (
                                                                <RankedRow
                                                                    key={`${v.license ?? idx}-${idx}`}
                                                                    rank={
                                                                        (violatorsSafePage - 1) * ITEMS_PER_PAGE +
                                                                        idx +
                                                                        1
                                                                    }
                                                                    primary={`${v.firstname ?? ''} ${v.lastname ?? ''}`.trim()}
                                                                    secondary={v.license ? `License ${v.license}` : undefined}
                                                                    value={`${v.tickets_count}×`}
                                                                    share={
                                                                        ((Number(v.tickets_count) || 0) /
                                                                            maxTopViolator) *
                                                                        100
                                                                    }
                                                                    color={COLORS.red}
                                                                />
                                                            ))}
                                                        </ul>
                                                    )}
                                                    <MiniPager
                                                        page={violatorsSafePage}
                                                        onPageChange={setViolatorsPage}
                                                        total={allViolators.length}
                                                        label="violators"
                                                    />
                                                </>
                                            ) : (
                                                <EmptyState message="No violators recorded in this period." />
                                            )}
                                        </section>
                                    </div>

                                    <section className="bg-white rounded-sm border border-[#16233F]/70 p-6 shadow-[3px_3px_0_0_rgba(22,35,63,0.08)] print-card">
                                        <SectionHeader note={`Tickets issued per enforcer during the period, ranked by count. ${allEnforcers.length} enforcer(s) recorded.`}
                                            icon={Users}
                                            color={COLORS.compare}
                                            action={
                                                <ViewToggle
                                                    view={enforcersView}
                                                    setView={setEnforcersView}
                                                />
                                            }
                                        >
                                            Enforcer performance
                                            <span className="text-xs font-normal text-[#64748B] font-['Inter'] ml-2">
                                                (primary range)
                                            </span>
                                        </SectionHeader>
                                        {allEnforcers.length ? (
                                            <>
                                                {enforcersView === 'cards' ? (
                                                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                                                        {shownEnforcers.map((e, idx) => (
                                                            <RankedCard
                                                                key={`${e.name ?? idx}-${idx}`}
                                                                rank={
                                                                    (enforcersSafePage - 1) * ITEMS_PER_PAGE +
                                                                    idx +
                                                                    1
                                                                }
                                                                primary={e.name}
                                                                value={`${e.tickets_count}×`}
                                                                share={
                                                                    ((Number(e.tickets_count) || 0) /
                                                                        maxTopEnforcer) *
                                                                    100
                                                                }
                                                                color={COLORS.compare}
                                                            />
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <ul className="space-y-4">
                                                        {shownEnforcers.map((e, idx) => (
                                                            <RankedRow
                                                                key={`${e.name ?? idx}-${idx}`}
                                                                rank={
                                                                    (enforcersSafePage - 1) * ITEMS_PER_PAGE +
                                                                    idx +
                                                                    1
                                                                }
                                                                primary={e.name}
                                                                value={`${e.tickets_count}×`}
                                                                share={
                                                                    ((Number(e.tickets_count) || 0) /
                                                                        maxTopEnforcer) *
                                                                    100
                                                                }
                                                                color={COLORS.compare}
                                                            />
                                                        ))}
                                                    </ul>
                                                )}
                                                <MiniPager
                                                    page={enforcersSafePage}
                                                    onPageChange={setEnforcersPage}
                                                    total={allEnforcers.length}
                                                    label="enforcers"
                                                />
                                            </>
                                        ) : (
                                            <EmptyState message="No enforcer data recorded in this period." />
                                        )}
                                    </section>

                                    <section className="bg-white rounded-sm border border-[#16233F]/70 p-6 shadow-[3px_3px_0_0_rgba(22,35,63,0.08)] print-card">
                                        <SectionHeader note={`The most recent tickets issued in the period. ${allRecentTickets.length} ticket(s) shown.`}
                                            icon={Receipt}
                                            color={COLORS.navy}
                                            action={
                                                allRecentTickets.length > 0 ? (
                                                    <span className="text-xs text-[#64748B]">
                                                        {allRecentTickets.length} total
                                                    </span>
                                                ) : null
                                            }
                                        >
                                            Recent tickets
                                        </SectionHeader>
                                        {allRecentTickets.length ? (
                                            <>
                                                <div className="-mx-2 overflow-x-auto px-2">
                                                    <table className="w-full min-w-[700px]">
                                                        <thead className="border-b border-[#E9ECF2]">
                                                            <tr>
                                                                {[
                                                                    'Ticket #',
                                                                    'Violator',
                                                                    'Plate',
                                                                    'Location',
                                                                    'Date',
                                                                    'Status',
                                                                    'Fine',
                                                                ].map((h) => (
                                                                    <th
                                                                        key={h}
                                                                        scope="col"
                                                                        className={`py-3 font-['Inter'] text-xs font-semibold text-[#16233F] ${h === 'Fine' ? 'text-right' : 'text-left'}`}
                                                                    >
                                                                        {h}
                                                                    </th>
                                                                ))}
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {shownRecentTickets.map((t) => {
                                                                const meta =
                                                                    STATUS_META[t.status] || {};
                                                                return (
                                                                    <tr
                                                                        key={t.ticket_id}
                                                                        className="border-b border-[#F3F4F6] transition-colors hover:bg-[#F8F9FA]"
                                                                    >
                                                                        <td className="py-2.5 font-mono text-xs text-[#16233F]">
                                                                            {t.ticket_number || '—'}
                                                                        </td>
                                                                        <td className="py-2.5 text-sm text-[#1F2937]">
                                                                            {t.violator
                                                                                ? `${t.violator.firstname} ${t.violator.lastname}`
                                                                                : '—'}
                                                                        </td>
                                                                        <td className="py-2.5 font-mono text-xs text-[#64748B]">
                                                                            {t.vehicle?.platenumber || '—'}
                                                                        </td>
                                                                        <td className="py-2.5 text-xs text-[#64748B]">
                                                                            {t.location || '—'}
                                                                        </td>
                                                                        <td className="py-2.5 text-xs text-[#64748B]">
                                                                            {t.violation_datetime
                                                                                ? new Date(t.violation_datetime).toLocaleDateString('en-PH', {
                                                                                    month: 'short',
                                                                                    day: 'numeric',
                                                                                    year: 'numeric',
                                                                                })
                                                                                : '—'}
                                                                        </td>
                                                                        <td className="py-2.5">
                                                                            {meta.label ? (
                                                                                <span
                                                                                    className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.chip}`}
                                                                                >
                                                                                    {meta.label.toUpperCase()}
                                                                                </span>
                                                                            ) : (
                                                                                <span className="text-xs text-[#64748B]">
                                                                                    {t.status || '—'}
                                                                                </span>
                                                                            )}
                                                                        </td>
                                                                        <td className="py-2.5 text-right text-sm font-semibold text-[#C8202F] tabular-nums">
                                                                            {formatCurrency(getTotalFineFromTicket(t))}
                                                                        </td>
                                                                    </tr>
                                                                );
                                                            })}
                                                        </tbody>
                                                    </table>
                                                </div>
                                                <MiniPager
                                                    page={recentTicketsSafePage}
                                                    onPageChange={setRecentTicketsPage}
                                                    total={allRecentTickets.length}
                                                    label="tickets"
                                                />
                                            </>
                                        ) : (
                                            <EmptyState message="No recent tickets in this period." />
                                        )}
                                    </section>

                                    <PaymentsSection paymentsSummary={data?.payments_summary} />
                                </>
                            ) : null}
                        </TabsContent>
                    </div>
                </div>
            </Tabs>
        </div>
    );
};

export default Reports;