import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface LocationPickerMapProps {
  latitude: number | null;
  longitude: number | null;
  readOnly?: boolean;
  onSelectLocation?: (lat: number, lng: number) => void;
}

const DEFAULT_CENTER: [number, number] = [18.5204, 73.8567];

export function LocationPickerMap({
  latitude,
  longitude,
  readOnly = false,
  onSelectLocation,
}: LocationPickerMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const initialCenter: [number, number] =
      latitude !== null && longitude !== null ? [latitude, longitude] : DEFAULT_CENTER;

    const map = L.map(el, {
      center: initialCenter,
      zoom: latitude !== null && longitude !== null ? 15 : 12,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    if (latitude !== null && longitude !== null) {
      markerRef.current = L.circleMarker([latitude, longitude], {
        radius: 9,
        color: '#0B1E3B',
        weight: 2,
        fillColor: '#0D9488',
        fillOpacity: 0.9,
      }).addTo(map);
    }

    if (!readOnly && onSelectLocation) {
      map.on('click', (event: L.LeafletMouseEvent) => {
        const lat = Number(event.latlng.lat.toFixed(6));
        const lng = Number(event.latlng.lng.toFixed(6));
        if (markerRef.current) {
          markerRef.current.setLatLng([lat, lng]);
        } else {
          markerRef.current = L.circleMarker([lat, lng], {
            radius: 9,
            color: '#0B1E3B',
            weight: 2,
            fillColor: '#0D9488',
            fillOpacity: 0.9,
          }).addTo(map);
        }
        onSelectLocation(lat, lng);
      });
    }

    mapRef.current = map;
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [readOnly]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || latitude === null || longitude === null) return;
    if (markerRef.current) {
      markerRef.current.setLatLng([latitude, longitude]);
    } else {
      markerRef.current = L.circleMarker([latitude, longitude], {
        radius: 9,
        color: '#0B1E3B',
        weight: 2,
        fillColor: '#0D9488',
        fillOpacity: 0.9,
      }).addTo(map);
    }
    map.setView([latitude, longitude], Math.max(map.getZoom(), 14));
  }, [latitude, longitude]);

  return (
    <div
      ref={containerRef}
      className="h-60 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100 z-0"
    />
  );
}
