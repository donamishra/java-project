import L from 'leaflet';

/**
 * Adds a local HTML5-canvas street-grid base layer that always renders cleanly
 * even when completely offline, plus an OpenStreetMap overlay when online.
 */
export function attachCivicMapLayers(map: L.Map): void {
  const OfflineGridLayer = L.GridLayer.extend({
    createTile(coords: L.Coords): HTMLElement {
      const tile = document.createElement('canvas');
      const size = this.getTileSize();
      tile.width = size.x;
      tile.height = size.y;

      const ctx = tile.getContext('2d');
      if (!ctx) return tile;

      // Subtle civic map canvas background
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, 0, size.x, size.y);

      // Secondary neighborhood grid lines
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      const step = 32;
      for (let i = step; i < size.x; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size.y);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(size.x, i);
        ctx.stroke();
      }

      // Primary arterial sector border
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(0, 0, size.x, size.y);

      // Subtle tile coordinate badge so offline panning/zooming is clearly legible
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(`Z${coords.z} · ${coords.x},${coords.y}`, 8, 16);

      return tile;
    },
  });

  const gridLayer = new (OfflineGridLayer as unknown as new (
    options?: L.GridLayerOptions
  ) => L.GridLayer)({ zIndex: 1 });
  gridLayer.addTo(map);

  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    const transparentPixel =
      'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

    const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors (with offline grid fallback)',
      maxZoom: 19,
      zIndex: 2,
      errorTileUrl: transparentPixel,
    });
    osmLayer.addTo(map);
  }
}
