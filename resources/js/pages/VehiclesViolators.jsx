import React, { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "../components/ui/tabs";
import { Pagination } from "../components/ui/Pagination";
import ActionButton from "../components/ui/ActionButton";
import { byFields } from "../lib/sortBy";
import {
  getVehicles,
  createVehicle,
  updateVehicle,
  deleteVehicle,
  getViolators,
  getViolator,
  createViolator,
  updateViolator,
  deleteViolator,
} from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import {
  Pencil,
  Archive,
  Search,
  Car,
  Users,
  RefreshCw,
  Loader2,
  X,
  Filter,
  Calendar,
  Palette,
  Tag,
  LayoutGrid,
  List as ListIcon,
  User as UserIcon,
  CreditCard,
  CalendarDays,
  AlertCircle,
  CheckCircle,
  IdCard,
  Info,
  AlertTriangle,
  Ticket as TicketIcon,
  Shield,
  MapPin,
  FileText,
  Phone,
  Mail,
} from "lucide-react";
import { useAlert } from "../components/ui/AlertProvider";

const API_BASE_URL = import.meta.env.VITE_API_URL;
const ITEMS_PER_PAGE = 10;

const GENDER_OPTIONS = [
  { value: "", label: "All Genders" },
  { value: "Male", label: "Male" },
  { value: "Female", label: "Female" },
  { value: "Other", label: "Other" },
];

const PRESETS = [
  { label: "Last 7d", days: 6 },
  { label: "Last 30d", days: 29 },
  { label: "Last 90d", days: 89 },
];

const TICKET_STATUS = {
  issued:        { label: "Issued",       color: "#F0B429", chip: "bg-[#FBF1DC] text-[#92600A]" },
  partial_paid:  { label: "Partial",      color: "#3B5170", chip: "bg-[#EEF1F5] text-[#3B5170]" },
  paid:          { label: "Paid",         color: "#1E8449", chip: "bg-[#E5F2EA] text-[#1E8449]" },
  contested:     { label: "Contested",    color: "#C2541F", chip: "bg-[#FBEAE2] text-[#C2541F]" },
  dismissed:     { label: "Dismissed",    color: "#C8202F", chip: "bg-[#FBE7E9] text-[#C8202F]" },
};

function useDebouncedValue(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);

  return debounced;
}

const toISODate = (d) => {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const daysAgoISO = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toISODate(d);
};

const getDataArray = (response) => {
  if (!response) return [];
  if (Array.isArray(response)) return response;
  if (response.data && Array.isArray(response.data)) return response.data;
  if (response.data?.data && Array.isArray(response.data.data)) {
    return response.data.data;
  }
  return [];
};

const PreviewRow = ({ icon: Icon, label, value, mono, danger }) => (
  <div className="flex items-start gap-2.5">
    <div className="w-7 h-7 rounded-md bg-[#F5F6F8] flex items-center justify-center flex-shrink-0">
      <Icon className="w-3.5 h-3.5 text-[#64748B]" />
    </div>
    <div className="flex-1 min-w-0">
      <p className="text-[10px] text-[#94A3B8] uppercase tracking-wider">
        {label}
      </p>
      <p
        className={`text-sm truncate ${mono ? "font-mono text-[#16233F]" : "text-[#1F2937]"} ${danger ? "text-[#C8202F] font-medium" : ""}`}
      >
        {value}
      </p>
    </div>
  </div>
);

const getMeta = (response) => {
  if (!response) return { current_page: 1, last_page: 1, total: 0 };

  if (response.current_page !== undefined) {
    return {
      current_page: response.current_page,
      last_page: response.last_page,
      total: response.total,
      per_page: response.per_page,
    };
  }

  if (response.data && response.data.current_page !== undefined) {
    return {
      current_page: response.data.current_page,
      last_page: response.data.last_page,
      total: response.data.total,
      per_page: response.data.per_page,
    };
  }

  if (response.meta) return response.meta;

  return { current_page: 1, last_page: 1, total: 0 };
};

const Chip = ({ label, onClear }) => (
  <span className="inline-flex items-center gap-1 bg-[#E9ECF2] text-[#16233F] px-2.5 py-1 rounded-md text-xs">
    {label}
    <button onClick={onClear} className="hover:text-[#C8202F]">
      <X className="w-3 h-3" />
    </button>
  </span>
);

const isExpiringSoon = (expiry) => {
  if (!expiry) return false;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() + 90);
  return new Date(expiry) <= cutoff;
};

const formatDate = (v) => {
  if (!v) return "—";
  try {
    return new Date(v).toLocaleDateString();
  } catch {
    return "—";
  }
};

const formatDateTime = (v) => {
  if (!v) return "—";
  try {
    return new Date(v).toLocaleString();
  } catch {
    return "—";
  }
};

const formatPeso = (n) =>
  `₱${(parseFloat(n) || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

/* Widen the grid: the Violations column needs room for names. */
const VIOLATOR_ROW =
  "flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 cursor-pointer " +
  "md:grid md:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)_minmax(0,.9fr)_minmax(0,.6fr)_minmax(0,.9fr)_minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,12rem)] md:gap-4";

const VEHICLE_ROW =
  "flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 " +
  "md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,14rem)] md:gap-4";

const ViewToggle = ({ view, setView }) => (
  <div className="ml-auto flex bg-[#E9ECF2] rounded-full p-1 text-xs" role="group" aria-label="Choose layout">
    {[["list", "List", ListIcon], ["cards", "Cards", LayoutGrid]].map(([v, label, I]) => (
      <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full transition-all ${view === v ? "bg-[#16233F] text-white" : "text-[#64748B] hover:text-[#16233F]"}`}>
        <I className="w-3.5 h-3.5" />{label}
      </button>
    ))}
  </div>
);

const L = ({ icon: I, children }) => (
  <label className="text-xs font-semibold text-[#16233F] mb-1.5 flex items-center gap-1.5">
    {I && <I className="w-3.5 h-3.5 text-[#92600A]" />}
    {children}
  </label>
);

const DateRange = ({ from, to, onFrom, onTo, children }) => (
  <div className="flex flex-wrap items-center gap-2">
    <Input type="date" value={from} onChange={(e) => onFrom(e.target.value)} className="w-36 focus-visible:ring-[#F0B429]" />
    <span className="text-[#64748B] text-sm">to</span>
    <Input type="date" value={to} onChange={(e) => onTo(e.target.value)} className="w-36 focus-visible:ring-[#F0B429]" />
    {children}
  </div>
);

const Quick = ({ apply }) => (
  <div className="flex items-center gap-1.5 flex-wrap mt-2">
    <span className="text-xs text-[#92600A]/70 mr-1">Quick:</span>
    {PRESETS.map((p) => (
      <button key={p.label} type="button" onClick={() => apply(p.days)}
        className="text-xs px-2.5 py-1 rounded-full bg-white text-[#16233F] hover:bg-[#16233F] hover:text-white transition-colors font-medium">
        {p.label}
      </button>
    ))}
  </div>
);

/* Filter modal (pop-up dialog) */
const FilterShell = ({ title, onClose, onReset, children }) => (
  <Dialog open onOpenChange={(o) => !o && onClose()}>
    <DialogContent className="w-[92vw] max-w-lg max-h-[90vh] overflow-y-auto bg-[#FBF1DC] border-t-4 border-[#F0B429]">
      <DialogHeader>
        <DialogTitle className="text-base font-['Oswald'] font-medium text-[#16233F]">
          {title}
        </DialogTitle>
      </DialogHeader>
      <div className="space-y-5">{children}</div>
      <div className="flex gap-2 pt-3 border-t border-[#F0B429]/30">
        <Button onClick={onClose} className="bg-[#1E8449] hover:bg-[#186B3B]">
          Apply Filters
        </Button>
        <Button
          onClick={onReset}
          variant="ghost"
          className="text-[#64748B] hover:text-[#C8202F]"
        >
          <X className="w-4 h-4 mr-1" />
          Reset
        </Button>
      </div>
    </DialogContent>
  </Dialog>
);

const Section = ({ title, hint, icon: Icon, accent, placeholder, search, setSearch, showFilters, setShowFilters, count, panel, chips, loading, items, noneText, renderItem, renderRow, columns, rowClass, view, setView, meta, setPage }) => (
  <div className="grid gap-6">
    {showFilters && panel}
    <div className="space-y-4 min-w-0">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => setShowFilters((v) => !v)} className="border-[#16233F]/20 text-[#16233F] hover:bg-[#E9ECF2]">
          <Filter className="w-4 h-4 mr-2" />Filters
          {count > 0 && <span className="ml-2 bg-[#16233F] text-white text-xs rounded-full px-2 py-0.5">{count}</span>}
        </Button>
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8]" />
          <Input placeholder={placeholder} value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10 pr-10 rounded-full focus-visible:ring-[#F0B429]" />
          {search && (
            <button onClick={() => setSearch("")} title="Clear" className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#1F2937]"><X className="w-4 h-4" /></button>
          )}
        </div>
        <ViewToggle view={view} setView={setView} />
      </div>
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-2">{chips.map(([label, clear]) => <Chip key={label} label={label} onClear={clear} />)}</div>
      )}
      <h2 className="font-['Oswald'] font-medium text-lg text-[#16233F] flex items-center gap-2 border-b-2 border-dashed border-[#CBD5E1] pb-2">
        <Icon className="w-5 h-5" style={{ color: accent }} />{title}
        <span className="text-xs font-normal text-[#64748B] font-['Inter']">{hint}</span>
      </h2>
      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-[#16233F]" /></div>
      ) : items.length === 0 ? (
        <div className="text-center py-10 text-[#64748B]">{noneText}</div>
      ) : (
        <>
          {view === "cards" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">{items.map(renderItem)}</div>
          ) : (
            <div className="rounded-xl border border-[#E3E7EE] bg-white overflow-hidden">
              <div className={`hidden ${rowClass} bg-[#16233F] text-white text-xs font-semibold`}>
                {columns.map((c) => <span key={c}>{c}</span>)}
              </div>
              <ul className="divide-y divide-[#EEF0F4]">{items.map(renderRow)}</ul>
            </div>
          )}
          <Pagination currentPage={meta.current_page} totalPages={meta.last_page} onPageChange={setPage} totalItems={meta.total} itemsPerPage={ITEMS_PER_PAGE} />
        </>
      )}
    </div>
  </div>
);

const Spec = ({ label, children, mono, danger }) => (
  <div className="min-w-0">
    <dt className="text-[10px] text-[#94A3B8]">{label}</dt>
    <dd className={`text-sm truncate ${mono ? "font-mono text-[#16233F]" : "text-[#1F2937]"} ${danger ? "text-[#C8202F] font-medium" : ""}`}>{children}</dd>
  </div>
);

const ViolationNamesCell = ({ names = [], compact = false }) => {
  if (!names.length) {
    return <span className="text-sm text-[#94A3B8]">None</span>;
  }
  const visible = names.slice(0, 2);
  const extra = names.length - visible.length;
  return (
    <div className="flex flex-wrap items-center gap-1 min-w-0">
      {visible.map((n) => (
        <span
          key={n}
          className={`inline-block max-w-full truncate rounded-full font-medium ${
            compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-xs"
          } bg-[#FBEAE2] text-[#C2541F]`}
          title={n}
        >
          {n}
        </span>
      ))}
      {extra > 0 && (
        <span
          className={`inline-block rounded-full font-semibold bg-[#FBE7E9] text-[#C8202F] ${
            compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-xs"
          }`}
          title={names.join(", ")}
        >
          +{extra}
        </span>
      )}
    </div>
  );
};

/* ============================================================
 *  VIOLATOR DETAILS MODAL (row-click)
 * ============================================================ */
const ViolatorDetailsModal = ({ violatorId, open, onClose }) => {
  const { data, isLoading, error } = useQuery({
    queryKey: ["violator", violatorId],
    queryFn: () => getViolator(violatorId),
    enabled: !!violatorId && open,
    staleTime: 1000 * 30,
  });

  const v = data?.data || data;
  const tickets = v?.tickets || [];
  const violationNames = v?.violation_names || [];

  const getImageUrl = (path) => {
    if (!path) return null;
    if (path.startsWith("http")) return path;
    return `${API_BASE_URL}/storage/${path}`;
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[85vw] max-w-[1100px] max-h-[92vh] overflow-hidden p-0 gap-0">
        <DialogHeader className="px-7 pt-6 pb-5 border-b border-dashed border-[#CBD5E1] bg-white">
          <DialogTitle className="font-['Oswald'] text-2xl text-[#16233F] flex items-center gap-3">
            <span className="w-10 h-10 rounded-lg bg-[#FBF1DC] flex items-center justify-center flex-shrink-0">
              <UserIcon className="w-5 h-5 text-[#92600A]" />
            </span>
            <div>
              <div className="leading-tight">Violator Details</div>
              <div className="text-xs font-normal text-[#64748B] font-['Inter'] mt-0.5">
                {isLoading
                  ? "Loading record…"
                  : v
                  ? `${v.firstname} ${v.lastname} · ${v.license || ""}`
                  : "—"}
              </div>
            </div>
          </DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-[#16233F]" />
          </div>
        ) : error ? (
          <div className="p-8 text-center text-[#C8202F]">
            <AlertCircle className="w-10 h-10 mx-auto mb-2" />
            <p>Failed to load violator: {error.message}</p>
          </div>
        ) : !v ? (
          <div className="p-8 text-center text-[#64748B]">
            <AlertCircle className="w-10 h-10 mx-auto mb-2 text-[#94A3B8]" />
            <p>No record found.</p>
          </div>
        ) : (
          <div className="flex flex-col max-h-[calc(92vh-100px)]">
            <div className="flex-1 overflow-y-auto">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-0">
                {/* LEFT: SUMMARY */}
                <div className="lg:col-span-1 p-7 space-y-6 border-r border-dashed border-[#CBD5E1] bg-[#F8F9FA]">
                  <div className="flex flex-col items-center text-center">
                    {v.profile_photo ? (
                      <img src={getImageUrl(v.profile_photo)} alt={`${v.firstname} ${v.lastname}`}
                        className="w-28 h-28 rounded-full object-cover border-4 border-white shadow-md"
                        onError={(e) => { e.target.style.display = "none"; }} />
                    ) : (
                      <div className="w-28 h-28 rounded-full bg-[#E9ECF2] flex items-center justify-center text-[#16233F] text-3xl font-['Oswald'] font-semibold border-4 border-white shadow-md">
                        {v.firstname?.[0]}{v.lastname?.[0]}
                      </div>
                    )}
                    <p className="font-['Oswald'] text-xl leading-tight text-[#1F2937] mt-4">
                      {v.lastname}, {v.firstname}{v.middlename ? ` ${v.middlename[0]}.` : ""}
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {v.gender} · {v.nationality}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#16233F] text-white uppercase tracking-wider">
                        Violator
                      </span>
                      {violationNames.length >= 3 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FBEAE2] text-[#C2541F] flex items-center gap-1">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          Repeat offender
                        </span>
                      )}
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 gap-y-3">
                    <PreviewRow icon={CreditCard} label="License #" value={v.license || "—"} mono />
                    <PreviewRow
                      icon={CalendarDays}
                      label="License Expiry"
                      value={formatDate(v.expiry)}
                      danger={isExpiringSoon(v.expiry)}
                    />
                    <PreviewRow icon={CalendarDays} label="Birthday" value={formatDate(v.birthday)} />
                    {v.email && <PreviewRow icon={Mail} label="Email" value={v.email} mono />}
                    {v.contact_number && <PreviewRow icon={Phone} label="Contact" value={v.contact_number} mono />}
                    {v.address && <PreviewRow icon={MapPin} label="Address" value={v.address} />}
                  </dl>

                  <div className="rounded-lg bg-[#FBE7E9] border border-[#C8202F]/20 p-3">
                    <p className="text-[10px] text-[#C8202F] uppercase tracking-wider mb-0.5">Violations</p>
                    <p className="text-2xl font-['Oswald'] font-semibold text-[#C8202F] tabular-nums">
                      {v.violations_committed_count ?? 0}
                    </p>
                  </div>

                  <div className="rounded-lg bg-[#16233F] text-white p-3">
                    <p className="text-[10px] text-[#C7CEDB] uppercase tracking-wider mb-0.5">Total Fines</p>
                    <p className="text-xl font-['Oswald'] font-semibold tabular-nums">
                      {formatPeso(v.total_fines)}
                    </p>
                  </div>

                  {v.ticketed_by && (
                    <div>
                      <p className="text-[10px] text-[#94A3B8] uppercase tracking-wider mb-1">Most recently ticketed by</p>
                      <p className="text-sm font-medium text-[#16233F] flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-[#F0B429]" />
                        {v.ticketed_by}
                      </p>
                    </div>
                  )}
                </div>

                {/* RIGHT: TICKETS + VIOLATIONS */}
                <div className="lg:col-span-2 p-7 space-y-6">
                  <section>
                    <div className="flex items-center gap-2 mb-4">
                      <AlertTriangle className="w-4 h-4 text-[#C2541F]" />
                      <h3 className="font-['Oswald'] text-lg text-[#16233F]">
                        Violations Committed
                      </h3>
                      <span className="h-px flex-1 bg-[#E3E7EE]" />
                      <span className="text-xs text-[#64748B]">
                        {violationNames.length} distinct
                      </span>
                    </div>

                    {violationNames.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8F9FA] p-8 text-center">
                        <CheckCircle className="w-10 h-10 text-[#1E8449] mx-auto mb-2" />
                        <p className="text-sm text-[#64748B]">
                          No violations on record — clean record.
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {violationNames.map((n) => (
                          <span
                            key={n}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-sm font-medium bg-[#FBEAE2] text-[#C2541F]"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {n}
                          </span>
                        ))}
                      </div>
                    )}
                  </section>

                  <section>
                    <div className="flex items-center gap-2 mb-4">
                      <TicketIcon className="w-4 h-4 text-[#16233F]" />
                      <h3 className="font-['Oswald'] text-lg text-[#16233F]">
                        Tickets Issued
                      </h3>
                      <span className="h-px flex-1 bg-[#E3E7EE]" />
                      <span className="text-xs text-[#64748B]">
                        {tickets.length} total
                      </span>
                    </div>

                    {tickets.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8F9FA] p-8 text-center">
                        <TicketIcon className="w-10 h-10 text-[#94A3B8] mx-auto mb-2" />
                        <p className="text-sm text-[#64748B]">No tickets on record.</p>
                      </div>
                    ) : (
                      <ol className="relative ml-2 border-l-2 border-dashed border-[#CBD5E1] space-y-4">
                        {tickets.map((t) => {
                          const meta = TICKET_STATUS[t.status] || TICKET_STATUS.issued;
                          return (
                            <li key={t.ticket_id} className="relative pl-6">
                              <span
                                className="absolute -left-[9px] top-3 w-4 h-4 rounded-full border-[3px] border-white ring-2"
                                style={{
                                  background: meta.color,
                                  "--tw-ring-color": meta.color,
                                }}
                              />
                              <div className="rounded-lg border border-[#E3E7EE] bg-white p-4 hover:shadow-md transition-shadow">
                                <div className="flex items-start justify-between gap-3 mb-2 flex-wrap">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-mono text-sm font-semibold text-[#16233F]">
                                        {t.ticket_number}
                                      </span>
                                      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.chip}`}>
                                        {meta.label.toUpperCase()}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-[#64748B] mt-1">
                                      {formatDateTime(t.violation_datetime)}
                                    </p>
                                  </div>
                                  <p className="text-lg font-['Oswald'] font-semibold text-[#C8202F] tabular-nums shrink-0">
                                    {formatPeso(t.total_fine)}
                                  </p>
                                </div>

                                <div className="grid grid-cols-2 md:grid-cols-3 gap-2 pt-2 mt-2 border-t border-dashed border-[#CBD5E1]">
                                  {t.enforcer_name && (
                                    <Spec label="Enforcer">
                                      <span className="flex items-center gap-1">
                                        <Shield className="w-3 h-3 text-[#94A3B8]" />
                                        {t.enforcer_name}
                                      </span>
                                    </Spec>
                                  )}
                                  {t.vehicle_plate && (
                                    <Spec label="Plate">
                                      <span className="flex items-center gap-1">
                                        <Car className="w-3 h-3 text-[#94A3B8]" />
                                        {t.vehicle_plate}
                                      </span>
                                    </Spec>
                                  )}
                                  {t.location && (
                                    <Spec label="Location">
                                      <span className="flex items-center gap-1">
                                        <MapPin className="w-3 h-3 text-[#94A3B8]" />
                                        <span className="truncate">{t.location}</span>
                                      </span>
                                    </Spec>
                                  )}
                                </div>

                                {t.violations?.length > 0 && (
                                  <div className="mt-3 pt-3 border-t border-dashed border-[#CBD5E1]">
                                    <p className="text-[10px] text-[#94A3B8] uppercase tracking-wider mb-1.5">
                                      Violations on this ticket
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                      {t.violations.map((tv, i) => (
                                        <span
                                          key={i}
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#FBEAE2] text-[#C2541F]"
                                        >
                                          {tv.violation_name}
                                          <span className="text-[#C8202F]">· {formatPeso(tv.fine_amount)}</span>
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </section>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 px-7 py-4 border-t border-dashed border-[#CBD5E1] bg-white">
              <p className="text-xs text-[#64748B] flex items-center gap-2">
                <Info className="w-3.5 h-3.5 text-[#94A3B8]" />
                Click outside or press Esc to close.
              </p>
              <Button onClick={onClose} className="bg-[#16233F] hover:bg-[#0F1A2E] min-w-[120px]">
                Close
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

const VehiclesViolators = () => {
  const queryClient = useQueryClient();
  const notify = useAlert();
  const { isAdmin } = useAuth();
  const [view, setView] = useState("list");

  /* ---------------- Violators state ---------------- */
  const [violatorPage, setViolatorPage] = useState(1);
  const [violatorSearchTerm, setViolatorSearchTerm] = useState("");
  const [isViolatorDialogOpen, setIsViolatorDialogOpen] = useState(false);
  const [editingViolator, setEditingViolator] = useState(null);
  const [detailViolatorId, setDetailViolatorId] = useState(null);

  const [violatorFormData, setViolatorFormData] = useState({
    firstname: "",
    middlename: "",
    lastname: "",
    license: "",
    expiry: "",
    birthday: "",
    gender: "Male",
    nationality: "Filipino",
    email: "",
    contact_number: "",
    address: "",
    profile_photo: null,
  });
  const [violatorPhotoPreview, setViolatorPhotoPreview] = useState(null);

  const [violatorShowFilters, setViolatorShowFilters] = useState(false);
  const [violatorFilters, setViolatorFilters] = useState({
    gender: "",
    nationality: "",
    expiry_from: "",
    expiry_to: "",
    created_from: "",
    created_to: "",
    license_expiring: false,
  });

  /* ---------------- Vehicles state ---------------- */
  const [vehiclePage, setVehiclePage] = useState(1);
  const [vehicleSearchTerm, setVehicleSearchTerm] = useState("");
  const [isVehicleDialogOpen, setIsVehicleDialogOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState(null);
  const [vehicleFormData, setVehicleFormData] = useState({
    platenumber: "",
    owner: "",
    make: "",
    model: "",
    color: "",
  });

  const [vehicleShowFilters, setVehicleShowFilters] = useState(false);
  const [vehicleFilters, setVehicleFilters] = useState({
    make: "",
    color: "",
    registration_from: "",
    registration_to: "",
    created_from: "",
    created_to: "",
  });

  const debouncedViolatorSearch = useDebouncedValue(violatorSearchTerm, 350);
  const debouncedVehicleSearch = useDebouncedValue(vehicleSearchTerm, 350);

  useEffect(() => {
    setViolatorPage(1);
  }, [debouncedViolatorSearch, violatorFilters]);

  useEffect(() => {
    setVehiclePage(1);
  }, [debouncedVehicleSearch, vehicleFilters]);

  /* ---------------- Queries ---------------- */
  const {
    data: violatorsResponse,
    isLoading: violatorsLoading,
    isFetching: violatorsFetching,
    refetch: refetchViolators,
    error: violatorsError,
  } = useQuery({
    queryKey: ["violators", violatorPage, debouncedViolatorSearch, violatorFilters],
    queryFn: () =>
      getViolators(violatorPage, ITEMS_PER_PAGE, {
        search: debouncedViolatorSearch || undefined,
        gender: violatorFilters.gender || undefined,
        nationality: violatorFilters.nationality || undefined,
        expiry_from: violatorFilters.expiry_from || undefined,
        expiry_to: violatorFilters.expiry_to || undefined,
        created_from: violatorFilters.created_from || undefined,
        created_to: violatorFilters.created_to || undefined,
      }),
    keepPreviousData: true,
    staleTime: 1000 * 60 * 2,
  });

  const {
    data: vehiclesResponse,
    isLoading: vehiclesLoading,
    isFetching: vehiclesFetching,
    refetch: refetchVehicles,
    error: vehiclesError,
  } = useQuery({
    queryKey: ["vehicles", vehiclePage, debouncedVehicleSearch, vehicleFilters],
    queryFn: () =>
      getVehicles(vehiclePage, ITEMS_PER_PAGE, {
        search: debouncedVehicleSearch || undefined,
        make: vehicleFilters.make || undefined,
        color: vehicleFilters.color || undefined,
        registration_from: vehicleFilters.registration_from || undefined,
        registration_to: vehicleFilters.registration_to || undefined,
        created_from: vehicleFilters.created_from || undefined,
        created_to: vehicleFilters.created_to || undefined,
      }),
    keepPreviousData: true,
    staleTime: 1000 * 60 * 2,
  });

  /* ---------------- Mutations ---------------- */
  const createViolatorMutation = useMutation({
    mutationFn: createViolator,
    onSuccess: () => {
      queryClient.invalidateQueries(["violators"]);
      setIsViolatorDialogOpen(false);
      resetViolatorForm();
      notify.success("Violator created successfully");
    },
    onError: (error) => {
      notify.error(error.response?.data?.message || "Error creating violator");
    },
  });

  const updateViolatorMutation = useMutation({
    mutationFn: ({ id, data }) => updateViolator(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(["violators"]);
      queryClient.invalidateQueries(["violator"]);
      setIsViolatorDialogOpen(false);
      resetViolatorForm();
      notify.success("Violator updated successfully");
    },
    onError: (error) => {
      notify.error(error.response?.data?.message || "Error updating violator");
    },
  });

  const archiveViolatorMutation = useMutation({
    mutationFn: deleteViolator,
    onSuccess: () => {
      queryClient.invalidateQueries(["violators"]);
      queryClient.invalidateQueries(["archives"]);
      notify.success("Violator archived successfully");
    },
    onError: (error) => {
      notify.error(error.response?.data?.message || "Error archiving violator");
    },
  });

  const createVehicleMutation = useMutation({
    mutationFn: createVehicle,
    onSuccess: () => {
      queryClient.invalidateQueries(["vehicles"]);
      setIsVehicleDialogOpen(false);
      resetVehicleForm();
      notify.success("Vehicle created successfully");
    },
    onError: (error) => {
      notify.error(error.response?.data?.message || "Error creating vehicle");
    },
  });

  const updateVehicleMutation = useMutation({
    mutationFn: ({ id, data }) => updateVehicle(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(["vehicles"]);
      setIsVehicleDialogOpen(false);
      resetVehicleForm();
      notify.success("Vehicle updated successfully");
    },
    onError: (error) => {
      notify.error(error.response?.data?.message || "Error updating vehicle");
    },
  });

  const archiveVehicleMutation = useMutation({
    mutationFn: deleteVehicle,
    onSuccess: () => {
      queryClient.invalidateQueries(["vehicles"]);
      queryClient.invalidateQueries(["archives"]);
      notify.success("Vehicle archived successfully");
    },
    onError: (error) => {
      notify.error(error.response?.data?.message || "Error archiving vehicle");
    },
  });

  /* ---------------- Refresh handler (shared) ---------------- */
  const handleRefresh = () => {
    refetchViolators();
    refetchVehicles();
  };

  const isRefreshing = violatorsFetching || vehiclesFetching;

  /* ---------------- Helpers ---------------- */
  const getImageUrl = (profilePhoto) => {
    if (!profilePhoto) return null;
    if (profilePhoto.startsWith("http")) return profilePhoto;
    return `${API_BASE_URL}/storage/${profilePhoto}`;
  };

  const handleViolatorPhotoChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setViolatorFormData({ ...violatorFormData, profile_photo: file });
      const reader = new FileReader();
      reader.onload = (event) => setViolatorPhotoPreview(event.target.result);
      reader.readAsDataURL(file);
    }
  };

  const handleViolatorSubmit = (e) => {
    e.preventDefault();
    const formData = new FormData();
    Object.keys(violatorFormData).forEach((key) => {
      const value = violatorFormData[key];
      if (key === "profile_photo") {
        if (value instanceof File) formData.append(key, value);
      } else if (value !== null && value !== undefined && value !== "") {
        formData.append(key, String(value));
      }
    });

    if (editingViolator) {
      updateViolatorMutation.mutate({
        id: editingViolator.violator_id,
        data: formData,
      });
    } else {
      createViolatorMutation.mutate(formData);
    }
  };

  const handleArchiveViolator = async (id) => {
    const ok = await notify.confirm(
      "Archive this violator? You can restore it later from the Archives page.",
      { destructive: true, confirmText: "Archive" },
    );
    if (ok) archiveViolatorMutation.mutate(id);
  };

  const handleEditViolator = (violator) => {
    setEditingViolator(violator);
    setViolatorFormData({
      firstname: violator.firstname || "",
      middlename: violator.middlename || "",
      lastname: violator.lastname || "",
      license: violator.license || "",
      expiry: violator.expiry ? String(violator.expiry).slice(0, 10) : "",
      birthday: violator.birthday ? String(violator.birthday).slice(0, 10) : "",
      gender: violator.gender || "Male",
      nationality: violator.nationality || "Filipino",
      email: violator.email || "",
      contact_number: violator.contact_number || "",
      address: violator.address || "",
      profile_photo: null,
    });
    setViolatorPhotoPreview(getImageUrl(violator.profile_photo));
    setIsViolatorDialogOpen(true);
  };

  const resetViolatorForm = () => {
    setEditingViolator(null);
    setViolatorFormData({
      firstname: "",
      middlename: "",
      lastname: "",
      license: "",
      expiry: "",
      birthday: "",
      gender: "Male",
      nationality: "Filipino",
      email: "",
      contact_number: "",
      address: "",
      profile_photo: null,
    });
    setViolatorPhotoPreview(null);
  };

  const handleVehicleSubmit = (e) => {
    e.preventDefault();
    if (editingVehicle) {
      updateVehicleMutation.mutate({
        id: editingVehicle.vehicle_id,
        data: vehicleFormData,
      });
    } else {
      createVehicleMutation.mutate(vehicleFormData);
    }
  };

  const handleArchiveVehicle = async (id) => {
    const ok = await notify.confirm(
      "Archive this vehicle? You can restore it later from the Archives page.",
      { destructive: true, confirmText: "Archive" },
    );
    if (ok) archiveVehicleMutation.mutate(id);
  };

  const handleEditVehicle = (vehicle) => {
    setEditingVehicle(vehicle);
    setVehicleFormData({
      platenumber: vehicle.platenumber || "",
      owner: vehicle.owner || "",
      make: vehicle.make || "",
      model: vehicle.model || "",
      color: vehicle.color || "",
    });
    setIsVehicleDialogOpen(true);
  };

  const resetVehicleForm = () => {
    setEditingVehicle(null);
    setVehicleFormData({
      platenumber: "",
      owner: "",
      make: "",
      model: "",
      color: "",
    });
  };

  const clearViolatorFilters = () =>
    setViolatorFilters({
      gender: "",
      nationality: "",
      expiry_from: "",
      expiry_to: "",
      created_from: "",
      created_to: "",
      license_expiring: false,
    });

  const clearVehicleFilters = () =>
    setVehicleFilters({
      make: "",
      color: "",
      registration_from: "",
      registration_to: "",
      created_from: "",
      created_to: "",
    });

  const applyViolatorPreset = (days) => {
    setViolatorFilters((prev) => ({
      ...prev,
      created_from: daysAgoISO(days),
      created_to: daysAgoISO(0),
    }));
  };

  const applyVehiclePreset = (days) => {
    setVehicleFilters((prev) => ({
      ...prev,
      created_from: daysAgoISO(days),
      created_to: daysAgoISO(0),
    }));
  };

  const violatorActiveFilterCount = useMemo(() => {
    let c = 0;
    Object.values(violatorFilters).forEach((v) => {
      if (v) c++;
    });
    if (violatorSearchTerm) c++;
    return c;
  }, [violatorFilters, violatorSearchTerm]);

  const vehicleActiveFilterCount = useMemo(() => {
    let c = 0;
    Object.values(vehicleFilters).forEach((v) => {
      if (v) c++;
    });
    if (vehicleSearchTerm) c++;
    return c;
  }, [vehicleFilters, vehicleSearchTerm]);

  /* ---------------- Derived ---------------- */
  const violatorsMeta = getMeta(violatorsResponse);
  const vehiclesMeta = getMeta(vehiclesResponse);
  const violators = getDataArray(violatorsResponse);
  const vehicles = getDataArray(vehiclesResponse);
  const isLoading = violatorsLoading || vehiclesLoading;

  const filteredViolators = useMemo(() => {
    const term = debouncedViolatorSearch.trim().toLowerCase();

    let list = violators;

    if (violatorFilters.license_expiring) {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() + 90);
      list = list.filter((v) => {
        if (!v.expiry) return false;
        const exp = new Date(v.expiry);
        return exp <= cutoff;
      });
    }

    const matching = term
      ? list.filter((v) => {
        const haystack = [
          v.firstname,
          v.middlename,
          v.lastname,
          v.license,
          v.nationality,
          v.email,
          v.contact_number,
          v.gender,
          v.ticketed_by,
          ...(v.violation_names || []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(term);
      })
      : list;

    return [...matching].sort(byFields("lastname", "firstname"));
  }, [violators, debouncedViolatorSearch, violatorFilters.license_expiring]);

  const filteredVehicles = useMemo(() => {
    const term = debouncedVehicleSearch.trim().toLowerCase();

    const matching = term
      ? vehicles.filter((v) => {
        const haystack = [v.platenumber, v.owner, v.make, v.model, v.color]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(term);
      })
      : vehicles;

    return [...matching].sort(byFields("platenumber"));
  }, [vehicles, debouncedVehicleSearch]);

  /* ---------------- Early returns ---------------- */
  if (violatorsError || vehiclesError) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <p className="text-[#C8202F] mb-4">
          Error loading data:{" "}
          {violatorsError?.message || vehiclesError?.message}
        </p>
        <Button
          onClick={handleRefresh}
          variant="outline"
          className="border-[#16233F]/20 text-[#16233F] hover:bg-[#E9ECF2]"
        >
          <RefreshCw className="w-4 h-4 mr-2" />
          Retry
        </Button>
      </div>
    );
  }

  if (isLoading && !violatorsResponse && !vehiclesResponse) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-[#16233F]" />
      </div>
    );
  }

  const setVF = (patch) => setViolatorFilters((p) => ({ ...p, ...patch }));
  const setVhF = (patch) => setVehicleFilters((p) => ({ ...p, ...patch }));
  const range = (a, b) => `${a || "…"} → ${b || "…"}`;

  const vChips = [
    violatorSearchTerm && [`Search: ${violatorSearchTerm}`, () => setViolatorSearchTerm("")],
    violatorFilters.gender && [`Gender: ${violatorFilters.gender}`, () => setVF({ gender: "" })],
    violatorFilters.nationality && [`Nationality: ${violatorFilters.nationality}`, () => setVF({ nationality: "" })],
    (violatorFilters.expiry_from || violatorFilters.expiry_to) && [`Expiry: ${range(violatorFilters.expiry_from, violatorFilters.expiry_to)}`, () => setVF({ expiry_from: "", expiry_to: "" })],
    violatorFilters.license_expiring && ["Expiring within 90 days", () => setVF({ license_expiring: false })],
    (violatorFilters.created_from || violatorFilters.created_to) && [`Added: ${range(violatorFilters.created_from, violatorFilters.created_to)}`, () => setVF({ created_from: "", created_to: "" })],
  ].filter(Boolean);

  const vhChips = [
    vehicleSearchTerm && [`Search: ${vehicleSearchTerm}`, () => setVehicleSearchTerm("")],
    vehicleFilters.make && [`Make: ${vehicleFilters.make}`, () => setVhF({ make: "" })],
    vehicleFilters.color && [`Color: ${vehicleFilters.color}`, () => setVhF({ color: "" })],
    (vehicleFilters.registration_from || vehicleFilters.registration_to) && [`Reg. expiry: ${range(vehicleFilters.registration_from, vehicleFilters.registration_to)}`, () => setVhF({ registration_from: "", registration_to: "" })],
    (vehicleFilters.created_from || vehicleFilters.created_to) && [`Added: ${range(vehicleFilters.created_from, vehicleFilters.created_to)}`, () => setVhF({ created_from: "", created_to: "" })],
  ].filter(Boolean);

  const violatorPanel = (
    <FilterShell title="Filter Violators" onClose={() => setViolatorShowFilters(false)} onReset={clearViolatorFilters}>
      <div>
        <L>Gender</L>
        <select className="flex h-10 w-full rounded-md border border-input bg-white px-3 py-2 text-sm text-[#1F2937] focus-visible:ring-[#F0B429]"
          value={violatorFilters.gender} onChange={(e) => setVF({ gender: e.target.value })}>
          {GENDER_OPTIONS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
        </select>
      </div>
      <div>
        <L>Nationality</L>
        <Input placeholder="e.g., Filipino" value={violatorFilters.nationality} onChange={(e) => setVF({ nationality: e.target.value })} className="focus-visible:ring-[#F0B429]" />
      </div>
      <div>
        <L icon={Calendar}>License expiry range</L>
        <DateRange from={violatorFilters.expiry_from} to={violatorFilters.expiry_to} onFrom={(v) => setVF({ expiry_from: v })} onTo={(v) => setVF({ expiry_to: v })} />
        <label className="flex items-center gap-2 text-sm text-[#92600A] cursor-pointer mt-3">
          <input type="checkbox" checked={violatorFilters.license_expiring} onChange={(e) => setVF({ license_expiring: e.target.checked })} className="w-4 h-4 accent-[#92600A]" />
          Expiring within 90 days
        </label>
      </div>
      <div>
        <L>Added to system</L>
        <DateRange from={violatorFilters.created_from} to={violatorFilters.created_to} onFrom={(v) => setVF({ created_from: v })} onTo={(v) => setVF({ created_to: v })} />
        <Quick apply={applyViolatorPreset} />
      </div>
    </FilterShell>
  );

  const vehiclePanel = (
    <FilterShell title="Filter Vehicles" onClose={() => setVehicleShowFilters(false)} onReset={clearVehicleFilters}>
      <div>
        <L icon={Tag}>Make</L>
        <Input placeholder="e.g., Toyota" value={vehicleFilters.make} onChange={(e) => setVhF({ make: e.target.value })} className="focus-visible:ring-[#F0B429]" />
      </div>
      <div>
        <L icon={Palette}>Color</L>
        <Input placeholder="e.g., White" value={vehicleFilters.color} onChange={(e) => setVhF({ color: e.target.value })} className="focus-visible:ring-[#F0B429]" />
      </div>
      <div>
        <L icon={Calendar}>Registration expiry range</L>
        <DateRange from={vehicleFilters.registration_from} to={vehicleFilters.registration_to} onFrom={(v) => setVhF({ registration_from: v })} onTo={(v) => setVhF({ registration_to: v })} />
      </div>
      <div>
        <L>Added to system</L>
        <DateRange from={vehicleFilters.created_from} to={vehicleFilters.created_to} onFrom={(v) => setVhF({ created_from: v })} onTo={(v) => setVhF({ created_to: v })} />
        <Quick apply={applyVehiclePreset} />
      </div>
    </FilterShell>
  );

  const tiles = [
    { value: "violators", label: "Violators", icon: Users, total: violatorsMeta.total || 0 },
    { value: "vehicles", label: "Vehicles", icon: Car, total: vehiclesMeta.total || 0 },
  ];

  return (
    <div className="space-y-6 font-['Inter']">
      <header className="relative overflow-hidden rounded-2xl bg-[#16233F] text-white px-6 py-7 flex flex-wrap items-center justify-between gap-4">
        <div className="absolute inset-0 opacity-[0.07] pointer-events-none" style={{ backgroundImage: "repeating-linear-gradient(115deg, transparent 0 40px, #F0B429 40px 42px)" }} />
        <div className="relative">
          <h1 className="text-4xl font-['Oswald'] font-semibold tracking-tight">Vehicles &amp; Violators</h1>
          <p className="text-[#C7CEDB] text-sm mt-1">Manage vehicle and violator records</p>
        </div>
        <Button
          onClick={handleRefresh}
          variant="outline"
          disabled={isRefreshing}
          className="relative bg-transparent border-white/30 text-white hover:bg-white/10 hover:text-white disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 mr-2 ${isRefreshing ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </header>

      <Tabs defaultValue="violators" className="space-y-6">
        <TabsList className="grid grid-cols-2 gap-3 h-auto bg-transparent p-0">
          {tiles.map((t) => (
            <TabsTrigger key={t.value} value={t.value}
              className="group justify-between gap-3 rounded-xl border border-[#E3E7EE] bg-white px-5 py-4 text-[#16233F] shadow-none transition-all hover:border-[#16233F]/40 data-[state=active]:bg-[#16233F] data-[state=active]:text-white data-[state=active]:border-[#16233F] data-[state=active]:shadow-lg">
              <span className="flex items-center gap-3 text-base font-['Oswald'] font-medium"><t.icon className="w-5 h-5" />{t.label}</span>
              <span className="text-3xl font-['Oswald'] font-semibold tabular-nums">{t.total}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="violators" className="mt-0">
          <Section title="Violators List" hint="(click a row for details)" icon={Users} accent="#F0B429"
            placeholder="Search by name, license, violation, enforcer..." search={violatorSearchTerm} setSearch={setViolatorSearchTerm}
            showFilters={violatorShowFilters} setShowFilters={setViolatorShowFilters} count={violatorActiveFilterCount}
            panel={violatorPanel} chips={vChips} loading={violatorsLoading} items={filteredViolators}
            noneText={violatorActiveFilterCount > 0 ? "No violators match the current filters." : "No violators found."}
            meta={violatorsMeta} setPage={setViolatorPage}
            view={view} setView={setView} rowClass={VIOLATOR_ROW}
            columns={["Name", "License #", "Expiry", "Gender", "Nationality", "Violations", "Ticketed By", "Actions"]}
            renderRow={(v) => {
              const soon = isExpiringSoon(v.expiry);
              const names = v.violation_names || [];
              const isRepeat = names.length >= 3;
              return (
                <li
                  key={v.violator_id}
                  onClick={(e) => {
                    // Don't open modal when clicking action buttons
                    if (e.target.closest("button")) return;
                    setDetailViolatorId(v.violator_id);
                  }}
                  className={`flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 border-l-4 hover:bg-[#F8F9FB] transition-colors ${VIOLATOR_ROW}`}
                  style={{ borderLeftColor: soon ? "#C8202F" : isRepeat ? "#C2541F" : "transparent" }}
                >
                  <div className="flex items-center gap-3 min-w-0 w-full md:w-auto">
                    {v.profile_photo ? (
                      <img src={getImageUrl(v.profile_photo)} alt={`${v.firstname} ${v.lastname}`}
                        className="w-10 h-10 shrink-0 rounded-full object-cover border border-[#E9ECF2]"
                        onError={(e) => { e.target.src = ""; e.target.alt = "No photo"; }} />
                    ) : (
                      <div className="w-10 h-10 shrink-0 rounded-full bg-[#E9ECF2] flex items-center justify-center text-[#16233F] text-xs font-bold">{v.firstname?.[0]}{v.lastname?.[0]}</div>
                    )}
                    <div className="min-w-0">
                      <span className="block font-medium text-[#1F2937] truncate">{v.lastname}, {v.firstname}{v.middlename ? ` ${v.middlename[0]}.` : ""}</span>
                      {(v.contact_number || v.email) && (
                        <span className="block text-xs text-[#64748B] truncate" title={[v.contact_number, v.email].filter(Boolean).join(" · ")}>
                          {[v.contact_number, v.email].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="font-mono text-sm text-[#16233F]"><i className="md:hidden not-italic text-[10px] text-[#94A3B8] mr-1">License #</i>{v.license}</span>
                  <span className={`text-sm ${soon ? "text-[#C8202F] font-medium" : "text-[#1F2937]"}`}><i className="md:hidden not-italic text-[10px] text-[#94A3B8] mr-1">Expiry</i>{new Date(v.expiry).toLocaleDateString()}{soon && <span className="ml-1 text-[10px]">⚠</span>}</span>
                  <span className="text-sm text-[#1F2937]"><i className="md:hidden not-italic text-[10px] text-[#94A3B8] mr-1">Gender</i>{v.gender}</span>
                  <span className="text-sm text-[#1F2937]"><i className="md:hidden not-italic text-[10px] text-[#94A3B8] mr-1">Nationality</i>{v.nationality}</span>
                  <span className="min-w-0">
                    <i className="md:hidden not-italic text-[10px] text-[#94A3B8] mr-1">Violations</i>
                    <ViolationNamesCell names={names} />
                  </span>
                  <span className="text-sm text-[#1F2937] truncate">
                    <i className="md:hidden not-italic text-[10px] text-[#94A3B8] mr-1">Ticketed By</i>
                    {v.ticketed_by || <span className="text-[#94A3B8]">—</span>}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <ActionButton icon={Pencil} variant="primary" onClick={() => handleEditViolator(v)}>Edit</ActionButton>
                    {isAdmin() && <ActionButton icon={Archive} variant="danger" onClick={() => handleArchiveViolator(v.violator_id)}>Archive</ActionButton>}
                  </div>
                </li>
              );
            }}
            renderItem={(v) => {
              const soon = isExpiringSoon(v.expiry);
              const names = v.violation_names || [];
              const isRepeat = names.length >= 3;
              return (
                <article
                  key={v.violator_id}
                  onClick={(e) => {
                    if (e.target.closest("button")) return;
                    setDetailViolatorId(v.violator_id);
                  }}
                  className="rounded-xl bg-white border border-[#E3E7EE] overflow-hidden hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
                >
                  <div className="h-2" style={{ background: soon ? "#C8202F" : isRepeat ? "#C2541F" : "#F0B429" }} />
                  <div className="p-4 flex gap-4">
                    {v.profile_photo ? (
                      <img src={getImageUrl(v.profile_photo)} alt={`${v.firstname} ${v.lastname}`}
                        className="w-20 h-24 shrink-0 rounded-md object-cover border border-[#E9ECF2]"
                        onError={(e) => { e.target.src = ""; e.target.alt = "No photo"; }} />
                    ) : (
                      <div className="w-20 h-24 shrink-0 rounded-md bg-[#E9ECF2] flex items-center justify-center text-[#16233F] text-xl font-['Oswald'] font-semibold">
                        {v.firstname?.[0]}{v.lastname?.[0]}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-['Oswald'] text-lg leading-tight text-[#1F2937]">
                        {v.lastname}, {v.firstname}{v.middlename ? ` ${v.middlename[0]}.` : ""}
                      </p>
                      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 mt-3">
                        <Spec label="License #" mono>{v.license}</Spec>
                        <Spec label="Expiry" danger={soon}>{new Date(v.expiry).toLocaleDateString()}{soon && <span className="ml-1 text-[10px]">⚠</span>}</Spec>
                        <Spec label="Gender">{v.gender}</Spec>
                        <Spec label="Nationality">{v.nationality}</Spec>
                        <Spec label="Ticketed By">{v.ticketed_by || <span className="text-[#94A3B8]">—</span>}</Spec>
                        <Spec label="Contact" mono>{v.contact_number || <span className="text-[#94A3B8]">—</span>}</Spec>
                        <div className="col-span-2 min-w-0">
                          <Spec label="Email">{v.email ? <span title={v.email}>{v.email}</span> : <span className="text-[#94A3B8]">—</span>}</Spec>
                        </div>
                        <div className="col-span-2 min-w-0">
                          <Spec label="Address">{v.address ? <span title={v.address}>{v.address}</span> : <span className="text-[#94A3B8]">—</span>}</Spec>
                        </div>
                      </dl>
                      <div className="mt-3">
                        <p className="text-[10px] text-[#94A3B8] uppercase tracking-wider mb-1.5">
                          Violations {names.length > 0 && <span className="text-[#C2541F]">· {names.length}</span>}
                        </p>
                        <ViolationNamesCell names={names} />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 px-4 pb-4">
                    <ActionButton icon={Pencil} variant="primary" onClick={() => handleEditViolator(v)}>Edit</ActionButton>
                    {isAdmin() && <ActionButton icon={Archive} variant="danger" onClick={() => handleArchiveViolator(v.violator_id)}>Archive</ActionButton>}
                  </div>
                </article>
              );
            }} />
        </TabsContent>

        <TabsContent value="vehicles" className="mt-0">
          <Section title="Vehicles List" hint="(alphabetical by plate)" icon={Car} accent="#1E8449"
            placeholder="Search by plate, owner, make, or color..." search={vehicleSearchTerm} setSearch={setVehicleSearchTerm}
            showFilters={vehicleShowFilters} setShowFilters={setVehicleShowFilters} count={vehicleActiveFilterCount}
            panel={vehiclePanel} chips={vhChips} loading={vehiclesLoading} items={filteredVehicles}
            noneText={vehicleActiveFilterCount > 0 ? "No vehicles match the current filters." : "No vehicles found."}
            meta={vehiclesMeta} setPage={setVehiclePage}
            view={view} setView={setView} rowClass={VEHICLE_ROW}
            columns={["Plate Number", "Owner", "Make", "Model", "Color", "Actions"]}
            renderRow={(v) => (
              <li key={v.vehicle_id} className={`flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-[#F8F9FB] transition-colors ${VEHICLE_ROW}`}>
                <span className="justify-self-start rounded border-2 border-[#16233F] bg-[#FFF6D6] px-2.5 py-1 font-mono text-sm font-bold tracking-widest text-[#16233F]">{v.platenumber}</span>
                <span className="text-sm text-[#1F2937]"><i className="md:hidden not-italic text-[10px] text-[#94A3B8] mr-1">Owner</i>{v.owner}</span>
                <span className="text-sm text-[#1F2937]"><i className="md:hidden not-italic text-[10px] text-[#94A3B8] mr-1">Make</i>{v.make || "-"}</span>
                <span className="text-sm text-[#1F2937]"><i className="md:hidden not-italic text-[10px] text-[#94A3B8] mr-1">Model</i>{v.model || "-"}</span>
                <span className="text-sm text-[#1F2937]"><i className="md:hidden not-italic text-[10px] text-[#94A3B8] mr-1">Color</i>{v.color || "-"}</span>
                <div className="flex flex-wrap gap-2">
                  <ActionButton icon={Pencil} variant="primary" onClick={() => handleEditVehicle(v)}>Edit</ActionButton>
                  <ActionButton icon={Archive} variant="danger" onClick={() => handleArchiveVehicle(v.vehicle_id)}>Archive</ActionButton>
                </div>
              </li>
            )}
            renderItem={(v) => (
              <article key={v.vehicle_id} className="rounded-xl bg-white border border-[#E3E7EE] p-4 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200">
                <div className="rounded-md border-2 border-[#16233F] bg-[#FFF6D6] py-2 text-center font-mono text-xl font-bold tracking-[0.25em] text-[#16233F]">{v.platenumber}</div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-3 mt-4">
                  <Spec label="Owner">{v.owner}</Spec>
                  <Spec label="Make">{v.make || "-"}</Spec>
                  <Spec label="Model">{v.model || "-"}</Spec>
                  <Spec label="Color">{v.color || "-"}</Spec>
                </dl>
                <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-dashed border-[#CBD5E1]">
                  <ActionButton icon={Pencil} variant="primary" onClick={() => handleEditVehicle(v)}>Edit</ActionButton>
                  <ActionButton icon={Archive} variant="danger" onClick={() => handleArchiveVehicle(v.vehicle_id)}>Archive</ActionButton>
                </div>
              </article>
            )} />
        </TabsContent>
      </Tabs>

      {/* -------- Violator details modal (row click) -------- */}
      <ViolatorDetailsModal
        violatorId={detailViolatorId}
        open={!!detailViolatorId}
        onClose={() => setDetailViolatorId(null)}
      />

      {/* -------- Violator add/edit dialog -------- */}
      <Dialog
        open={isViolatorDialogOpen}
        onOpenChange={(open) => {
          setIsViolatorDialogOpen(open);
          if (!open) resetViolatorForm();
        }}
      >
        <DialogContent className="w-[70vw] max-w-[1100px] max-h-[90vh] overflow-hidden p-0 gap-0">
          <DialogHeader className="px-7 pt-6 pb-5 border-b border-dashed border-[#CBD5E1] bg-white">
            <DialogTitle className="font-['Oswald'] text-2xl text-[#16233F] flex items-center gap-3">
              <span className="w-10 h-10 rounded-lg bg-[#FBF1DC] flex items-center justify-center flex-shrink-0">
                {editingViolator ? <Pencil className="w-5 h-5 text-[#92600A]" /> : <UserIcon className="w-5 h-5 text-[#92600A]" />}
              </span>
              <div>
                <div className="leading-tight">{editingViolator ? 'Edit Violator' : 'Add New Violator'}</div>
                <div className="text-xs font-normal text-[#64748B] font-['Inter'] mt-0.5">
                  {editingViolator ? `Update the details for ${editingViolator.firstname} ${editingViolator.lastname}` : 'Register a new violator and their license details'}
                </div>
              </div>
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleViolatorSubmit} className="flex flex-col max-h-[calc(90vh-100px)]">
            <div className="flex-1 overflow-y-auto">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-0">
                <div className="lg:col-span-2 p-7 space-y-7 border-r border-dashed border-[#CBD5E1]">
                  <section>
                    <div className="flex items-center gap-2 mb-4">
                      <UserIcon className="w-4 h-4 text-[#F0B429]" />
                      <h3 className="font-['Oswald'] text-lg text-[#16233F]">Photo</h3>
                      <span className="h-px flex-1 bg-[#E3E7EE]" />
                    </div>
                    <div className="flex items-center gap-5">
                      {violatorPhotoPreview ? (
                        <div className="relative flex-shrink-0">
                          <img src={violatorPhotoPreview} alt="Preview" className="w-24 h-24 rounded-full object-cover border-4 border-white shadow-md" />
                          <button type="button" className="absolute -top-1 -right-1 bg-[#C8202F] text-white rounded-full p-1 hover:bg-[#A01622]"
                            onClick={() => { setViolatorPhotoPreview(null); setViolatorFormData({ ...violatorFormData, profile_photo: null }); }}
                            aria-label="Remove photo">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="w-24 h-24 flex-shrink-0 rounded-full bg-[#E9ECF2] flex items-center justify-center text-[#16233F] text-2xl font-['Oswald'] font-semibold border-4 border-white shadow-md">
                          {violatorFormData.firstname?.[0] || '?'}{violatorFormData.lastname?.[0] || ''}
                        </div>
                      )}
                      <div className="flex-1">
                        <label htmlFor="violator_photo_input" className="flex items-center justify-center gap-2 px-4 py-2.5 border-2 border-dashed border-[#CBD5E1] rounded-lg cursor-pointer hover:border-[#16233F] hover:bg-[#F8F9FA] transition-colors">
                          <Car className="w-4 h-4 text-[#64748B]" />
                          <span className="text-sm font-medium text-[#64748B]">{violatorPhotoPreview ? 'Change Photo' : 'Upload Photo'}</span>
                          <input id="violator_photo_input" type="file" accept="image/*" onChange={handleViolatorPhotoChange} className="hidden" />
                        </label>
                        <p className="text-[11px] text-[#94A3B8] mt-1.5">JPG or PNG up to 2&nbsp;MB. Face should be clearly visible.</p>
                      </div>
                    </div>
                  </section>

                  <section>
                    <div className="flex items-center gap-2 mb-4">
                      <IdCard className="w-4 h-4 text-[#F0B429]" />
                      <h3 className="font-['Oswald'] text-lg text-[#16233F]">Identity</h3>
                      <span className="h-px flex-1 bg-[#E3E7EE]" />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-[#16233F] mb-1.5 block">First Name <span className="text-[#C8202F]">*</span></label>
                        <Input value={violatorFormData.firstname} onChange={(e) => setViolatorFormData({ ...violatorFormData, firstname: e.target.value })} required className="focus-visible:ring-[#F0B429] h-11" />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-[#16233F] mb-1.5 block">Middle Name</label>
                        <Input value={violatorFormData.middlename} onChange={(e) => setViolatorFormData({ ...violatorFormData, middlename: e.target.value })} className="focus-visible:ring-[#F0B429] h-11" />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-[#16233F] mb-1.5 block">Last Name <span className="text-[#C8202F]">*</span></label>
                        <Input value={violatorFormData.lastname} onChange={(e) => setViolatorFormData({ ...violatorFormData, lastname: e.target.value })} required className="focus-visible:ring-[#F0B429] h-11" />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                      <div>
                        <label className="text-xs font-semibold text-[#16233F] mb-1.5 block">Gender</label>
                        <select className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:ring-[#F0B429]"
                          value={violatorFormData.gender} onChange={(e) => setViolatorFormData({ ...violatorFormData, gender: e.target.value })}>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-[#16233F] mb-1.5 block">Nationality</label>
                        <Input value={violatorFormData.nationality} onChange={(e) => setViolatorFormData({ ...violatorFormData, nationality: e.target.value })} className="focus-visible:ring-[#F0B429] h-11" />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-[#16233F] mb-1.5 flex items-center gap-1.5">
                          <CalendarDays className="w-3.5 h-3.5 text-[#92600A]" />
                          Birthday <span className="text-[#C8202F]">*</span>
                        </label>
                        <Input type="date" value={violatorFormData.birthday} onChange={(e) => setViolatorFormData({ ...violatorFormData, birthday: e.target.value })} required className="focus-visible:ring-[#F0B429] h-11" />
                      </div>
                    </div>
                  </section>

                  <section>
                    <div className="flex items-center gap-2 mb-4">
                      <Phone className="w-4 h-4 text-[#F0B429]" />
                      <h3 className="font-['Oswald'] text-lg text-[#16233F]">Contact</h3>
                      <span className="h-px flex-1 bg-[#E3E7EE]" />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-[#16233F] mb-1.5 block">Contact Number <span className="text-[#C8202F]">*</span></label>
                        <Input
                          type="tel"
                          inputMode="tel"
                          placeholder="09123456789"
                          value={violatorFormData.contact_number}
                          onChange={(e) => setViolatorFormData({ ...violatorFormData, contact_number: e.target.value.replace(/[\s-]/g, "") })}
                          required
                          pattern="^(09|\+639)\d{9}$"
                          title="Use a mobile number like 09123456789 or +639123456789"
                          maxLength={20}
                          className="focus-visible:ring-[#F0B429] h-11 font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-[#16233F] mb-1.5 block">Email <span className="text-[#94A3B8] font-normal">(optional)</span></label>
                        <Input
                          type="email"
                          placeholder="juan@email.com"
                          value={violatorFormData.email}
                          onChange={(e) => setViolatorFormData({ ...violatorFormData, email: e.target.value })}
                          maxLength={100}
                          className="focus-visible:ring-[#F0B429] h-11"
                        />
                      </div>
                    </div>
                    <div className="mt-4">
                      <label className="text-xs font-semibold text-[#16233F] mb-1.5 block">Address <span className="text-[#C8202F]">*</span></label>
                      <Input
                        placeholder="Street, Barangay, City"
                        value={violatorFormData.address}
                        onChange={(e) => setViolatorFormData({ ...violatorFormData, address: e.target.value })}
                        required
                        minLength={5}
                        maxLength={500}
                        className="focus-visible:ring-[#F0B429] h-11"
                      />
                    </div>
                  </section>

                  <section>
                    <div className="flex items-center gap-2 mb-4">
                      <CreditCard className="w-4 h-4 text-[#F0B429]" />
                      <h3 className="font-['Oswald'] text-lg text-[#16233F]">License</h3>
                      <span className="h-px flex-1 bg-[#E3E7EE]" />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-[#16233F] mb-1.5 block">License Number <span className="text-[#C8202F]">*</span></label>
                        <Input value={violatorFormData.license} onChange={(e) => setViolatorFormData({ ...violatorFormData, license: e.target.value.toUpperCase() })} required className="focus-visible:ring-[#F0B429] h-11 font-mono tracking-wider" />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-[#16233F] mb-1.5 flex items-center gap-1.5">
                          <CalendarDays className="w-3.5 h-3.5 text-[#92600A]" />
                          Expiry Date <span className="text-[#C8202F]">*</span>
                        </label>
                        <Input type="date" value={violatorFormData.expiry} onChange={(e) => setViolatorFormData({ ...violatorFormData, expiry: e.target.value })} required className="focus-visible:ring-[#F0B429] h-11" />
                        {violatorFormData.expiry && new Date(violatorFormData.expiry) <= new Date() && (
                          <p className="text-xs text-[#C8202F] mt-1.5 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" />
                            This license has already expired.
                          </p>
                        )}
                      </div>
                    </div>
                  </section>
                </div>

                <div className="p-7 space-y-6 bg-[#F8F9FA]">
                  <section>
                    <div className="flex items-center gap-2 mb-3">
                      <CheckCircle className="w-4 h-4 text-[#1E8449]" />
                      <h3 className="font-['Oswald'] text-lg text-[#16233F]">Preview</h3>
                    </div>
                    <div className="rounded-xl bg-white border border-[#E3E7EE] overflow-hidden">
                      <div className="h-1.5" style={{ background: '#F0B429' }} />
                      <div className="p-4">
                        <div className="flex items-center gap-3">
                          {violatorPhotoPreview ? (
                            <img src={violatorPhotoPreview} alt="" className="w-12 h-12 rounded-full object-cover border border-[#E9ECF2] flex-shrink-0" />
                          ) : (
                            <div className="w-12 h-12 rounded-full bg-[#E9ECF2] flex items-center justify-center text-[#16233F] text-base font-bold flex-shrink-0">
                              {violatorFormData.firstname?.[0] || '?'}{violatorFormData.lastname?.[0] || ''}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-['Oswald'] text-base leading-tight text-[#1F2937] truncate">
                              {violatorFormData.lastname || 'Lastname'}{violatorFormData.firstname ? `, ${violatorFormData.firstname}` : ''}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              {violatorFormData.gender}{violatorFormData.nationality ? ` · ${violatorFormData.nationality}` : ''}
                            </p>
                          </div>
                        </div>
                        <dl className="grid grid-cols-1 gap-y-3 mt-4">
                          <PreviewRow icon={CreditCard} label="License" value={violatorFormData.license || '—'} mono />
                          <PreviewRow icon={CalendarDays} label="Expiry" value={violatorFormData.expiry ? new Date(violatorFormData.expiry).toLocaleDateString() : '—'} danger={violatorFormData.expiry && new Date(violatorFormData.expiry) <= new Date()} />
                          <PreviewRow icon={CalendarDays} label="Birthday" value={violatorFormData.birthday ? new Date(violatorFormData.birthday).toLocaleDateString() : '—'} />
                          <PreviewRow icon={Phone} label="Contact" value={violatorFormData.contact_number || '—'} mono />
                          <PreviewRow icon={Mail} label="Email" value={violatorFormData.email || '—'} mono />
                          <PreviewRow icon={MapPin} label="Address" value={violatorFormData.address || '—'} />
                        </dl>
                      </div>
                    </div>
                  </section>

                  <section className="rounded-xl border border-[#F0B429]/30 bg-[#FBF1DC] p-4">
                    <div className="flex items-start gap-2.5">
                      <Info className="w-4 h-4 text-[#92600A] mt-0.5 flex-shrink-0" />
                      <div className="text-xs text-[#92600A] leading-relaxed">
                        <p className="font-semibold mb-1">Reminders</p>
                        <ul className="space-y-1 list-disc list-inside">
                          <li>License numbers must be unique — a duplicate will be rejected by the server.</li>
                          <li>Use uppercase letters for the license number; the field normalises automatically.</li>
                          <li>A profile photo makes it easier to identify the violator during enforcement.</li>
                        </ul>
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 px-7 py-4 border-t border-dashed border-[#CBD5E1] bg-white">
              <div className="text-xs text-[#64748B] flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-[#94A3B8]" />
                {!violatorFormData.firstname || !violatorFormData.lastname ? (
                  <span>First and last name are required.</span>
                ) : !violatorFormData.license ? (
                  <span>Enter the license number to continue.</span>
                ) : !violatorFormData.contact_number || !violatorFormData.address ? (
                  <span>Contact number and address are required.</span>
                ) : (
                  <span>
                    Ready to {editingViolator ? 'save changes to' : 'register'}{' '}
                    <strong className="text-[#16233F]">{violatorFormData.firstname} {violatorFormData.lastname}</strong>.
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setIsViolatorDialogOpen(false)} className="min-w-[100px]" disabled={createViolatorMutation.isPending || updateViolatorMutation.isPending}>
                  Cancel
                </Button>
                <Button type="submit" className="bg-[#1E8449] hover:bg-[#186B3B] min-w-[180px]" disabled={createViolatorMutation.isPending || updateViolatorMutation.isPending}>
                  {createViolatorMutation.isPending || updateViolatorMutation.isPending ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving…</>
                  ) : editingViolator ? (
                    <><CheckCircle className="w-4 h-4 mr-2" />Update Violator</>
                  ) : (
                    <><UserIcon className="w-4 h-4 mr-2" />Create Violator</>
                  )}
                </Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* -------- Vehicle add/edit dialog -------- */}
      <Dialog open={isVehicleDialogOpen} onOpenChange={(open) => { setIsVehicleDialogOpen(open); if (!open) resetVehicleForm(); }}>
        <DialogContent className="w-[70vw] max-w-[1100px] max-h-[90vh] overflow-hidden p-0 gap-0">
          <DialogHeader className="px-7 pt-6 pb-5 border-b border-dashed border-[#CBD5E1] bg-white">
            <DialogTitle className="font-['Oswald'] text-2xl text-[#16233F] flex items-center gap-3">
              <span className="w-10 h-10 rounded-lg bg-[#E5F2EA] flex items-center justify-center flex-shrink-0">
                {editingVehicle ? <Pencil className="w-5 h-5 text-[#1E8449]" /> : <Car className="w-5 h-5 text-[#1E8449]" />}
              </span>
              <div>
                <div className="leading-tight">{editingVehicle ? 'Edit Vehicle' : 'Add New Vehicle'}</div>
                <div className="text-xs font-normal text-[#64748B] font-['Inter'] mt-0.5">
                  {editingVehicle ? `Update the details for plate ${editingVehicle.platenumber}` : 'Register a new vehicle and its ownership details'}
                </div>
              </div>
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleVehicleSubmit} className="flex flex-col max-h-[calc(90vh-100px)]">
            <div className="flex-1 overflow-y-auto">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-0">
                <div className="lg:col-span-2 p-7 space-y-7 border-r border-dashed border-[#CBD5E1]">
                  <section>
                    <div className="flex items-center gap-2 mb-4">
                      <Car className="w-4 h-4 text-[#F0B429]" />
                      <h3 className="font-['Oswald'] text-lg text-[#16233F]">Identification</h3>
                      <span className="h-px flex-1 bg-[#E3E7EE]" />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-[#16233F] mb-1.5 block">Plate Number <span className="text-[#C8202F]">*</span></label>
                        <Input value={vehicleFormData.platenumber} onChange={(e) => setVehicleFormData({ ...vehicleFormData, platenumber: e.target.value.toUpperCase() })} required placeholder="ABC-1234" className="focus-visible:ring-[#F0B429] h-11 font-mono tracking-widest font-bold text-base" />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-[#16233F] mb-1.5 block">Owner Name <span className="text-[#C8202F]">*</span></label>
                        <Input value={vehicleFormData.owner} onChange={(e) => setVehicleFormData({ ...vehicleFormData, owner: e.target.value })} required placeholder="Full name of registered owner" className="focus-visible:ring-[#F0B429] h-11" />
                      </div>
                    </div>
                  </section>

                  <section>
                    <div className="flex items-center gap-2 mb-4">
                      <Tag className="w-4 h-4 text-[#F0B429]" />
                      <h3 className="font-['Oswald'] text-lg text-[#16233F]">Vehicle Details</h3>
                      <span className="h-px flex-1 bg-[#E3E7EE]" />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-[#16233F] mb-1.5 block">Make</label>
                        <Input value={vehicleFormData.make} onChange={(e) => setVehicleFormData({ ...vehicleFormData, make: e.target.value })} placeholder="Toyota, Honda, …" className="focus-visible:ring-[#F0B429] h-11" />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-[#16233F] mb-1.5 block">Model</label>
                        <Input value={vehicleFormData.model} onChange={(e) => setVehicleFormData({ ...vehicleFormData, model: e.target.value })} placeholder="Vios, Civic, …" className="focus-visible:ring-[#F0B429] h-11" />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-[#16233F] mb-1.5 flex items-center gap-1.5">
                          <Palette className="w-3.5 h-3.5 text-[#92600A]" />
                          Color
                        </label>
                        <Input value={vehicleFormData.color} onChange={(e) => setVehicleFormData({ ...vehicleFormData, color: e.target.value })} placeholder="White, Black, Red, …" className="focus-visible:ring-[#F0B429] h-11" />
                      </div>
                    </div>
                  </section>
                </div>

                <div className="p-7 space-y-6 bg-[#F8F9FA]">
                  <section>
                    <div className="flex items-center gap-2 mb-3">
                      <CheckCircle className="w-4 h-4 text-[#1E8449]" />
                      <h3 className="font-['Oswald'] text-lg text-[#16233F]">Preview</h3>
                    </div>
                    <div className="rounded-xl bg-white border border-[#E3E7EE] overflow-hidden">
                      <div className="h-1.5" style={{ background: '#1E8449' }} />
                      <div className="p-4">
                        <div className="rounded-md border-2 border-[#16233F] bg-[#FFF6D6] py-2.5 text-center font-mono text-lg font-bold tracking-[0.25em] text-[#16233F]">
                          {vehicleFormData.platenumber || 'ABC-0000'}
                        </div>
                        <dl className="grid grid-cols-1 gap-y-3 mt-4">
                          <PreviewRow icon={UserIcon} label="Owner" value={vehicleFormData.owner || '—'} />
                          <PreviewRow icon={Car} label="Make / Model" value={[vehicleFormData.make, vehicleFormData.model].filter(Boolean).join(' ') || '—'} />
                          <PreviewRow icon={Palette} label="Color" value={vehicleFormData.color || '—'} />
                        </dl>
                      </div>
                    </div>
                  </section>

                  <section className="rounded-xl border border-[#1E8449]/30 bg-[#E5F2EA] p-4">
                    <div className="flex items-start gap-2.5">
                      <Info className="w-4 h-4 text-[#1E8449] mt-0.5 flex-shrink-0" />
                      <div className="text-xs text-[#1E8449] leading-relaxed">
                        <p className="font-semibold mb-1">Reminders</p>
                        <ul className="space-y-1 list-disc list-inside">
                          <li>Plate numbers must be unique — a duplicate will be rejected.</li>
                          <li>Enter the plate exactly as it appears on the physical plate, without spaces.</li>
                          <li>Owner name should match the registered owner in the CR.</li>
                        </ul>
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 px-7 py-4 border-t border-dashed border-[#CBD5E1] bg-white">
              <div className="text-xs text-[#64748B] flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-[#94A3B8]" />
                {!vehicleFormData.platenumber ? (
                  <span>Enter the plate number to continue.</span>
                ) : !vehicleFormData.owner ? (
                  <span>Enter the owner name to continue.</span>
                ) : (
                  <span>
                    Ready to {editingVehicle ? 'save changes to' : 'register'}{' '}
                    <strong className="text-[#16233F] font-mono">{vehicleFormData.platenumber}</strong>.
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setIsVehicleDialogOpen(false)} className="min-w-[100px]" disabled={createVehicleMutation.isPending || updateVehicleMutation.isPending}>
                  Cancel
                </Button>
                <Button type="submit" className="bg-[#1E8449] hover:bg-[#186B3B] min-w-[180px]" disabled={createVehicleMutation.isPending || updateVehicleMutation.isPending}>
                  {createVehicleMutation.isPending || updateVehicleMutation.isPending ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving…</>
                  ) : editingVehicle ? (
                    <><CheckCircle className="w-4 h-4 mr-2" />Update Vehicle</>
                  ) : (
                    <><Car className="w-4 h-4 mr-2" />Create Vehicle</>
                  )}
                </Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default VehiclesViolators;