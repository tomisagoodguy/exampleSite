/**
 * 願望清單「清單｜地圖」的地圖（分包，切到地圖才載入）：篩選後有座標的地點畫成聚合點，
 * 點聚合放大、點地點跳出名字、地區與「🗳️ 提案」。同一個容器只建一次地圖，之後重畫只換點。
 */
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import type { PlaceEntry } from '../../shared/types';
import { CATEGORY_CONFIG } from './data';

export interface PlaceMapHandle {
  /** 換成新的地點（篩選變了）；容器剛從隱藏變顯示時也要叫，地圖會重算大小 */
  update: (places: PlaceEntry[]) => void;
}

/** 台灣本島中心，沒有點時的預設視角 */
const TAIWAN: L.LatLngTuple = [23.7, 120.9];

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

/** leaflet.markercluster 是 UMD，執行時直接拿全域的 L 來擴充，所以先掛上再載入 */
async function loadCluster(): Promise<void> {
  (window as unknown as { L: typeof L }).L = L;
  await import('leaflet.markercluster');
}

function clusterIcon(cluster: L.MarkerCluster): L.DivIcon {
  const n = cluster.getChildCount();
  const size = n < 10 ? 34 : n < 100 ? 42 : n < 1000 ? 50 : 58;
  return L.divIcon({
    html: `<span>${n}</span>`,
    className: 'adv-pmap-cluster',
    iconSize: [size, size],
  });
}

function placeIcon(p: PlaceEntry): L.DivIcon {
  const color = CATEGORY_CONFIG[p.category]?.color ?? '#999';
  return L.divIcon({
    html: `<span style="--cat-color:${color}"></span>`,
    className: 'adv-pmap-dot',
    iconSize: [20, 20],
  });
}

function popupContent(p: PlaceEntry, onPropose: (p: PlaceEntry) => void): HTMLElement {
  const el = document.createElement('div');
  el.className = 'adv-pmap-pop';
  const label = CATEGORY_CONFIG[p.category]?.label ?? p.category;
  el.innerHTML = `<strong>${escapeHtml(p.name)}</strong>
    <span>${escapeHtml([label, p.area ?? ''].filter(Boolean).join('・'))}</span>
    <button type="button" class="adv-pmap-pop__go">🗳️ 提案</button>`;
  el.querySelector('button')?.addEventListener('click', () => onPropose(p));
  return el;
}

/**
 * 在 mount 裡建地圖並畫上 places（沒座標的略過，由呼叫端顯示幾筆不在地圖上）。
 * onPropose：按了跳出框裡的「🗳️ 提案」。
 */
export async function openPlaceMap(
  mount: HTMLElement,
  places: PlaceEntry[],
  onPropose: (p: PlaceEntry) => void
): Promise<PlaceMapHandle> {
  await loadCluster();
  const map = L.map(mount, { zoomControl: true, maxZoom: 17 }).setView(TAIWAN, 7);
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 17,
    maxNativeZoom: 16,
    attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors',
  }).addTo(map);
  const cluster = L.markerClusterGroup({
    chunkedLoading: true,
    showCoverageOnHover: false,
    maxClusterRadius: 60,
    iconCreateFunction: clusterIcon,
  });
  map.addLayer(cluster);

  // 地點組合（id 清單）變了才重新對焦；只是資料重新整理（例如在地圖上按提案）就保留使用者目前的視角
  let fittedKey: string | null = null;
  // 手機上切到提案／行程時這段是 display:none，0×0 的容器算不出縮放：先記著，等看得到再畫
  let pending: PlaceEntry[] | null = null;
  const visible = () => mount.offsetWidth > 0 && mount.offsetHeight > 0;

  const draw = (next: PlaceEntry[]) => {
    map.invalidateSize();
    cluster.clearLayers();
    const markers = next.flatMap((p) => {
      if (p.lat == null || p.lng == null) return [];
      const m = L.marker([p.lat, p.lng], { icon: placeIcon(p), title: p.name, keyboard: true });
      m.bindPopup(() => popupContent(p, onPropose));
      return [m];
    });
    cluster.addLayers(markers);
    const key = next.map((p) => p.id).join(',');
    if (key === fittedKey) return;
    fittedKey = key;
    if (markers.length) map.fitBounds(cluster.getBounds(), { padding: [24, 24], maxZoom: 14 });
    else map.setView(TAIWAN, 7);
  };

  const update = (next: PlaceEntry[]) => {
    if (visible()) {
      pending = null;
      draw(next);
    } else {
      pending = next;
    }
  };

  new ResizeObserver(() => {
    if (pending && visible()) update(pending);
  }).observe(mount);

  update(places);
  return { update };
}
