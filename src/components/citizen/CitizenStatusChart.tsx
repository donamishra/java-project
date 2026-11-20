import { useEffect, useRef } from 'react';
import {
  ArcElement,
  Chart,
  DoughnutController,
  Legend,
  Tooltip,
  type ChartConfiguration,
} from 'chart.js';
import type { ComplaintStatus } from '../../types/civic';

Chart.register(DoughnutController, ArcElement, Tooltip, Legend);

interface CitizenStatusChartProps {
  breakdown: Array<{ status: ComplaintStatus; count: number }>;
}

const STATUS_COLORS: Record<string, string> = {
  SUBMITTED: '#64748b',
  UNDER_REVIEW: '#d97706',
  VERIFIED: '#0284c7',
  ASSIGNED: '#0b1e3b',
  IN_PROGRESS: '#0d9488',
  RESOLVED: '#16a34a',
  CLOSED: '#15803d',
  REJECTED: '#dc2626',
  REOPENED: '#ea580c',
};

export function CitizenStatusChart({ breakdown }: CitizenStatusChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || breakdown.length === 0) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const labels = breakdown.map((item) => item.status.replace(/_/g, ' '));
    const data = breakdown.map((item) => item.count);
    const colors = breakdown.map((item) => STATUS_COLORS[item.status] || '#475569');

    const config: ChartConfiguration<'doughnut'> = {
      type: 'doughnut',
      data: {
        labels,
        datasets: [
          {
            data,
            backgroundColor: colors,
            borderColor: '#ffffff',
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              boxWidth: 12,
              padding: 14,
              font: {
                family: 'DM Sans, sans-serif',
                size: 12,
              },
            },
          },
        },
      },
    };

    chartRef.current = new Chart(canvas, config);

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [breakdown]);

  if (breakdown.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
        Submit your first civic complaint to see live status distribution.
      </div>
    );
  }

  return (
    <div className="relative h-64 w-full">
      <canvas ref={canvasRef} aria-label="Complaint status distribution chart" />
    </div>
  );
}
