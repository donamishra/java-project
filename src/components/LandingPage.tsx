import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  ChevronDown,
  Droplets,
  Hammer,
  LampFloor,
  Leaf,
  RefreshCw,
  Route,
  ShieldCheck,
  Trash2,
  Waves,
  Wrench,
} from 'lucide-react';
import type { DepartmentSummary, PublicStats } from '../types/civic';
import { apiFetch } from '../utils/authSession';
import { PublicTracker } from './PublicTracker';
import { ContactSection } from './ContactSection';

interface LandingPageProps {
  onOpenPortalModal: () => void;
}

interface IssueCategory {
  id: string;
  name: string;
  department: string;
  slaHours: string;
  summary: string;
  icon: typeof Route;
}

const CIVIC_CATEGORIES: IssueCategory[] = [
  {
    id: 'roads',
    name: 'Damaged roads and potholes',
    department: 'Road Maintenance Department',
    slaHours: '48h Inspection',
    summary: 'Asphalt craters, sunken trenches, faded crosswalks, and broken curbstone edges.',
    icon: Route,
  },
  {
    id: 'streetlights',
    name: 'Streetlights not working',
    department: 'Electricity & Streetlight Department',
    slaHours: '24h Dispatch',
    summary: 'Dark corridor poles, flickering LED fixtures, exposed junction doors, and timer faults.',
    icon: LampFloor,
  },
  {
    id: 'garbage',
    name: 'Garbage collection problems',
    department: 'Sanitation & Waste Management',
    slaHours: '12h Clearance',
    summary: 'Missed ward pickups, overflowing community bins, and uncollected street sweepings.',
    icon: Trash2,
  },
  {
    id: 'water-supply',
    name: 'Water supply issues',
    department: 'Water Supply Department',
    slaHours: '24h Assessment',
    summary: 'Low municipal pressure, irregular valve schedules, and localized supply interruptions.',
    icon: Droplets,
  },
  {
    id: 'water-leakage',
    name: 'Water leakage',
    department: 'Water Supply Department',
    slaHours: '6h Emergency',
    summary: 'Burst distribution mains, leaking meter chambers, and continuous valve seepage.',
    icon: Waves,
  },
  {
    id: 'drainage',
    name: 'Drainage and sewer problems',
    department: 'Drainage & Sewer Department',
    slaHours: '18h Clearance',
    summary: 'Blocked storm grates, overflowing manholes, and monsoon waterlogging points.',
    icon: Wrench,
  },
  {
    id: 'property',
    name: 'Public property damage',
    department: 'Public Infrastructure Department',
    slaHours: '72h Repair',
    summary: 'Damaged park railings, broken transit shelters, benches, and municipal boundary walls.',
    icon: Hammer,
  },
  {
    id: 'pollution',
    name: 'Pollution and cleanliness issues',
    department: 'Sanitation & Waste Management',
    slaHours: '24h Inspection',
    summary: 'Illegal debris dumping, open waste burning, and stagnant public sanitation hazards.',
    icon: Leaf,
  },
  {
    id: 'other',
    name: 'Other civic problems',
    department: 'Municipal Central Triage',
    slaHours: '48h Routing',
    summary: 'Unclassified civic maintenance hazards routed directly by administrative triage.',
    icon: AlertTriangle,
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: '01.',
    title: 'Report & Pin Location',
    description:
      'Describe the civic issue, attach photo evidence, select priority, and pin exact coordinates so crews locate the site immediately.',
  },
  {
    step: '02.',
    title: 'Administrative Verification',
    description:
      'Municipal administrators review incoming tickets, validate duplicates or invalid claims, and confirm severity before dispatch.',
  },
  {
    step: '03.',
    title: 'Department & Officer Dispatch',
    description:
      'Verified complaints are assigned to the responsible civic department and a dedicated field officer with full audit history.',
  },
  {
    step: '04.',
    title: 'Proof & Citizen Closure',
    description:
      'Officers upload before-and-after resolution evidence. Citizens inspect updates, rate the service, or request reopening.',
  },
];

const FAQS = [
  {
    question: 'How is each complaint tracked without losing updates?',
    answer:
      'Every submission receives a unique tracking number (such as CS-2026-00101) and creates immutable timestamped status records whenever an administrator or officer advances the workflow.',
  },
  {
    question: 'Can citizens look up complaint status without exposing personal details?',
    answer:
      'Yes. The public complaint tracker displays only the complaint ID, category, locality, assigned department, and chronological status milestones. Names, phone numbers, emails, and residential addresses are strictly omitted.',
  },
  {
    question: 'What happens if an issue is marked resolved before the work is complete?',
    answer:
      'Citizens can reject premature closure and trigger a REOPENED workflow transition with remarks, automatically alerting the supervising administrator and assigned department.',
  },
  {
    question: 'How do administrators prevent unauthorized role elevation?',
    answer:
      'Public registration only provisions standard Citizen accounts. Officer and Administrator accounts are provisioned exclusively through verified administrative controls and protected on the server.',
  },
];

export function LandingPage({ onOpenPortalModal }: LandingPageProps) {
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);

  const [departments, setDepartments] = useState<DepartmentSummary[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<IssueCategory>(CIVIC_CATEGORIES[0]);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [opsImgFailed, setOpsImgFailed] = useState(false);

  async function loadPublicData() {
    setStatsLoading(true);
    setStatsError(null);
    try {
      const [statsRes, deptRes] = await Promise.all([
        apiFetch('/api/public/stats'),
        apiFetch('/api/public/departments'),
      ]);

      if (!statsRes.ok || !deptRes.ok) {
        throw new Error('Failed to load live platform metrics');
      }

      const statsJson = (await statsRes.json()) as PublicStats;
      const deptJson = (await deptRes.json()) as { departments: DepartmentSummary[] };
      setStats(statsJson);
      setDepartments(deptJson.departments || []);
    } catch {
      setStatsError('Live database metrics could not be loaded.');
    } finally {
      setStatsLoading(false);
    }
  }

  useEffect(() => {
    void loadPublicData();
  }, []);

  return (
    <main id="top">
      {/* 1. Hero Section */}
      <section className="bg-white pt-10 pb-14 lg:pt-14 lg:pb-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-stretch">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-semibold tracking-wide text-teal-700">
                Report. Track. Resolve.
              </p>
              <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl [text-wrap:balance]">
                Your Voice. Your City. Your CivicShield.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                A unified public grievance and municipal accountability platform where citizens report infrastructure defects, track department dispatch in real time, and communicate directly with city administration.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={onOpenPortalModal}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B1E3B] px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
                >
                  <span>Report an Issue</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <a
                  href="#track"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  Track Complaint
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>9 Infrastructure Categories</span>
                <span aria-hidden="true">·</span>
                <span>Role-Based Citizen, Officer &amp; Admin Portals</span>
                <span aria-hidden="true">·</span>
                <span>Auditable Status History</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] overflow-hidden rounded-xl border border-slate-200 bg-slate-900 lg:min-h-[380px]">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_civic_cityscape_1795190422383.jpg"
                    alt="Modern municipal civic plaza and sustainable city infrastructure at golden hour"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[320px] flex-col items-center justify-center bg-gradient-to-br from-[#0B1E3B] to-teal-900 p-8 text-center text-white">
                    <Building2 className="h-12 w-12 text-teal-300" aria-hidden="true" />
                    <p className="mt-3 text-lg font-semibold">CivicShield Municipal Infrastructure</p>
                    <p className="mt-1 text-sm text-slate-300">
                      Centralized urban grievance routing &amp; field operations
                    </p>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-6">
                  <p className="text-xs font-medium text-teal-300">
                    Transparent Municipal Operations
                  </p>
                  <p className="mt-1 text-sm font-medium text-white">
                    Direct routing from citizen submission to verified field resolution.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Live Database-Connected KPI Strip */}
          <div className="mt-12 border-t border-slate-200 pt-8">
            {statsError && (
              <div className="mb-4 flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
                <span>{statsError}</span>
                <button
                  type="button"
                  onClick={() => void loadPublicData()}
                  className="inline-flex items-center gap-1.5 font-semibold text-amber-950 underline cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-5">
                <p className="text-xs font-medium text-slate-500">Total Reported Issues</p>
                {statsLoading ? (
                  <div className="mt-2 h-8 w-16 animate-pulse rounded bg-slate-200" />
                ) : (
                  <p className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
                    {stats?.totalComplaints ?? 0}
                  </p>
                )}
                <p className="mt-1 text-xs text-slate-500">Live SQL grievance count</p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-5">
                <p className="text-xs font-medium text-slate-500">Resolved &amp; Closed</p>
                {statsLoading ? (
                  <div className="mt-2 h-8 w-16 animate-pulse rounded bg-slate-200" />
                ) : (
                  <p className="mt-2 font-mono text-3xl font-bold text-emerald-700 tabular-nums">
                    {stats?.resolvedComplaints ?? 0}
                  </p>
                )}
                <p className="mt-1 text-xs text-slate-500">Verified field completions</p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-5">
                <p className="text-xs font-medium text-slate-500">Resolution Rate</p>
                {statsLoading ? (
                  <div className="mt-2 h-8 w-16 animate-pulse rounded bg-slate-200" />
                ) : (
                  <p className="mt-2 font-mono text-3xl font-bold text-teal-700 tabular-nums">
                    {stats?.resolutionRate ?? 0}%
                  </p>
                )}
                <p className="mt-1 text-xs text-slate-500">
                  Avg {stats?.avgResolutionHours ?? 0}h turnaround
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-5">
                <p className="text-xs font-medium text-slate-500">Active Departments</p>
                {statsLoading ? (
                  <div className="mt-2 h-8 w-16 animate-pulse rounded bg-slate-200" />
                ) : (
                  <p className="mt-2 font-mono text-3xl font-bold text-[#0B1E3B] tabular-nums">
                    {stats?.activeDepartments ?? 0}
                  </p>
                )}
                <p className="mt-1 text-xs text-slate-500">
                  {stats?.activeOfficers ?? 0} active field officers
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Live Public Complaint Tracker */}
      <PublicTracker />

      {/* 4. Civic Issue Categories & Services */}
      <section id="services" className="bg-slate-50 py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold tracking-wide text-teal-700">
                Supported Civic Services
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Nine Public Infrastructure Categories
              </h2>
            </div>
            <p className="max-w-md text-sm text-slate-600">
              Select any category to inspect its designated municipal department and target initial response SLA.
            </p>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CIVIC_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isSelected = selectedCategory.id === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`text-left rounded-xl border p-5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-teal-700 bg-white ring-1 ring-teal-700'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <Icon
                      className={`h-5 w-5 shrink-0 ${isSelected ? 'text-teal-700' : 'text-slate-600'}`}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {cat.slaHours}
                    </span>
                  </div>
                  <h3 className="mt-3 text-base font-semibold text-slate-900">{cat.name}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{cat.summary}</p>
                  <p className="mt-3 text-xs font-medium text-teal-800">{cat.department}</p>
                </button>
              );
            })}
          </div>

          {/* Selected Category Routing Summary + Live Department Table */}
          <div className="mt-10 rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Selected Routing Preview · {selectedCategory.slaHours}
                </p>
                <h3 className="mt-1 text-lg font-bold text-slate-900">
                  {selectedCategory.name} → {selectedCategory.department}
                </h3>
              </div>
              <button
                type="button"
                onClick={onOpenPortalModal}
                className="inline-flex items-center justify-center rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                File Under This Category
              </button>
            </div>

            <div className="mt-6">
              <h4 className="text-sm font-semibold text-slate-900">
                Active Municipal Departments (Database Directory)
              </h4>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pr-4">Department</th>
                      <th className="py-2.5 pr-4">Contact</th>
                      <th className="py-2.5 pr-4 text-right">Assigned Cases</th>
                      <th className="py-2.5 text-right">Resolved</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {departments.map((dept) => (
                      <tr key={dept.id} className="hover:bg-slate-50">
                        <td className="py-3 pr-4 font-medium text-slate-900">
                          {dept.departmentName}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                          {dept.contactEmail}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-slate-900 tabular-nums">
                          {dept.totalCases}
                        </td>
                        <td className="py-3 text-right font-mono text-emerald-700 tabular-nums">
                          {dept.resolvedCases}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. How It Works */}
      <section id="how-it-works" className="border-y border-slate-200 bg-white py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-teal-700">
              End-to-End Accountability
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              How CivicShield Moves Complaints From Report to Closure
            </h2>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-slate-200 bg-slate-50 p-6"
              >
                <span className="font-mono text-sm font-bold text-teal-700">{item.step}</span>
                <h3 className="mt-3 text-base font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. About Us, Platform Benefits & Transparency */}
      <section id="about" className="bg-white py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                {!opsImgFailed ? (
                  <img
                    src="/src/assets/images/civic_operations_center_1795190422455.jpg"
                    alt="Municipal operations team coordinating city infrastructure repairs on digital maps"
                    referrerPolicy="no-referrer"
                    onError={() => setOpsImgFailed(true)}
                    className="aspect-[4/3] w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-[4/3] flex-col items-center justify-center bg-slate-900 p-8 text-center text-white">
                    <ShieldCheck className="h-10 w-10 text-teal-400" aria-hidden="true" />
                    <p className="mt-3 text-base font-semibold">Municipal Operations Center</p>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <p className="text-xs font-semibold tracking-wide text-teal-700">
                About CivicShield
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Built for Transparent Governance and Zero Lost Grievances
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-600">
                Traditional complaint hotlines lose paper logs and leave citizens guessing. CivicShield connects residents, municipal administrators, and field engineering officers inside one relational ledger.
              </p>

              <div className="mt-7 space-y-5 border-t border-slate-200 pt-6">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    01. Complete Audit &amp; Assignment History
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Reassignments, priority escalations, and status transitions never overwrite historical records—preserving full accountability.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    02. Unified Citizen–Admin Communication
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Every follow-up message, reopening request, and general inquiry stays linked to the complaint ID inside the Admin Communication Center.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    03. Strict Role-Based Data Isolation
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Citizens access only their own filings, officers see only assigned work orders, and administrators oversee city-wide operations.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. FAQ Section */}
      <section className="border-t border-slate-200 bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-semibold tracking-wide text-teal-700">
              Frequently Asked Questions
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Platform Governance &amp; Workflow Answers
            </h2>
          </div>

          <div className="mt-10 divide-y divide-slate-200 rounded-xl border border-slate-200">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={faq.question} className="bg-white first:rounded-t-xl last:rounded-b-xl">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left text-sm font-semibold text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm leading-relaxed text-slate-600">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. Contact Us Section */}
      <ContactSection />

      {/* 9. Quiet Responsive Footer */}
      <footer className="border-t border-slate-200 bg-[#0B1E3B] py-12 text-slate-300">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-12">
            <div className="md:col-span-5">
              <div className="flex items-center gap-2 text-lg font-bold text-white">
                <ShieldCheck className="h-5 w-5 text-teal-400" aria-hidden="true" />
                <span>CivicShield</span>
              </div>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-400">
                Smart Public Grievance &amp; Complaint Management System. Built for transparent civic infrastructure reporting and department accountability.
              </p>
            </div>

            <div className="md:col-span-3">
              <p className="text-xs font-semibold text-white">Navigation</p>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <a href="#services" className="hover:text-white transition-colors">
                    Civic Services
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-white transition-colors">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="#track" className="hover:text-white transition-colors">
                    Track Complaint
                  </a>
                </li>
                <li>
                  <a href="#about" className="hover:text-white transition-colors">
                    About Us
                  </a>
                </li>
                <li>
                  <a href="#contact" className="hover:text-white transition-colors">
                    Contact Helpdesk
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4">
              <p className="text-xs font-semibold text-white">Municipal Desk</p>
              <ul className="mt-3 space-y-2 text-sm text-slate-400">
                <li>Civic Plaza Building, Ward 1, Pune 411001</li>
                <li className="font-mono text-xs tabular-nums">Helpline: +91 (020) 2550-1100</li>
                <li>helpdesk@civicshield.gov.example</li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-slate-800 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
            <p>© 2026 CivicShield Public Grievance Platform. Report. Track. Resolve.</p>
            <p>Smart Public Grievance &amp; Municipal Accountability Portal</p>
          </div>
        </div>
      </footer>
    </main>
  );
}
