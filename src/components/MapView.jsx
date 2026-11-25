// Peta 2D (Leaflet): citra satelit, lintasan berwarna per mode, waypoint, posisi pesawat.
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { clock } from '../lib/clock.js';
import { modeColor } from '../lib/modes.js';

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const OSM = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

export default function MapView({ log, follow = false, compact = false }) {
  const el = useRef(null);
  const mapRef = useRef(null);
  const followRef = useRef(follow);
  followRef.current = follow;

  useEffect(() => {
    const map = L.map(el.current, { zoomControl: true, attributionControl: true, preferCanvas: true });
    const sat = L.tileLayer(ESRI, { maxZoom: 21, maxNativeZoom: 19, detectRetina: true, attribution: 'Esri' }).addTo(map);
    const osm = L.tileLayer(OSM, { maxZoom: 21, maxNativeZoom: 19, detectRetina: true, attribution: '© OpenStreetMap' });
    L.control.layers({ Satellite: sat, OpenStreetMap: osm }, null, { position: 'topright' }).addTo(map);
    mapRef.current = map;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el.current);
    return () => { ro.disconnect(); map.remove(); };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !log.path) return undefined;
    const P = log.path;
    const group = L.layerGroup().addTo(map);
    const stride = Math.max(1, Math.floor(P.t.length / 5000));
    for (const seg of log.modes.length ? log.modes : [{ t0: 0, t1: log.duration, name: 'PATH' }]) {
      const pts = [];
      for (let k = 0; k < P.t.length; k += stride) if (P.t[k] >= seg.t0 && P.t[k] <= seg.t1) pts.push([P.lat[k], P.lng[k]]);
      if (pts.length > 1) L.polyline(pts, { color: modeColor(seg.name), weight: 3, opacity: 0.95 }).addTo(group).bindTooltip(seg.name);
    }
    const wps = log.mission.filter((m) => m.lat && m.lng && m.num > 0);
    if (wps.length) {
      L.polyline(wps.map((w) => [w.lat, w.lng]), { color: '#ffd23f', weight: 2, dashArray: '6 6' }).addTo(group);
      wps.forEach((w) => L.circleMarker([w.lat, w.lng], { radius: 5, color: '#fff', weight: 2, fillColor: '#e5484d', fillOpacity: 1 }).addTo(group).bindTooltip(`WP ${w.num} · ${w.alt.toFixed(0)} m`));
    }
    L.circleMarker([P.home.lat, P.home.lng], { radius: 6, color: '#000', weight: 2, fillColor: '#30e070', fillOpacity: 1 }).addTo(group).bindTooltip('Home');
    const icon = L.divIcon({ className: '', html: '<div class="plane-icon" style="width:30px;height:30px;filter:drop-shadow(0 0 3px #000)"><svg viewBox="0 0 30 30" width="30" height="30"><path d="M15 2 L17 11 L28 15 L28 17.5 L17 15.5 L16.5 23 L20 26 L20 27.5 L15 26.5 L10 27.5 L10 26 L13.5 23 L13 15.5 L2 17.5 L2 15 L13 11 Z" fill="#5ab0ff" stroke="#fff" stroke-width="1"/></svg></div>', iconSize: [30, 30], iconAnchor: [15, 15] });
    const marker = L.marker([P.lat[0], P.lng[0]], { icon, interactive: false }).addTo(group);
    const bounds = L.latLngBounds(Array.from(P.lat, (la, i) => [la, P.lng[i]]).filter((_, i) => i % stride === 0));
    map.fitBounds(bounds.pad(0.1));

    let raf = 0;
    const update = () => {
      raf = 0;
      const t = clock.get().t;
      const p = log.position(t);
      if (!p || !Number.isFinite(p.lat)) return;
      marker.setLatLng([p.lat, p.lng]);
      const yaw = log.at('ATT', 'Yaw', t, true) || 0;
      const node = marker.getElement()?.firstChild;
      if (node) node.style.transform = `rotate(${yaw}deg)`; // ikon menghadap utara
      if (followRef.current && !map.getBounds().pad(-0.25).contains([p.lat, p.lng])) map.panTo([p.lat, p.lng], { animate: true, duration: 0.4 });
    };
    update();
    const unsub = clock.subscribe(() => { if (!raf) raf = requestAnimationFrame(update); });
    return () => { unsub(); cancelAnimationFrame(raf); group.remove(); };
  }, [log]);

  // className elemen Leaflet tidak boleh diubah React (Leaflet menambah kelasnya sendiri)
  return <div ref={el} className="full" />;
}
