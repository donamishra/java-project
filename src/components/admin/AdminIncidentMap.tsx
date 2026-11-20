import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ExternalLink, MapPin } from 'lucide-react';
import type { MapComplaintPoint } from '../../types/civic';

interface AdminIncidentMapProps {
  points: MapComplaintPoint[];
  onOpenComplaint: (complaintId: number) => void;
}

const DEFAULT_CENTER: [number, number] = [18.5204, 73.8567];

function getStatusColor(status: string): string {
  if (status === 'RESOLVED' || status === 'CLOSED') return '#16a34a';
  if (status === 'IN_PROGRESS' || status === 'ASSIGNED') return '#0D9488';
  if (status === 'REJECTED') return '#dc2626';
  return '#d97706';
}

export function AdminIncidentMap({ points, onOpenComplaint }: AdminIncidentMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedPoint, setSelectedPoint] = useState<MapComplaintPoint | null>(null);

  const filteredPoints = useMemo(() => {
    if (statusFilter === 'ALL') return points;
    return points.filter((p) => p.status === statusFilter);
  }, [points, statusFilter]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      center: DEFAULT_CENTER,
      zoom: 12,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (filteredPoints.length === 0) {
      map.setView(DEFAULT_CENTER, 12);
      setSelectedPoint(null);
      return;
    }

    const bounds = L.latLngBounds([]);
    for (const pt of filteredPoints) {
      const color = getStatusColor(pt.status);
      const marker = L.circleMarker([pt.latitude, pt.longitude], {
        radius: 9,
        color: '#0B1E3B',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.9,
      });

      const popupEl = document.createElement('div');
      popupEl.className = 'text-xs space-y-1';
      const titleLine = document.createElement('p');
      titleLine.className = 'font-bold text-slate-900';
      titleLine.textContent = `${pt.complaintNumber} — ${pt.title}`;
      const metaLine = document.createElement('p');
      metaLine.className = 'text-slate-600';
      metaLine.textContent = `${pt.category} · ${pt.status.replace(/_/g, ' ')}`;
      const locLine = document.createElement('p');
      locLine.className = 'text-slate-500';
      locLine.textContent = pt.location;
      popupEl.append(titleLine, metaLine, locLine);

      marker.bindPopup(popupEl);
      marker.on('click', () => {
        setSelectedPoint(pt);
      });
      marker.addTo(group);
      bounds.extend([pt.latitude, pt.longitude]);
    }

    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }
    if (!selectedPoint || !filteredPoints.some((p) => p.id === selectedPoint.id)) {
      setSelectedPoint(filteredPoints[0]);
    }
  }, [filteredPoints]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Citywide Geotagged Incident Map ({filteredPoints.length})
            </h3>
            <p className="text-xs text-slate-500">
              Interactive OpenStreetMap view of citizen-pinned civic grievances. Click any pin to inspect.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
              Pending
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
              In Progress
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
              Resolved
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
              Rejected
            </span>
          </div>

          <select
            aria-label="Filter incident map by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUBMITTED">SUBMITTED</option>
            <option value="UNDER_REVIEW">UNDER REVIEW</option>
            <option value="VERIFIED">VERIFIED</option>
            <option value="ASSIGNED">ASSIGNED</option>
            <option value="IN_PROGRESS">IN PROGRESS</option>
            <option value="RESOLVED">RESOLVED</option>
            <option value="CLOSED">CLOSED</option>
            <option value="REOPENED">REOPENED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div
            ref={containerRef}
            className="h-80 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100 z-0"
          />
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 lg:col-span-4 flex flex-col justify-between space-y-4">
          {filteredPoints.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-xs text-slate-500">
                No geotagged complaints matched the selected status filter.
              </p>
              {statusFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('ALL')}
                  className="mt-3 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  Show All Map Pins
                </button>
              )}
            </div>
          ) : selectedPoint ? (
            <>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <span className="font-mono font-bold text-slate-900">
                    {selectedPoint.complaintNumber}
                  </span>
                  <span className="font-semibold text-teal-700">
                    {selectedPoint.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-900">{selectedPoint.title}</h4>
                <p className="text-slate-600">
                  {selectedPoint.category} · Priority: {selectedPoint.priority}
                </p>
                <p className="text-slate-700">{selectedPoint.location}</p>
                <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                  Coords: {selectedPoint.latitude}, {selectedPoint.longitude}
                </p>
                <p className="text-slate-500">
                  Department: {selectedPoint.departmentName || 'Unassigned'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onOpenComplaint(selectedPoint.id)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0B1E3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <span>Review Complaint</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
