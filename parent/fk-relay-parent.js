// FK Relay - page side. Run this in the Giraffe project page (page JS context, same way the
// old console scripts ran). It finds the FK Relay panel and gives back a loadGiJs() that works
// like the removed console one: every gi.foo(...) is sent to the panel, which runs it through
// the iframe SDK and returns the result.
//
//   const gi = await loadGiJs();            // drop-in for existing FK scripts
//   await fkRelay.ping();                    // { app:'fk-relay', version, projectOrigin, ... }
//   await fkRelay.run('return await gi.getProjects()');   // whole script inside the panel
//
// Idempotent: running it twice keeps one listener.
//
// SOURCE FILE. `npm run build` bundles proj4 into docs/fk-relay-parent.js, which is what pages load.
import proj4 from 'proj4';
(function () {
  if (window.fkRelay && window.fkRelay.__v) return;
  const VERSION = '1.2.0';
  const pending = new Map();
  // Only a panel served from one of these addresses is trusted as the relay. Any other app panel in
  // the project could answer the discovery ping, so its origin is checked before it is accepted.
  const RELAY_ORIGINS = ['https://shawnreed.github.io', 'http://localhost:5177', 'http://127.0.0.1:5177'];
  let target = null;        // the relay panel's window, once found
  let targetOrigin = null;  // and the address it was served from
  let seq = 0;

  window.addEventListener('message', (event) => {
    const m = event.data;
    if (!m || typeof m !== 'object' || m.fkRelayReply !== 1) return;
    if (!RELAY_ORIGINS.includes(event.origin)) return;
    const p = pending.get(m.id);
    if (!p) return;
    if (p.discover) { target = event.source; targetOrigin = event.origin; }
    else if (event.source !== target || event.origin !== targetOrigin) return;
    pending.delete(m.id);
    if (m.ok) p.resolve(m.result);
    else {
      const e = new Error((m.error && m.error.message) || 'FK Relay call failed');
      e.relay = m.error; e.ms = m.ms; p.reject(e);
    }
  });

  // every frame in the page, nested ones too (frames/length are readable across origins)
  function allFrames(win, out = []) {
    for (let i = 0; i < win.frames.length; i++) {
      const f = win.frames[i];
      out.push(f);
      try { allFrames(f, out); } catch (e) { /* ignore */ }
    }
    return out;
  }

  function timer(ms, fn) {      // worker timer: page timers crawl in a hidden tab
    try {
      const w = new Worker(URL.createObjectURL(new Blob(
        [`setTimeout(()=>postMessage(1),${ms})`], { type: 'text/javascript' })));
      w.onmessage = () => { w.terminate(); fn(); };
      return () => w.terminate();
    } catch (e) { const t = setTimeout(fn, ms); return () => clearTimeout(t); }
  }

  function find(timeoutMs = 4000) {
    if (target && !target.closed) return Promise.resolve(target);
    target = null;
    return new Promise((resolve, reject) => {
      const id = 'd' + (++seq) + '-' + Date.now();
      const cancel = timer(timeoutMs, () => {
        if (pending.has(id)) { pending.delete(id);
          reject(new Error('FK Relay panel not found. Add or open the FK Relay app panel in this project, then retry.')); }
      });
      pending.set(id, { discover: true, resolve: (r) => { cancel(); resolve(target); }, reject });
      for (const f of allFrames(window)) {
        try { f.postMessage({ fkRelay: 1, id, op: 'ping' }, '*'); } catch (e) { /* ignore */ }
      }
    });
  }

  async function send(msg) {
    const win = await find();
    const id = 'c' + (++seq) + '-' + Date.now();
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      try { win.postMessage(Object.assign({ fkRelay: 1, id }, msg), targetOrigin); }
      catch (e) { pending.delete(id); reject(e); }
    });
  }

  const call  = (method, args = []) => send({ op: 'call', method, args });
  const run   = (code) => send({ op: 'run', code });
  const state = (keys) => send({ op: 'state', keys });
  const ping  = async () => { target = null; await find(); return send({ op: 'ping' }); };

  // ---- loadGiJs() stand-in -------------------------------------------------
  const FUNCTIONS = ["activateDrawingLayer","activateLensLayer","activateScenario","activateViewLayers","addContentPackToProject","addFlow","addFlowDag","addHtmlPopup","addIframePopup","addLayerToProject","addMapboxEventListener","addProjectLayer","addTempLayer","addTempLayerGeoJSON","bulkCreateProjects","changeLayerOpacity","changeLayerVisibility","clearIsolatedFeatures","clearSDKPopup","closeAppPanel","createApp","createBlock","createDrawingLayer","createGeoJSONLayer","createLayer","createLayerGroup","createProject","createProjectAttachmentPrompt","createRawSection","createRawSections","createUsage","deactivateLensLayer","deleteApp","deleteBlock","deleteDrawingLayer","deleteFlow","deleteFlowDag","deleteProjectLayer","deleteRawSection","deleteRawSections","deleteScenario","deleteUsage","disableBottomBarIframe","disableIsolateMode","disableMapCamera","disableMapContentEvents","disableMapHover","disableSdkRender","drawPoint","duplicateDrawingLayer","duplicateScenario","enableBottomBarIframe","enableIsolateMode","enableMapCamera","enableMapContentEvents","enableMapHover","enterBlockEditMode","enterGroupEditMode","evaluateFeatures","exitBlockEditMode","exitGroupEditMode","featureArea","fetchAppCredentials","fetchContentPacks","fetchCredentials","fetchPackContents","fetchProjectDetails","fetchProjectFiles","fetchUserFiles","fetchVistas","fetchWorkspaceDetails","fitBounds","flyTo","fromProjected","getAnalyticsResult","getAppPanels","getBlock","getBlockEditStatus","getBlocks","getFeatureState","getFlowHandleNodeTypes","getGeoTiff","getGltf","getGroupEditMode","getIsolateMode","getIsolatedFeatures","getLassoShape","getLassoedLensedFeatures","getLassoedProjectFeatures","getLayerContents","getLayerPermission","getLensedFeatureMap","getMapBounds","getMapCamera","getMapStyle","getMapboxLayerIdsForLayer","getNode","getParameterNode","getParameterNodeDefaultTransform","getPng","getPng2D","getPng3D","getProjectApp","getProjectAttachmentPrompt","getProjectBundle","getProjectFlows","getProjectUsages","getProjects","getQueriedFeature","getScenarioFeatures","getScenarios","getSdkRenderEnabled","getSelectableProjectFeatures","getSelectedFeatures","getSourceLayerDetails","getTeamList","getTempUrl","getTerrainMeshes","getTiles","getUrlParams","getUsage","getUserClaimsJwt","getUserData","getUserDrawnLineString","getUserDrawnPoint","getUserDrawnPolygon","getVectorLayerContents","getVisibleScenarios","importRawSections","insertBlock","listHostedApps","loadImage","moveLayerTreeItemIntoGroup","navigateTo","openAppPanel","openProject","patchProperties","pickRawSections","queryRenderedFeatures","readyToClose","removeFeatureState","removeLayerFromProject","removeLayerGroup","removeLayers","removeMapboxEventListener","removeTempLayer","renameDrawingLayer","renameLayerGroup","renameScenario","reorderLayerTreeItem","resetLayerLens","selectProjectAttachmentPrompt","setContextMenuItems","setDrawTool","setDrawingLayerLocked","setFeatureState","setFlowDrawingOverlay","setHighlightedFeatures","setIsolatedFeatures","setLayerGroupExpanded","setLayerStyleByLens","setMapCamera","setScenarioVisibility","setSdkRender","setSelectedFeatures","setTiles","setTopView","setUserData","shareWithTeam","soloScenario","stackFeatures","switchLayout","syncToProjects","toProjected","toggleLensLayer","updateApp","updateBlock","updateFlowDags","updateFlows","updateGeoJSONLayerContents","updateLayer","updateLayerStyle","updateLayerTreeVisibility","updateLayout","updateProject","updateProjectApp","updateRawSection","updateRawSections","updateTempLayerGeoJSON","updateUiLayout","updateUsage","updateWorkspaceDetails","uploadProjectAttachment","validateLensStyle"];
  // Constants the console gi carried. Values are filled in by fkRelay.setConstants() once known.
  const CONSTANTS = {};
  const NOT_CALLS = new Set(['then', 'catch', 'finally', 'toJSON', 'toString', 'valueOf', 'constructor',
    'inspect', 'nodeType', 'tagName', 'length', 'prototype']);

  // gi.map: the console handed out the live Mapbox map. Through the panel only the camera reaches
  // us, so gi.map covers getCenter/getZoom/getBearing/getPitch (from the last camera read) and
  // jumpTo/flyTo (sent as camera calls). Anything else throws and names the replacement.
  let camera = null;
  function lngLat(c) {
    const ll = Array.isArray(c) ? { lng: c[0], lat: c[1] } : { lng: c.lng, lat: c.lat };
    return Object.assign(ll, { toArray: () => [ll.lng, ll.lat] });
  }
  const map = new Proxy({}, {
    get(_t, k) {
      if (k === 'getCenter') return () => {
        if (!camera || !camera.center) throw new Error('gi.map.getCenter: no camera read yet - call await fkRelay.readCamera() first');
        return lngLat(camera.center); };
      if (k === 'getZoom') return () => camera && camera.zoom;
      if (k === 'getBearing') return () => camera && camera.bearing;
      if (k === 'getPitch') return () => camera && camera.pitch;
      if (k === 'jumpTo' || k === 'flyTo' || k === 'easeTo') return (o) => {
        const p = call('setMapCamera', [o]); p.catch(() => {}); return p; };
      if (typeof k !== 'string' || k === 'then') return undefined;
      return () => { throw new Error('gi.map.' + k + ' is not available through FK Relay (no direct Mapbox map). '
        + 'Use the SDK call that does the same job, e.g. getPng2D/getPng3D for captures, setMapCamera for the view.'); };
    }
  });
  async function readCamera() {
    camera = await call('getMapCamera', []);
    if (camera && !camera.center && camera.lng !== undefined) camera = { center: [camera.lng, camera.lat] };
    return camera;
  }

  // ---- calls the console answered at once ----------------------------------
  // FK scripts use toProjected / fromProjected / featureArea as plain functions, with no await. Through
  // the panel they would return promises and the geometry would be garbage, so they are computed here
  // with the projection the SDK publishes in getProjector (LCC about the anchor, EPSG:3857 near the
  // equator). fkRelay.call('toProjected', [...]) still asks Giraffe, to check one against the other.
  const projectors = new Map();
  function projector(anchor) {
    const lng = Array.isArray(anchor) ? anchor[0] : anchor && anchor.lng;
    const lat = Array.isArray(anchor) ? anchor[1] : anchor && anchor.lat;
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) throw new Error('FK Relay projection: pass an anchor [lng, lat]');
    const key = lng + ',' + lat;
    if (!projectors.has(key)) projectors.set(key, proj4(Math.abs(lat) < 1 ? 'EPSG:3857'
      : `+proj=lcc +lat_0=${lat} +lat_1=${lat + 0.1} +lat_2=${lat - 0.1} +lon_0=${lng} +units=m +no_defs +ellps=WGS84`));
    return projectors.get(key);
  }
  const mapCoords = (c, fn) => (typeof c[0] === 'number' ? fn(c.slice(0, 2)).concat(c.slice(2)) : c.map((d) => mapCoords(d, fn)));
  function mapGeo(g, fn) {
    if (!g) return g;
    if (Array.isArray(g)) return g.map((f) => mapGeo(f, fn));
    if (g.type === 'FeatureCollection') return Object.assign({}, g, { features: g.features.map((f) => mapGeo(f, fn)) });
    if (g.type === 'Feature') return Object.assign({}, g, { geometry: mapGeo(g.geometry, fn) });
    if (g.type === 'GeometryCollection') return Object.assign({}, g, { geometries: g.geometries.map((x) => mapGeo(x, fn)) });
    return Object.assign({}, g, { coordinates: mapCoords(g.coordinates, fn) });
  }
  const toProjected = (g, anchor) => { const p = projector(anchor); return mapGeo(g, (c) => p.forward(c)); };
  const fromProjected = (g, anchor) => { const p = projector(anchor); return mapGeo(g, (c) => p.inverse(c)); };
  function featureArea(f) {                          // square meters
    const g = f && (f.geometry || f);
    const polys = !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    if (!polys.length) return 0;
    const p = projector(polys[0][0][0]);
    const ring = (r) => { const q = r.map((c) => p.forward(c.slice(0, 2))); let a = 0;
      for (let i = 0; i < q.length; i++) { const b = q[(i + 1) % q.length]; a += q[i][0] * b[1] - b[0] * q[i][1]; }
      return Math.abs(a) / 2; };
    return polys.reduce((t, rings) => t + rings.reduce((a, r, i) => a + (i ? -ring(r) : ring(r)), 0), 0);
  }
  const SYNC = { toProjected, fromProjected, featureArea };

  function makeGi() {
    const base = {};
    for (const n of FUNCTIONS) base[n] = (...args) => call(n, args);
    Object.assign(base, SYNC, CONSTANTS);
    base.map = map;
    base.__fkRelay = VERSION;
    return new Proxy(base, {
      get(t, k, r) {
        if (k in t) return Reflect.get(t, k, r);
        // Only SDK-shaped names become calls; flags (__x), probes and constants stay undefined so
        // checks like `gi.__fkGuarded` or `gi.then` read false.
        if (typeof k !== 'string' || !/^[a-z][A-Za-z0-9]*$/.test(k) || NOT_CALLS.has(k)) return undefined;
        return (...args) => call(k, args);          // a call newer than the list above
      }
    });
  }

  async function loadGiJsRelay() {
    await find();
    try { await readCamera(); } catch (e) { /* camera read is best effort */ }
    return makeGi();
  }
  loadGiJsRelay.__fkRelay = VERSION;

  const native = typeof window.loadGiJs === 'function' && !window.loadGiJs.__fkRelay ? window.loadGiJs : null;
  if (!native) window.loadGiJs = loadGiJsRelay;

  window.fkRelay = { __v: VERSION, find, ping, call, run, state, readCamera, loadGiJs: loadGiJsRelay,
    nativeLoadGiJs: native, setConstants: (o) => Object.assign(CONSTANTS, o), functions: FUNCTIONS,
    get origin() { return targetOrigin; } };
})();
