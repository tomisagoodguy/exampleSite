import L from 'leaflet';
import { HeatLayer } from 'leaflet.heat';
import 'leaflet/dist/leaflet.css';
import type { PlaceEntry } from '../../shared/types';
import type { Guide } from './supabase';

interface GuideMapPoint {
  place: PlaceEntry;
  latitude: number;
  longitude: number;
  mentions: number;
  guides: Guide[];
}

type HeatMetric = 'unique' | 'mentions';
type LeafletHeatLayer = L.Layer & Pick<HeatLayer, 'setOptions' | 'setLatLngs'>;

export interface GuideMapOptions {
  guides: Guide[];
  places: PlaceEntry[];
  onGuideSelect: (id: number) => void;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] || char);
}

function isMappable(place: PlaceEntry | undefined): place is PlaceEntry & { lat: number; lng: number } {
  return !!place &&
    typeof place.lat === 'number' &&
    Number.isFinite(place.lat) &&
    place.lat >= -90 &&
    place.lat <= 90 &&
    typeof place.lng === 'number' &&
    Number.isFinite(place.lng) &&
    place.lng >= -180 &&
    place.lng <= 180;
}

function districtLabel(area: string | null | undefined): string {
  return area?.replace(/^[^市縣]+[市縣]/, '') || '';
}

export function openGuideMap(options: GuideMapOptions): void {
  const placeById = new Map(options.places.map((place) => [place.id, place]));
  const pointsById = new Map<number, GuideMapPoint>();
  let omitted = 0;

  options.guides.forEach((guide) => {
    guide.stops.forEach((stop) => {
      const place = stop.place_id == null ? undefined : placeById.get(stop.place_id);
      if (!isMappable(place)) {
        omitted++;
        return;
      }
      const existing = pointsById.get(place.id);
      if (existing) {
        existing.mentions++;
        if (!existing.guides.some((eligibleGuide) => eligibleGuide.id === guide.id)) {
          existing.guides.push(guide);
        }
      } else {
        pointsById.set(place.id, { place, latitude: place.lat, longitude: place.lng, mentions: 1, guides: [guide] });
      }
    });
  });
  const points = [...pointsById.values()];

  const overlay = document.createElement('div');
  overlay.className = 'adv-tripmap adv-guide-map';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', '懶人包街區地圖');
  overlay.innerHTML = `
    <header class="adv-tripmap__head">
      <div class="adv-tripmap__title">
        <strong>📍 懶人包街區地圖</strong>
        <span class="adv-tripmap__count" aria-live="polite">
          可定位 ${points.length} 站${omitted ? `・未定位 ${omitted} 站` : ''}
        </span>
      </div>
      <div class="adv-tripmap__head-actions">
        <button type="button" class="adv-tripmap__close" aria-label="關閉地圖">✕</button>
      </div>
    </header>
    ${points.length ? `
      <div class="adv-guide-map__controls" role="group" aria-label="熱度計算方式">
        <span class="adv-guide-map__metric-label">熱度</span>
        <button type="button" class="adv-tripmap__chip adv-guide-map__metric" data-guide-map-metric="unique" aria-pressed="true">不同地點數</button>
        <button type="button" class="adv-tripmap__chip adv-guide-map__metric" data-guide-map-metric="mentions" aria-pressed="false">路線提及次數</button>
        <span class="adv-guide-map__metric-count" data-guide-map-count aria-live="polite">不同地點 ${points.length} 個</span>
      </div>
    ` : ''}
    <div class="adv-tripmap__stage">
      ${points.length
        ? '<div class="adv-tripmap__map"></div>'
        : `<p class="adv-guide-map__empty">目前符合篩選的懶人包沒有可定位的站點${omitted ? `，已略過 ${omitted} 站` : ''}</p>`}
    </div>
  `;
  document.body.appendChild(overlay);
  document.body.classList.add('adv-tripmap-open');

  let map: L.Map | null = null;
  const close = () => {
    map?.remove();
    overlay.remove();
    document.body.classList.remove('adv-tripmap-open');
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') close();
  };
  overlay.querySelector('.adv-tripmap__close')?.addEventListener('click', close);
  document.addEventListener('keydown', onKey);

  if (!points.length) return;

  try {
    const mapElement = overlay.querySelector<HTMLElement>('.adv-tripmap__map');
    if (!mapElement) throw new Error('街區地圖容器不存在');
    const activeMap = L.map(mapElement, { zoomControl: true, maxZoom: 17 }).setView([23.7, 120.9], 7);
    map = activeMap;
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 17,
      maxNativeZoom: 16,
      attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors',
    }).addTo(activeMap);

    let metric: HeatMetric = 'unique';
    // The package's declarations target Leaflet 2; its runtime layer also supports Leaflet 1.9.
    const heatLayer = new HeatLayer([], {
      radius: 32,
      blur: 22,
      maxZoom: 9,
      max: 1,
      minOpacity: 0.12,
      gradient: {
        0.2: '#b8d9c5',
        0.45: '#f0d26c',
        0.7: '#ed8e63',
        1: '#b63d3b',
      },
    }) as unknown as LeafletHeatLayer;
    heatLayer.addTo(activeMap);
    const markerLayer = L.layerGroup();

    const heatData = (selectedMetric: HeatMetric): [number, number, number][] => {
      const weightTotal = points.reduce(
        (sum, point) => sum + (selectedMetric === 'unique' ? 1 : point.mentions),
        0
      );
      heatLayer.setOptions({ max: Math.max(1, weightTotal / 4) });
      return points.map(({ latitude, longitude, mentions }) => [
        latitude,
        longitude,
        selectedMetric === 'unique' ? 1 : mentions,
      ]);
    };
    heatLayer.setLatLngs(heatData(metric));

    points.forEach((point) => {
      const { place, latitude, longitude, guides } = point;
      const district = districtLabel(place.area);
      const relatedGuides = guides
        .map((guide) => `
          <button type="button" class="adv-guide-map__guide" data-guide-map-select="${guide.id}">
            ${escapeHtml(guide.title)}
          </button>
        `)
        .join('');
      const marker = L.circleMarker([latitude, longitude], {
        radius: 6,
        color: '#3e3a39',
        weight: 2,
        fillColor: '#e76f51',
        fillOpacity: 0.9,
      })
        .bindPopup(`
          <div class="adv-guide-map__popup">
            <strong>${escapeHtml(place.name)}</strong>
            ${district ? `<span class="adv-guide-map__district">${escapeHtml(district)}</span>` : ''}
            <div class="adv-guide-map__guides">${relatedGuides}</div>
          </div>
        `)
        .addTo(markerLayer);
      marker.on('popupopen', ({ popup }) => {
        popup.getElement()?.querySelectorAll<HTMLButtonElement>('[data-guide-map-select]').forEach((button) => {
          button.addEventListener('click', () => {
            const selectedGuide = guides.find((guide) => guide.id === Number(button.dataset.guideMapSelect));
            if (!selectedGuide) return;
            close();
            options.onGuideSelect(selectedGuide.id);
          });
        });
      });
    });

    const bounds = L.latLngBounds(points.map(({ latitude, longitude }) => L.latLng(latitude, longitude)));
    activeMap.fitBounds(bounds, { padding: [24, 24], maxZoom: points.length === 1 ? 12 : 9 });
    const syncZoomLayers = () => {
      if (activeMap.getZoom() >= 11) {
        if (activeMap.hasLayer(heatLayer)) activeMap.removeLayer(heatLayer);
        if (!activeMap.hasLayer(markerLayer)) markerLayer.addTo(activeMap);
      } else {
        if (activeMap.hasLayer(markerLayer)) activeMap.removeLayer(markerLayer);
        if (!activeMap.hasLayer(heatLayer)) heatLayer.addTo(activeMap);
      }
    };
    activeMap.on('zoomend', syncZoomLayers);
    syncZoomLayers();
    activeMap.on('click', (event) => {
      if (activeMap.getZoom() >= 11) return;

      const clickedPoint = activeMap.latLngToContainerPoint(event.latlng);
      const nearbyPoints = points.filter(({ latitude, longitude }) =>
        clickedPoint.distanceTo(activeMap.latLngToContainerPoint([latitude, longitude])) <= 60
      );
      if (!nearbyPoints.length) return;

      const nearbyBounds = L.latLngBounds(
        nearbyPoints.map(({ latitude, longitude }) => L.latLng(latitude, longitude))
      );
      if (nearbyBounds.getNorthEast().equals(nearbyBounds.getSouthWest())) {
        activeMap.setView(nearbyBounds.getCenter(), Math.min(13, activeMap.getZoom() + 2));
      } else {
        activeMap.fitBounds(nearbyBounds, { padding: [60, 60], maxZoom: 13 });
      }
    });

    overlay.querySelectorAll<HTMLButtonElement>('[data-guide-map-metric]').forEach((button) => {
      button.addEventListener('click', () => {
        const nextMetric = button.dataset.guideMapMetric;
        if (nextMetric !== 'unique' && nextMetric !== 'mentions') return;
        metric = nextMetric;
        heatLayer.setLatLngs(heatData(metric));
        const count = overlay.querySelector<HTMLElement>('[data-guide-map-count]');
        if (count) {
          count.textContent = metric === 'unique'
            ? `不同地點 ${points.length} 個`
            : `路線提及 ${points.reduce((sum, point) => sum + point.mentions, 0)} 次`;
        }
        overlay.querySelectorAll('[data-guide-map-metric]').forEach((metricButton) => {
          metricButton.setAttribute('aria-pressed', String(metricButton === button));
        });
      });
    });

    requestAnimationFrame(() => activeMap.invalidateSize());
  } catch (error) {
    console.error('街區地圖初始化失敗', error);
    map?.remove();
    map = null;
    const stage = overlay.querySelector('.adv-tripmap__stage');
    if (stage) stage.innerHTML = '<p class="adv-guide-map__empty">地圖載入失敗，請關閉後再試一次</p>';
  }
}
