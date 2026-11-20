import { useEffect, useRef } from 'react';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Legend,
  LinearScale,
  Tooltip,
  type ChartConfiguration,
} from 'chart.js';
import type { AdminDashboardData } from '../../types/civic';

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  DoughnutController,
  ArcElement,
  Tooltip,
  Legend
);

interface AdminChartsProps {
  charts: AdminDashboardData['charts'];
}

export function AdminCharts({ charts }: AdminChartsProps) {
  const monthlyRef = useRef<HTMLCanvasElement | null>(null);
  const categoryRef = useRef<HTMLCanvasElement | null>(null);
  const deptRef = useRef<HTMLCanvasElement | null>(null);
  const resolvedRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const instances: Chart[] = [];

    // 1. Monthly Complaints
    if (monthlyRef.current && charts.monthly.length > 0) {
      const cfg: ChartConfiguration<'bar'> = {
        type: 'bar',
        data: {
          labels: charts.monthly.map((m) => m.month),
          datasets: [
            {
              label: 'Total Filed',
              data: charts.monthly.map((m) => m.total),
              backgroundColor: '#0B1E3B',
              borderRadius: 4,
            },
            {
              label: 'Resolved / Closed',
              data: charts.monthly.map((m) => m.resolved),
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
      instances.push(new Chart(monthlyRef.current, cfg));
    }

    // 2. Category-wise Complaints
    if (categoryRef.current && charts.byCategory.length > 0) {
      const cfg: ChartConfiguration<'bar'> = {
        type: 'bar',
        data: {
          labels: charts.byCategory.map((c) => c.category),
          datasets: [
            {
              label: 'Complaints',
              data: charts.byCategory.map((c) => c.count),
              backgroundColor: '#0D9488',
              borderRadius: 4,
            },
          ],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { beginAtZero: true, ticks: { precision: 0 } },
          },
        },
      };
      instances.push(new Chart(categoryRef.current, cfg));
    }

    // 3. Department-wise Complaints
    if (deptRef.current && charts.byDepartment.length > 0) {
      const cfg: ChartConfiguration<'bar'> = {
        type: 'bar',
        data: {
          labels: charts.byDepartment.map((d) => d.departmentName.replace(' Department', '')),
          datasets: [
            {
              label: 'Assigned Cases',
              data: charts.byDepartment.map((d) => d.count),
              backgroundColor: '#1E3A5F',
              borderRadius: 4,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, ticks: { precision: 0 } },
          },
        },
      };
      instances.push(new Chart(deptRef.current, cfg));
    }

    // 4. Resolved vs Pending Complaints
    if (resolvedRef.current) {
      const { resolved, inProgress, pending, rejected } = charts.resolvedVsPending;
      if (resolved + inProgress + pending + rejected > 0) {
        const cfg: ChartConfiguration<'doughnut'> = {
          type: 'doughnut',
          data: {
            labels: ['Resolved & Closed', 'In Progress', 'Pending / Reopened', 'Rejected'],
            datasets: [
              {
                data: [resolved, inProgress, pending, rejected],
                backgroundColor: ['#16a34a', '#0d9488', '#d97706', '#dc2626'],
                borderColor: '#ffffff',
                borderWidth: 2,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '60%',
            plugins: {
              legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } },
            },
          },
        };
        instances.push(new Chart(resolvedRef.current, cfg));
      }
    }

    return () => {
      instances.forEach((c) => c.destroy());
    };
  }, [charts]);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
          Monthly Complaints Trend
        </h2>
        <div className="relative mt-4 h-64 w-full">
          {charts.monthly.length === 0 ? (
            <p className="pt-24 text-center text-xs text-slate-500">No monthly complaint data yet.</p>
          ) : (
            <canvas ref={monthlyRef} aria-label="Monthly complaints bar chart" />
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
          Resolved vs Pending Complaints
        </h2>
        <div className="relative mt-4 h-64 w-full">
          <canvas ref={resolvedRef} aria-label="Resolved versus pending complaints doughnut chart" />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
          Category-Wise Complaints
        </h2>
        <div className="relative mt-4 h-64 w-full">
          {charts.byCategory.length === 0 ? (
            <p className="pt-24 text-center text-xs text-slate-500">No category data yet.</p>
          ) : (
            <canvas ref={categoryRef} aria-label="Category-wise complaints chart" />
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
          Department-Wise Workload
        </h2>
        <div className="relative mt-4 h-64 w-full">
          {charts.byDepartment.length === 0 ? (
            <p className="pt-24 text-center text-xs text-slate-500">No department assignments yet.</p>
          ) : (
            <canvas ref={deptRef} aria-label="Department-wise complaints chart" />
          )}
        </div>
      </div>
    </div>
  );
}
