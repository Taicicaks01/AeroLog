// Tampilan 3D berbasis CesiumJS: pesawat dengan propeller & permukaan kendali bergerak,
// lintasan berwarna per flight mode, waypoint misi, dan beberapa mode kamera:
//   follow : kamera mengikuti pesawat, bisa diputar (drag kiri), zoom (scroll), tilt (drag kanan/tengah)
//   chase  : kamera di belakang pesawat mengikuti heading (dihaluskan); scroll = jarak
//   tail   : kamera menempel di ekor (ikut roll/pitch); scroll = jarak
//   bird   : dari atas mengikuti pesawat; bisa diputar & zoom
//   free   : kamera bebas (pan/rotate/zoom), tidak mengikuti pesawat
import { useEffect, useRef } from 'react';
import { clock } from '../lib/clock.js';
import { modeColor } from '../lib/modes.js';
import { planeModelUrl } from '../lib/planeModel.js';

const C = () => window.Cesium;
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const MAX_DEFL = (25 * Math.PI) / 180; // defleksi visual maksimum permukaan kendali (dikali deflScale)
const GROUND = 0.3;

export default function Viewer3D({ log, camMode, tail = 'auto', active = true, deflScale = 1, quality = 'high', onReady }) {
  const el = useRef(null);
  const viewerRef = useRef(null);
  const camRef = useRef(camMode);
  camRef.current = camMode;
  const deflRef = useRef(deflScale);
  deflRef.current = deflScale;

  // buat viewer sekali
  useEffect(() => {
    const Cesium = C();
    if (!Cesium || !el.current) return undefined;
    Cesium.Ion.defaultAccessToken = '';
    const viewer = new Cesium.Viewer(el.current, {
      baseLayer: false, animation: false, timeline: false, baseLayerPicker: false, geocoder: false, homeButton: false,
      sceneModePicker: false, navigationHelpButton: false, fullscreenButton: false, infoBox: false, selectionIndicator: false,
      terrainProvider: new Cesium.EllipsoidTerrainProvider(), shouldAnimate: true, requestRenderMode: false,
    });
    Cesium.TileMapServiceImageryProvider.fromUrl(Cesium.buildModuleUrl('Assets/Textures/NaturalEarthII'))
      .then((p) => viewer.imageryLayers.addImageryProvider(p, 0)).catch(() => {});
    viewer.imageryLayers.addImageryProvider(new Cesium.UrlTemplateImageryProvider({ url: ESRI, maximumLevel: 19, credit: 'Esri World Imagery' }));
    const { scene } = viewer;
    scene.globe.enableLighting = false;
    scene.globe.depthTestAgainstTerrain = false;
    scene.globe.maximumScreenSpaceError = 1.0; // citra satelit lebih tajam (tile resolusi lebih tinggi)
    scene.fog.enabled = false;
    scene.postProcessStages.fxaa.enabled = true;
    // Kualitas render: gambar pada resolusi asli layar (DPI Windows 125–150% tidak lagi buram/pecah)
    viewer.useBrowserRecommendedResolution = false;
    viewer.resolutionScale = 1;
    // MSAA 4× bila didukung; FXAA (yang sedikit membuat gambar buram) hanya dipakai bila MSAA tidak ada
    if (scene.msaaSupported) { scene.msaaSamples = 4; scene.postProcessStages.fxaa.enabled = false; }
    // Lampu "headlight" mengikuti arah kamera → model selalu terang dari sudut mana pun
    const light = new Cesium.DirectionalLight({ direction: Cesium.Cartesian3.clone(viewer.camera.directionWC), intensity: 2.2 });
    scene.light = light;
    scene.preRender.addEventListener(() => {
      const d = viewer.camera.directionWC; const r = viewer.camera.rightWC; const u = viewer.camera.upWC;
      // sedikit dari kanan-atas kamera supaya ada bayangan (shading) yang memberi kesan volume
      light.direction = Cesium.Cartesian3.normalize(new Cesium.Cartesian3(d.x + 0.35 * r.x - 0.45 * u.x, d.y + 0.35 * r.y - 0.45 * u.y, d.z + 0.35 * r.z - 0.45 * u.z), light.direction);
    });
    // kontrol kamera: drag kiri = putar/geser, drag kanan = zoom, drag tengah / Ctrl+drag = tilt, scroll = zoom
    const ctl = scene.screenSpaceCameraController;
    ctl.minimumZoomDistance = 1.5;
    ctl.maximumZoomDistance = 20000;
    ctl.inertiaSpin = 0.6; ctl.inertiaTranslate = 0.6; ctl.inertiaZoom = 0.5;
    viewer.cesiumWidget.screenSpaceEventHandler.removeInputAction(Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
    viewerRef.current = viewer;
    window.__viewer = viewer; // hook debug (DevTools)
    onReady?.(viewer);
    return () => { viewer.destroy(); viewerRef.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // kualitas render: 'high' = resolusi asli layar + MSAA 4× (tajam); 'fast' = untuk laptop/GPU lemah
  useEffect(() => {
    const v = viewerRef.current;
    if (!v || v.isDestroyed()) return;
    const hi = quality === 'high';
    v.useBrowserRecommendedResolution = !hi;
    v.scene.msaaSamples = hi && v.scene.msaaSupported ? 4 : 1;
    v.scene.postProcessStages.fxaa.enabled = !(hi && v.scene.msaaSupported);
    v.scene.globe.maximumScreenSpaceError = hi ? 1.0 : 2.0;
  }, [quality]);

  // hemat GPU: render loop Cesium dimatikan saat tab Replay tidak tampil
  useEffect(() => {
    const v = viewerRef.current;
    if (v && !v.isDestroyed()) v.useDefaultRenderLoop = active;
  }, [active]);

  // entitas untuk log aktif (mendukung baik penerbangan ber-GPS maupun mode Bench / Rig Test tanpa GPS)
  useEffect(() => {
    const Cesium = C();
    const viewer = viewerRef.current;
    if (!Cesium || !viewer) return undefined;
    const { Cartesian3, Quaternion, Math: CMath } = Cesium;
    viewer.trackedEntity = undefined;
    viewer.entities.removeAll();
    const P = log.path;
    const BENCH = { lat: -8.116, lng: 115.088, rel: 12 };
    const shadow = [];

    if (P) {
      const cart = (k) => Cartesian3.fromDegrees(P.lng[k], P.lat[k], Math.max(0, P.rel[k]) + GROUND);
      // ---- lintasan per segmen mode ----
      const stride = Math.max(1, Math.floor(P.t.length / 6000));
      for (const seg of log.modes.length ? log.modes : [{ t0: 0, t1: log.duration, name: 'PATH' }]) {
        const pts = [];
        for (let k = 0; k < P.t.length; k += stride) if (P.t[k] >= seg.t0 && P.t[k] <= seg.t1) pts.push(cart(k));
        if (pts.length < 2) continue;
        viewer.entities.add({ polyline: { positions: pts, width: 3, material: Cesium.Color.fromCssColorString(modeColor(seg.name)) } });
      }
      for (let k = 0; k < P.t.length; k += stride * 2) shadow.push(Cartesian3.fromDegrees(P.lng[k], P.lat[k], 0.05));
      if (shadow.length > 1) viewer.entities.add({ polyline: { positions: shadow, width: 1.5, material: Cesium.Color.BLACK.withAlpha(0.35) } });
      viewer.entities.add({ position: Cartesian3.fromDegrees(P.home.lng, P.home.lat, 0.2), point: { pixelSize: 10, color: Cesium.Color.LIME, outlineColor: Cesium.Color.BLACK, outlineWidth: 2 }, label: { text: 'H', font: 'bold 14px sans-serif', pixelOffset: new Cesium.Cartesian2(0, -16), fillColor: Cesium.Color.WHITE, outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE } });
      const wps = log.mission.filter((m) => m.lat && m.lng && m.num > 0);
      if (wps.length) {
        const wpPos = wps.map((w) => Cartesian3.fromDegrees(w.lng, w.lat, Math.max(0, w.alt) + GROUND));
        viewer.entities.add({ polyline: { positions: wpPos, width: 2, material: new Cesium.PolylineDashMaterialProperty({ color: Cesium.Color.WHITE.withAlpha(0.8), dashLength: 12 }) } });
        wps.forEach((w, i) => viewer.entities.add({ position: wpPos[i], point: { pixelSize: 9, color: Cesium.Color.RED, outlineColor: Cesium.Color.WHITE, outlineWidth: 2 }, label: { text: `WP ${w.num}`, font: '13px sans-serif', pixelOffset: new Cesium.Cartesian2(0, -18), fillColor: Cesium.Color.WHITE, style: Cesium.LabelStyle.FILL_AND_OUTLINE, outlineWidth: 3 } }));
      }
    } else {
      // Mode Bench / Rig Test 3D: sumbu acuan Utara–Selatan & Barat–Timur di bawah pesawat agar perubahan yaw/roll/pitch jelas
      const d = 0.00012;
      viewer.entities.add({ polyline: { positions: [Cartesian3.fromDegrees(BENCH.lng, BENCH.lat - d, GROUND), Cartesian3.fromDegrees(BENCH.lng, BENCH.lat + d, GROUND)], width: 2, material: Cesium.Color.CYAN.withAlpha(0.55) } });
      viewer.entities.add({ polyline: { positions: [Cartesian3.fromDegrees(BENCH.lng - d, BENCH.lat, GROUND), Cartesian3.fromDegrees(BENCH.lng + d, BENCH.lat, GROUND)], width: 2, material: Cesium.Color.WHITE.withAlpha(0.35) } });
      viewer.entities.add({ position: Cartesian3.fromDegrees(BENCH.lng, BENCH.lat + d, GROUND), label: { text: 'N', font: 'bold 13px sans-serif', fillColor: Cesium.Color.CYAN, style: Cesium.LabelStyle.FILL_AND_OUTLINE, outlineWidth: 2 } });
    }

    // ---- state pesawat, dihitung SEKALI per nilai waktu (entitas & kamera memakai state yang sama → tidak jitter) ----
    const NWU = Cesium.Transforms.localFrameToFixedFrameGenerator('north', 'west');
    const S = { t: NaN, pos: new Cartesian3(), hpr: new Cesium.HeadingPitchRoll(), q: new Quaternion(), ctl: { ail: 0, elev: 0, rudd: 0, thr: 0 } };
    const getState = () => {
      const t = clock.get().t;
      if (t === S.t && !window.__ctlOverride) return S;
      S.t = t;
      const p = log.smoothPosition(t) ?? BENCH;
      Cartesian3.fromDegrees(p.lng, p.lat, Math.max(0, p.rel) + GROUND, Cesium.Ellipsoid.WGS84, S.pos);
      S.hpr.heading = CMath.toRadians(log.smooth('ATT', 'Yaw', t, true) || 0);
      S.hpr.pitch = CMath.toRadians(log.smooth('ATT', 'Pitch', t) || 0);
      S.hpr.roll = CMath.toRadians(log.smooth('ATT', 'Roll', t) || 0);
      Cesium.Transforms.headingPitchRollQuaternion(S.pos, S.hpr, Cesium.Ellipsoid.WGS84, NWU, S.q);
      S.ctl = window.__ctlOverride ?? log.controls(t); // __ctlOverride: hook uji visual (DevTools)
      return S;
    };

    // ---- animasi node model (sumbu dalam frame glTF: X = bentang/kiri, Y = atas, Z = depan) ----
    const AX = new Cartesian3(1, 0, 0); const AY = new Cartesian3(0, 1, 0); const AZ = new Cartesian3(0, 0, 1);
    const rot = (axis, fn) => new Cesium.NodeTransformationProperty({ rotation: new Cesium.CallbackProperty(() => Quaternion.fromAxisAngle(axis, fn(getState().ctl) * deflRef.current), false) });
    let propAngle = 0; let lastWall = performance.now();
    const propRot = new Cesium.CallbackProperty(() => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastWall) / 1000);
      lastWall = now;
      const thr = getState().ctl.thr;
      if (clock.get().playing) propAngle = (propAngle + thr * 2 * Math.PI * 7 * dt * Math.min(clock.get().speed, 2)) % (2 * Math.PI);
      return Quaternion.fromAxisAngle(AZ, propAngle);
    }, false);
    const tailType = tail === 'auto' ? log.tail : tail;
    const nodeTransformations = {
      prop: new Cesium.NodeTransformationProperty({ rotation: propRot }),
      propdisc: new Cesium.NodeTransformationProperty({ scale: new Cesium.CallbackProperty(() => { const s = getState().ctl.thr > 0.12 ? 1 : 0.0001; return new Cartesian3(s, s, s); }, false) }),
      // roll kanan (ail > 0): aileron kanan naik, kiri turun
      aileron_r: rot(AX, (c) => c.ail * MAX_DEFL),
      aileron_l: rot(AX, (c) => -c.ail * MAX_DEFL),
      // pitch naik (elev > 0): trailing edge elevator naik
      elevator: rot(AX, (c) => c.elev * MAX_DEFL),
      // yaw kanan (rudd > 0): trailing edge rudder ke kanan
      rudder: rot(AY, (c) => c.rudd * MAX_DEFL),
      // V-tail: elevator = kedua panel naik; rudder kanan = panel kiri naik, panel kanan turun
      ruddervator_l: rot(AX, (c) => (c.elev + c.rudd) * MAX_DEFL * 0.7),
      ruddervator_r: rot(AX, (c) => (c.elev - c.rudd) * MAX_DEFL * 0.7),
    };
    const plane = viewer.entities.add({
      name: 'aircraft',
      position: new Cesium.CallbackProperty((time, result) => Cartesian3.clone(getState().pos, result), false),
      orientation: new Cesium.CallbackProperty((time, result) => Quaternion.clone(getState().q, result), false),
      model: { uri: planeModelUrl(tailType), minimumPixelSize: 96, maximumScale: 400, scale: 1.6, nodeTransformations },
      viewFrom: new Cartesian3(0, -18, 8),
    });

    // ---- kamera ----
    const cam = viewer.camera;
    const ctl = viewer.scene.screenSpaceCameraController;
    let lastMode = null;
    let chaseRange = 9;
    let chaseHeading = null;
    let orbit = null; // offset kamera (frame ENU pesawat) untuk mode follow/bird — diubah langsung oleh mouse user
    const ENU = new Cesium.Matrix4();
    let lastT = performance.now();
    const M = new Cesium.Matrix4();
    const onWheel = (e) => {
      const m = camRef.current;
      if (m === 'chase' || m === 'tail') { chaseRange = Math.min(200, Math.max(2.5, chaseRange * (e.deltaY > 0 ? 1.12 : 0.89))); e.preventDefault(); }
    };
    const canvas = viewer.scene.canvas;
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const enterMode = (mode) => {
      viewer.trackedEntity = undefined;
      cam.lookAtTransform(Cesium.Matrix4.IDENTITY);
      const s = getState();
      const locked = mode === 'chase' || mode === 'tail';
      ctl.enableInputs = !locked;
      if (mode === 'follow') {
        const h = s.hpr.heading;
        orbit = new Cartesian3(-Math.sin(h) * 11, -Math.cos(h) * 11, 4); // ENU (timur, utara, atas): di belakang pesawat
      } else if (mode === 'bird') {
        orbit = new Cartesian3(0, -2, 160);
      } else if (mode === 'free') {
        cam.flyToBoundingSphere(Cesium.BoundingSphere.fromPoints(shadow.length ? shadow : [s.pos]), { duration: 1.2, offset: new Cesium.HeadingPitchRange(0, CMath.toRadians(-40), 0) });
      }
      chaseHeading = null;
    };

    const onPre = () => {
      const s = getState();
      const mode = camRef.current;
      if (mode !== lastMode) { enterMode(mode); lastMode = mode; }
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastT) / 1000);
      lastT = now;
      if (mode === 'follow' || mode === 'bird') {
        // Kamera "orbit": setiap frame pusat rotasi dipindah ke posisi pesawat, sementara offset
        // relatif (hasil drag/scroll user pada frame sebelumnya) dipertahankan.
        if (orbit && cam.transform && !Cesium.Matrix4.equals(cam.transform, Cesium.Matrix4.IDENTITY)) orbit = Cartesian3.clone(cam.position, orbit);
        Cesium.Transforms.eastNorthUpToFixedFrame(s.pos, Cesium.Ellipsoid.WGS84, ENU);
        cam.lookAtTransform(ENU, orbit);
      } else if (mode === 'chase') {
        // heading kamera dihaluskan (low-pass) supaya tidak ikut getaran yaw
        const target = s.hpr.heading;
        if (chaseHeading === null) chaseHeading = target;
        let d = target - chaseHeading;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        chaseHeading += d * (1 - Math.exp(-dt * 4));
        cam.lookAt(s.pos, new Cesium.HeadingPitchRange(chaseHeading, CMath.toRadians(-14), chaseRange));
      } else if (mode === 'tail') {
        Cesium.Transforms.headingPitchRollToFixedFrame(s.pos, s.hpr, Cesium.Ellipsoid.WGS84, NWU, M);
        const k = chaseRange / 9;
        const dest = Cesium.Matrix4.multiplyByPoint(M, new Cartesian3(-4.5 * k, 0, 0.9 * k), new Cartesian3());
        const dir = Cartesian3.normalize(Cesium.Matrix4.multiplyByPointAsVector(M, new Cartesian3(1, 0, -0.12), new Cartesian3()), new Cartesian3());
        const up = Cartesian3.normalize(Cesium.Matrix4.multiplyByPointAsVector(M, Cartesian3.UNIT_Z, new Cartesian3()), new Cartesian3());
        cam.setView({ destination: dest, orientation: { direction: dir, up } });
      }
    };
    viewer.scene.preRender.addEventListener(onPre);
    const home = P ? P.home : BENCH;
    cam.setView({ destination: Cartesian3.fromDegrees(home.lng, home.lat, P ? 400 : 40) });
    return () => {
      canvas.removeEventListener('wheel', onWheel);
      if (viewer.isDestroyed()) return;
      viewer.trackedEntity = undefined;
      viewer.scene.preRender.removeEventListener(onPre);
      viewer.entities.remove(plane);
    };
  }, [log, tail]);

  return <div ref={el} className="full" />;
}
