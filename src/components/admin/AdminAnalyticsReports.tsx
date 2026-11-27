import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Legend,
  LinearScale,
  Tooltip,
  type ChartConfiguration,
} from 'chart.js';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  BarChart3,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Search,
  Star,
} from 'lucide-react';
import type {
  AdminAnalyticsData,
  AdminFeedbackData,
  AdminLookupData,
  AdminReportData,
} from '../../types/civic';
import { AdminCharts } from './AdminCharts';
import { AdminIncidentMap } from './AdminIncidentMap';
import { apiFetch } from '../../utils/authSession';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

interface AdminAnalyticsReportsProps {
  lookups: AdminLookupData;
  onToast: (message: string) => void;
  onOpenComplaint: (complaintId: number) => void;
}

const CATEGORIES = [
  'ALL',
  'Damaged roads and potholes',
  'Streetlights not working',
  'Garbage collection problems',
  'Water supply issues',
  'Water leakage',
  'Drainage and sewer problems',
  'Public property damage',
  'Pollution and cleanliness issues',
  'Other civic problems',
];

const STATUSES = [
  'ALL',
  'SUBMITTED',
  'UNDER_REVIEW',
  'VERIFIED',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
  'REJECTED',
  'REOPENED',
];

export function AdminAnalyticsReports({
  lookups,
  onToast,
  onOpenComplaint,
}: AdminAnalyticsReportsProps) {
  const [analytics, setAnalytics] = useState<AdminAnalyticsData | null>(null);
  const [feedbackData, setFeedbackData] = useState<AdminFeedbackData | null>(null);
  const [reportData, setReportData] = useState<AdminReportData | null>(null);

  const [loading, setLoading] = useState(true);
  const [reportLoading, setReportLoading] = useState(false);
  const [exporting, setExporting] = useState<'PDF' | 'EXCEL' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Feedback filters
  const [fbSearch, setFbSearch] = useState('');
  const [fbRating, setFbRating] = useState('ALL');

  // Report filters
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [repStatus, setRepStatus] = useState('ALL');
  const [repCategory, setRepCategory] = useState('ALL');
  const [repDept, setRepDept] = useState('ALL');

  const officerChartRef = useRef<HTMLCanvasElement | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('/api/admin/analytics', { credentials: 'include' });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to load analytics metrics.');
        return;
      }
      setAnalytics(payload as AdminAnalyticsData);
    } catch {
      setError('Network error while loading analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadFeedback = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        search: fbSearch,
        rating: fbRating,
      });
      const res = await apiFetch(`/api/admin/feedback?${params.toString()}`, {
        credentials: 'include',
      });
      if (res.ok) {
        setFeedbackData((await res.json()) as AdminFeedbackData);
      }
    } catch {
      // non-fatal; primary error banner covers network issues
    }
  }, [fbSearch, fbRating]);

  const loadReportData = useCallback(async () => {
    setReportLoading(true);
    try {
      const params = new URLSearchParams({
        dateFrom,
        dateTo,
        status: repStatus,
        category: repCategory,
        departmentId: repDept,
      });
      const res = await apiFetch(`/api/admin/reports/data?${params.toString()}`, {
        credentials: 'include',
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Unable to generate report preview.');
        return;
      }
      setReportData(payload as AdminReportData);
    } catch {
      setError('Network error while loading report dataset.');
    } finally {
      setReportLoading(false);
    }
  }, [dateFrom, dateTo, repStatus, repCategory, repDept]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    void loadFeedback();
  }, [loadFeedback]);

  useEffect(() => {
    void loadReportData();
  }, [loadReportData]);

  useEffect(() => {
    const canvas = officerChartRef.current;
    if (!canvas || !analytics || analytics.officerPerformance.length === 0) return;

    const topOfficers = analytics.officerPerformance.slice(0, 10);
    const cfg: ChartConfiguration<'bar'> = {
      type: 'bar',
      data: {
        labels: topOfficers.map((o) => o.fullName),
        datasets: [
          {
            label: 'Active Assignments',
            data: topOfficers.map((o) => o.activeAssignments),
            backgroundColor: '#0B1E3B',
            borderRadius: 4,
          },
          {
            label: 'Resolved / Closed',
            data: topOfficers.map((o) => o.resolvedCount),
            backgroundColor: '#0D9488',
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } },
        },
        scales: {
          y: { beginAtZero: true, ticks: { precision: 0 } },
        },
      },
    };
    const instance = new Chart(canvas, cfg);
    return () => {
      instance.destroy();
    };
  }, [analytics]);

  function buildFilterSummary(): string {
    const parts: string[] = [];
    if (dateFrom) parts.push(`From ${dateFrom}`);
    if (dateTo) parts.push(`To ${dateTo}`);
    if (repStatus !== 'ALL') parts.push(`Status=${repStatus}`);
    if (repCategory !== 'ALL') parts.push(`Category=${repCategory}`);
    if (repDept !== 'ALL') parts.push(`Dept=${repDept}`);
    return parts.length > 0 ? parts.join(', ') : 'All Records';
  }

  async function recordExportAudit(format: 'PDF' | 'EXCEL', recordCount: number) {
    try {
      await apiFetch('/api/admin/reports/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          format,
          recordCount,
          filterSummary: buildFilterSummary(),
        }),
      });
    } catch {
      // audit logging should not block download
    }
  }

  async function handleExportPdf() {
    if (!reportData) return;
    setExporting('PDF');
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      const dateStamp = new Date().toISOString().slice(0, 10);

      doc.setFontSize(16);
      doc.setTextColor(11, 30, 59);
      doc.text('CivicShield — Municipal Grievance & Resolution Report', 40, 42);

      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Generated: ${reportData.generatedAt.slice(0, 19).replace('T', ' ')} UTC | Filters: ${buildFilterSummary()}`,
        40,
        60
      );

      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `Total: ${reportData.summary.total}   |   Resolved/Closed: ${reportData.summary.resolved}   |   In Progress: ${reportData.summary.inProgress}   |   Pending: ${reportData.summary.pending}   |   Avg Resolution: ${reportData.summary.avgResolutionHours} hrs   |   Avg Feedback: ${reportData.summary.avgRating}/5`,
        40,
        80
      );

      autoTable(doc, {
        startY: 96,
        head: [['Department', 'Total Cases', 'Resolved', 'Open']],
        body: reportData.departmentBreakdown.map((d) => [
          d.departmentName,
          String(d.total),
          String(d.resolved),
          String(d.open),
        ]),
        styles: { fontSize: 8, cellPadding: 4 },
        headStyles: { fillColor: [11, 30, 59] },
        margin: { left: 40, right: 40 },
      });

      const afterDeptY =
        (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 180;

      autoTable(doc, {
        startY: afterDeptY + 18,
        head: [
          [
            'Complaint ID',
            'Title',
            'Category',
            'Priority',
            'Status',
            'Department',
            'Officer',
            'Submitted',
            'Hrs',
            'Rating',
          ],
        ],
        body: reportData.complaints.map((c) => [
          c.complaintNumber,
          c.title.slice(0, 42),
          c.category,
          c.priority,
          c.status.replace(/_/g, ' '),
          c.departmentName,
          c.officerName,
          c.submittedAt.slice(0, 10),
          c.resolutionHours !== null ? String(c.resolutionHours) : '—',
          c.feedbackRating !== null ? `${c.feedbackRating}/5` : '—',
        ]),
        styles: { fontSize: 7.5, cellPadding: 3.5 },
        headStyles: { fillColor: [13, 148, 136] },
        margin: { left: 40, right: 40 },
      });

      doc.save(`civicshield-report-${dateStamp}.pdf`);
      await recordExportAudit('PDF', reportData.complaints.length);
      onToast(`PDF report exported (${reportData.complaints.length} records).`);
    } catch {
      setError('Failed to generate PDF report.');
    } finally {
      setExporting(null);
    }
  }

  async function handleExportExcel() {
    if (!reportData) return;
    setExporting('EXCEL');
    try {
      const dateStamp = new Date().toISOString().slice(0, 10);
      const wb = XLSX.utils.book_new();

      const safeCell = (val: string | null | undefined): string => {
        const s = val ?? '';
        return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      };

      const summaryRows = [
        { Metric: 'Generated At (UTC)', Value: safeCell(reportData.generatedAt) },
        { Metric: 'Applied Filters', Value: safeCell(buildFilterSummary()) },
        { Metric: 'Total Complaints', Value: reportData.summary.total },
        { Metric: 'Resolved & Closed', Value: reportData.summary.resolved },
        { Metric: 'In Progress / Assigned', Value: reportData.summary.inProgress },
        { Metric: 'Pending / Reopened', Value: reportData.summary.pending },
        { Metric: 'Rejected', Value: reportData.summary.rejected },
        { Metric: 'Average Resolution Time (Hours)', Value: reportData.summary.avgResolutionHours },
        { Metric: 'Average Citizen Rating (Out of 5)', Value: reportData.summary.avgRating },
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary');

      const complaintRows = reportData.complaints.map((c) => ({
        'Complaint ID': safeCell(c.complaintNumber),
        Title: safeCell(c.title),
        Category: safeCell(c.category),
        Priority: safeCell(c.priority),
        Status: safeCell(c.status),
        Location: safeCell(c.location),
        Area: safeCell(c.area),
        City: safeCell(c.city),
        Citizen: safeCell(c.citizenName),
        'Citizen Email': safeCell(c.citizenEmail),
        Department: safeCell(c.departmentName),
        'Assigned Officer': safeCell(c.officerName),
        'Submitted At': safeCell(c.submittedAt),
        'Updated At': safeCell(c.updatedAt),
        'Resolution Hours': c.resolutionHours ?? '',
        'Citizen Rating': c.feedbackRating ?? '',
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(complaintRows), 'Complaints');

      const deptRows = reportData.departmentBreakdown.map((d) => ({
        Department: safeCell(d.departmentName),
        'Total Complaints': d.total,
        Resolved: d.resolved,
        Open: d.open,
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(deptRows),
        'Department Breakdown'
      );

      const officerRows = reportData.officerBreakdown.map((o) => ({
        Officer: safeCell(o.officerName),
        'Assigned Cases': o.assigned,
        Resolved: o.resolved,
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(officerRows), 'Officer Breakdown');

      XLSX.writeFile(wb, `civicshield-report-${dateStamp}.xlsx`);
      await recordExportAudit('EXCEL', reportData.complaints.length);
      onToast(`Excel report exported (${reportData.complaints.length} records).`);
    } catch {
      setError('Failed to generate Excel workbook.');
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* 1. ANALYTICS KPI OVERVIEW */}
      {loading || !analytics ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Total Civic Grievances</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {analytics.overview.totalComplaints}
              </p>
              <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                {analytics.overview.resolvedCount} resolved · {analytics.overview.inProgressCount} active
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Overall Resolution Rate</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                {analytics.overview.resolutionRate}%
              </p>
              <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                {analytics.overview.pendingCount} pending review
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Average Resolution Time</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-teal-700 tabular-nums">
                {analytics.overview.avgResolutionHours} hrs
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Measured from filing to verified resolution
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Citizen Satisfaction Rating</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-amber-600 tabular-nums">
                {analytics.overview.avgFeedbackRating} / 5
              </p>
              <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                Across {analytics.overview.totalFeedback} citizen ratings
              </p>
            </div>
          </div>

          {/* 2. STANDARD 4 CHARTS */}
          <AdminCharts charts={analytics.charts} />

          {/* 3. OFFICER PERFORMANCE CHART + TABLE & DEPARTMENT PERFORMANCE */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
                <BarChart3 className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <h3 className="text-sm font-bold text-slate-900">
                  Officer Workload &amp; Resolution Performance
                </h3>
              </div>

              <div className="relative h-60 w-full">
                {analytics.officerPerformance.length === 0 ? (
                  <p className="pt-24 text-center text-xs text-slate-500">
                    No active field officers found.
                  </p>
                ) : (
                  <canvas ref={officerChartRef} aria-label="Officer performance chart" />
                )}
              </div>

              <div className="overflow-x-auto border-t border-slate-200 pt-3">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-2">Officer</th>
                      <th className="py-2 pr-2">Department</th>
                      <th className="py-2 pr-2 text-right">Active</th>
                      <th className="py-2 pr-2 text-right">Resolved</th>
                      <th className="py-2 pr-2 text-right">Rate</th>
                      <th className="py-2 text-right">Avg Hrs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.officerPerformance.map((op) => (
                      <tr key={op.officerId} className="hover:bg-slate-50">
                        <td className="py-2 pr-2 font-medium text-slate-900">{op.fullName}</td>
                        <td className="py-2 pr-2 text-slate-600">{op.departmentName}</td>
                        <td className="py-2 pr-2 text-right font-mono tabular-nums">
                          {op.activeAssignments}
                        </td>
                        <td className="py-2 pr-2 text-right font-mono font-bold text-emerald-700 tabular-nums">
                          {op.resolvedCount}
                        </td>
                        <td className="py-2 pr-2 text-right font-mono tabular-nums">
                          {op.resolutionRate}%
                        </td>
                        <td className="py-2 text-right font-mono text-slate-600 tabular-nums">
                          {op.avgResolutionHours !== null ? `${op.avgResolutionHours}h` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 space-y-4">
              <h3 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
                Department-Wise Resolution Speed &amp; Backlog
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3">Department</th>
                      <th className="py-2 pr-3 text-right">Total</th>
                      <th className="py-2 pr-3 text-right">Resolved</th>
                      <th className="py-2 pr-3 text-right">Open</th>
                      <th className="py-2 text-right">Avg Resolution Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.departmentPerformance.map((dp) => (
                      <tr key={dp.departmentId} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3 font-medium text-slate-900">
                          {dp.departmentName}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                          {dp.total}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                          {dp.resolved}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono font-bold text-amber-700 tabular-nums">
                          {dp.pending}
                        </td>
                        <td className="py-2.5 text-right font-mono text-slate-700 tabular-nums">
                          {dp.avgResolutionHours !== null ? `${dp.avgResolutionHours} hrs` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* 4. GEOTAGGED INCIDENT MAP */}
          <AdminIncidentMap
            points={analytics.mapComplaints}
            onOpenComplaint={onOpenComplaint}
          />
        </>
      )}

      {/* 5. CITIZEN FEEDBACK & AVERAGE RATINGS */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2">
            <Star className="h-5 w-5 text-amber-500" aria-hidden="true" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Citizen Feedback &amp; Resolution Ratings
              </h3>
              <p className="text-xs text-slate-500">
                Verified post-resolution citizen scores grouped across municipal units.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={fbSearch}
                onChange={(e) => setFbSearch(e.target.value)}
                placeholder="Search complaint or citizen..."
                className="w-48 rounded-lg border border-slate-300 pl-8 pr-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>

            <select
              aria-label="Filter feedback by star rating"
              value={fbRating}
              onChange={(e) => setFbRating(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="ALL">All Ratings</option>
              <option value="5">5 Stars</option>
              <option value="4">4 Stars</option>
              <option value="3">3 Stars</option>
              <option value="2">2 Stars</option>
              <option value="1">1 Star</option>
            </select>
          </div>
        </div>

        {feedbackData && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Average Rating</p>
                <p className="mt-1 font-mono text-3xl font-bold text-slate-900 tabular-nums">
                  {feedbackData.summary.averageRating}{' '}
                  <span className="text-sm font-normal text-slate-500">/ 5.0</span>
                </p>
                <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                  {feedbackData.summary.totalCount} total feedback submissions
                </p>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-4">
                <p className="text-xs font-bold text-slate-800">Rating Distribution</p>
                {feedbackData.summary.distribution.map((d) => {
                  const pct =
                    feedbackData.summary.totalCount > 0
                      ? Math.round((d.count / feedbackData.summary.totalCount) * 100)
                      : 0;
                  return (
                    <div key={d.rating} className="flex items-center gap-2 text-xs">
                      <span className="w-10 font-mono font-semibold text-slate-700">
                        {d.rating}★
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full bg-amber-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-12 text-right font-mono text-slate-500 tabular-nums">
                        {d.count}
                      </span>
                    </div>
                  );
                })}
              </div>

              {feedbackData.byDepartment.length > 0 && (
                <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-4">
                  <p className="text-xs font-bold text-slate-800">Department Average Ratings</p>
                  <ul className="space-y-1.5 text-xs">
                    {feedbackData.byDepartment.map((dept) => (
                      <li key={dept.departmentName} className="flex items-center justify-between">
                        <span className="text-slate-700">{dept.departmentName}</span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {dept.avgRating}/5 ({dept.count})
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="lg:col-span-8">
              {feedbackData.items.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm text-slate-500">
                    No citizen feedback entries matched your filter.
                  </p>
                  {(fbSearch || fbRating !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setFbSearch('');
                        setFbRating('ALL');
                      }}
                      className="mt-3 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
                    >
                      Clear Feedback Filter
                    </button>
                  )}
                </div>
              ) : (
                <ul className="space-y-3">
                  {feedbackData.items.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">
                            {item.complaintNumber}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-semibold text-slate-800">
                            {item.complaintTitle}
                          </span>
                        </div>
                        <span className="font-mono font-bold text-amber-600 tabular-nums">
                          {item.rating}/5 ★
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">
                        {item.comments || 'Rating submitted without written remarks.'}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>
                          Citizen: {item.citizenName} · Dept: {item.departmentName}
                          {item.officerName ? ` · Officer: ${item.officerName}` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenComplaint(item.complaintId)}
                          className="inline-flex items-center gap-1 font-semibold text-[#0B1E3B] hover:underline cursor-pointer"
                        >
                          <span>Inspect Complaint</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 6. EXPORTABLE REPORTS MODULE (PDF & EXCEL) */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Generate &amp; Export Municipal Reports
            </h3>
            <p className="text-xs text-slate-500">
              Filter grievances by date range, department, category, or status and export live PDF or Excel (.xlsx) reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!reportData || reportLoading || exporting !== null}
              onClick={() => void handleExportPdf()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{exporting === 'PDF' ? 'Exporting PDF...' : 'Export PDF'}</span>
            </button>

            <button
              type="button"
              disabled={!reportData || reportLoading || exporting !== null}
              onClick={() => void handleExportExcel()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{exporting === 'EXCEL' ? 'Exporting Excel...' : 'Export Excel (.xlsx)'}</span>
            </button>
          </div>
        </div>

        {/* Report Filters */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label htmlFor="rep-from" className="block text-[11px] font-medium text-slate-600">
              From Date
            </label>
            <input
              id="rep-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="rep-to" className="block text-[11px] font-medium text-slate-600">
              To Date
            </label>
            <input
              id="rep-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="rep-status" className="block text-[11px] font-medium text-slate-600">
              Status
            </label>
            <select
              id="rep-status"
              value={repStatus}
              onChange={(e) => setRepStatus(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s === 'ALL' ? 'All Statuses' : s.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rep-cat" className="block text-[11px] font-medium text-slate-600">
              Category
            </label>
            <select
              id="rep-cat"
              value={repCategory}
              onChange={(e) => setRepCategory(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c === 'ALL' ? 'All Categories' : c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rep-dept" className="block text-[11px] font-medium text-slate-600">
              Department
            </label>
            <select
              id="rep-dept"
              value={repDept}
              onChange={(e) => setRepDept(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="ALL">All Departments</option>
              <option value="UNASSIGNED">Unassigned</option>
              {lookups.departments.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.departmentName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
                setRepStatus('ALL');
                setRepCategory('ALL');
                setRepDept('ALL');
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        </div>

        {/* Report Summary Strip */}
        {reportData && (
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <div>
              <p className="text-slate-500">Matched Records</p>
              <p className="font-mono text-base font-bold text-slate-900 tabular-nums">
                {reportData.summary.total}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Resolved / Closed</p>
              <p className="font-mono text-base font-bold text-emerald-700 tabular-nums">
                {reportData.summary.resolved}
              </p>
            </div>
            <div>
              <p className="text-slate-500">In Progress</p>
              <p className="font-mono text-base font-bold text-teal-700 tabular-nums">
                {reportData.summary.inProgress}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Pending / Reopened</p>
              <p className="font-mono text-base font-bold text-amber-700 tabular-nums">
                {reportData.summary.pending}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Avg Resolution Time</p>
              <p className="font-mono text-base font-bold text-slate-900 tabular-nums">
                {reportData.summary.avgResolutionHours} hrs
              </p>
            </div>
            <div>
              <p className="text-slate-500">Avg Rating</p>
              <p className="font-mono text-base font-bold text-amber-600 tabular-nums">
                {reportData.summary.avgRating}/5
              </p>
            </div>
          </div>
        )}

        {/* Report Preview Table */}
        {reportLoading ? (
          <div className="h-36 animate-pulse rounded-lg bg-slate-100" />
        ) : !reportData || reportData.complaints.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No complaint records matched the selected report criteria.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">ID</th>
                  <th className="py-2 pr-3">Title &amp; Category</th>
                  <th className="py-2 pr-3">Citizen</th>
                  <th className="py-2 pr-3">Department &amp; Officer</th>
                  <th className="py-2 pr-3">Submitted</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3 text-right">Res. Hrs</th>
                  <th className="py-2 text-right">Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportData.complaints.slice(0, 25).map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {c.complaintNumber}
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-slate-900">{c.title}</p>
                      <p className="text-slate-500">{c.category}</p>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700">{c.citizenName}</td>
                    <td className="py-2.5 pr-3 text-slate-700">
                      <p>{c.departmentName}</p>
                      <p className="text-slate-500">{c.officerName}</p>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {c.submittedAt.slice(0, 10)}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-teal-700 whitespace-nowrap">
                      {c.status.replace(/_/g, ' ')}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                      {c.resolutionHours !== null ? `${c.resolutionHours}h` : '—'}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums">
                      {c.feedbackRating !== null ? `${c.feedbackRating}/5` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {reportData.complaints.length > 25 && (
              <p className="mt-2 text-[11px] text-slate-500">
                Previewing first 25 of {reportData.complaints.length} matching records. Full dataset is included in PDF and Excel exports.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
