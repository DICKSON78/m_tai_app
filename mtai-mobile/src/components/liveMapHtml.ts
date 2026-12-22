/**
 * Leaflet + OpenStreetMap page shared by LiveMap.web (iframe) and
 * LiveMap.native (WebView). The host posts `{ type: 'state', ... }`
 * messages; the page animates the vehicle between positions like a
 * ride-hailing app, draws the road route (OSRM, with a straight-line
 * fallback) and keeps everything in view until the user pans.
 */
export interface LatLng {
  lat: number;
  lng: number;
}

export interface MapPin extends LatLng {
  id: string | number;
  label?: string;
  sub?: string;
}

export interface LiveMapState {
  pickup?: (LatLng & { label?: string }) | null;
  destination?: (LatLng & { label?: string }) | null;
  /** The moving vehicle (transporter) */
  vehicle?: (LatLng & { label?: string }) | null;
  /** Which stop the vehicle is heading to; decides the highlighted route */
  headingTo?: 'pickup' | 'destination' | null;
  /** Extra space kept clear of overlays when fitting (px) */
  fitPadding?: { top?: number; bottom?: number };
  /** Extra job pins (transporter map) */
  pins?: MapPin[];
  /**
   * Turn-by-turn mode: the map follows the vehicle up close and the page
   * posts the road route with its turns (`route` message, `steps`).
   */
  nav?: boolean;
}

/** One turn of the road route (OSRM maneuver). */
export interface RouteStep {
  type: string;
  modifier?: string;
  name?: string;
  exit?: number;
  /** metres of this step (from this turn to the next) */
  distance: number;
  lat: number;
  lng: number;
}

export const LIVE_MAP_HTML = `<!DOCTYPE html>
<html><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>
  html,body,#map{height:100%;margin:0;padding:0;background:#eef2f5;font-family:-apple-system,Segoe UI,Roboto,sans-serif}
  .leaflet-control-attribution{font-size:9px}
  .pin{width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.3);border:2px solid #fff}
  .pin span{transform:rotate(45deg);color:#fff;font-weight:700;font-size:12px}
  .pin.a{background:#0B132B}.pin.b{background:#00A886}.pin.j{background:#F59E0B}
  .car{width:40px;height:40px;display:flex;align-items:center;justify-content:center}
  .car .pulse{position:absolute;width:40px;height:40px;border-radius:50%;background:rgba(0,212,170,.25);animation:p 1.8s ease-out infinite}
  .car .dot{position:relative;width:26px;height:26px;border-radius:50%;background:#00D4AA;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center}
  .car .dot svg{width:14px;height:14px;fill:#fff}
  @keyframes p{0%{transform:scale(.6);opacity:1}100%{transform:scale(1.6);opacity:0}}
  #recenter{position:absolute;right:10px;bottom:16px;z-index:1000;width:40px;height:40px;border-radius:20px;background:#fff;border:none;box-shadow:0 2px 8px rgba(0,0,0,.25);display:none;align-items:center;justify-content:center;cursor:pointer}
  #recenter svg{width:20px;height:20px;fill:#00A886}
  #offline{position:absolute;inset:0;display:none;align-items:center;justify-content:center;color:#64748b;font-size:13px;text-align:center;padding:20px}
</style>
</head><body>
<div id="map"></div>
<button id="recenter" aria-label="Recenter"><svg viewBox="0 0 24 24"><path d="M12 8a4 4 0 100 8 4 4 0 000-8zm8.94 3A9 9 0 0013 3.06V1h-2v2.06A9 9 0 003.06 11H1v2h2.06A9 9 0 0011 20.94V23h2v-2.06A9 9 0 0020.94 13H23v-2h-2.06zM12 19a7 7 0 110-14 7 7 0 010 14z"/></svg></button>
<div id="offline">Map unavailable — check your internet connection.</div>
<script>
(function(){
  if (typeof L === 'undefined') { document.getElementById('offline').style.display='flex'; return; }
  var map = L.map('map', { zoomControl: false, attributionControl: true }).setView([-6.7924, 39.2083], 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
  L.control.zoom({ position: 'topright' }).addTo(map);

  function pinIcon(cls, text){ return L.divIcon({ className:'', html:'<div class="pin '+cls+'"><span>'+text+'</span></div>', iconSize:[30,30], iconAnchor:[15,30], popupAnchor:[0,-28] }); }
  var carIcon = L.divIcon({ className:'', html:'<div class="car"><div class="pulse"></div><div class="dot"><svg viewBox="0 0 24 24"><path d="M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zM18 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg></div></div>', iconSize:[40,40], iconAnchor:[20,20] });

  var pickup=null, dest=null, car=null, tripLine=null, routeLine=null, pinLayer=L.layerGroup().addTo(map);
  var follow = true, lastRouteKey = '', state = {};
  var recenter = document.getElementById('recenter');
  var programmatic = false;
  function userMoved(){ if (programmatic) return; follow=false; recenter.style.display='flex'; }
  map.on('dragstart', userMoved);
  map.on('zoomstart', userMoved);
  recenter.onclick = function(){ follow=true; recenter.style.display='none'; fit(true); };

  function ll(p){ return [p.lat, p.lng]; }
  // Metres from p to the drawn road route (nav mode reroutes only when the driver leaves it).
  var routePts = null;
  function offRoute(p){
    if (!routePts || routePts.length < 2) return Infinity;
    var P = map.project([p.lat, p.lng], 18), best = Infinity;
    for (var i = 1; i < routePts.length; i++) {
      var A = map.project(routePts[i-1], 18), B = map.project(routePts[i], 18);
      var dx = B.x-A.x, dy = B.y-A.y, len = dx*dx+dy*dy, t = len ? ((P.x-A.x)*dx+(P.y-A.y)*dy)/len : 0;
      t = Math.max(0, Math.min(1, t));
      var cx = A.x+t*dx-P.x, cy = A.y+t*dy-P.y, d = Math.sqrt(cx*cx+cy*cy);
      if (d < best) best = d;
    }
    // pixels at zoom 18 → metres
    return best * 156543.03 * Math.cos(p.lat*Math.PI/180) / Math.pow(2, 18);
  }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }

  function setMarker(m, p, icon, label){
    if (!p) { if (m) map.removeLayer(m); return null; }
    if (!m) { m = L.marker(ll(p), { icon: icon }).addTo(map); }
    else m.setLatLng(ll(p));
    if (label) m.bindPopup(esc(label));
    return m;
  }

  // Smoothly glide the vehicle to its new position (Uber-style).
  var anim = null;
  function moveCar(p){
    if (!p) { if (car) { map.removeLayer(car); car=null; } return; }
    if (!car) { car = L.marker(ll(p), { icon: carIcon, zIndexOffset: 1000 }).addTo(map); return; }
    var from = car.getLatLng(), to = L.latLng(p.lat, p.lng), start = null, dur = 1500;
    if (anim) cancelAnimationFrame(anim);
    function step(ts){ if(!start) start=ts; var t=Math.min(1,(ts-start)/dur); var e=t<.5?2*t*t:-1+(4-2*t)*t;
      car.setLatLng([from.lat+(to.lat-from.lat)*e, from.lng+(to.lng-from.lng)*e]);
      if (t<1) anim=requestAnimationFrame(step); }
    anim = requestAnimationFrame(step);
  }

  function drawRoute(){
    var target = state.headingTo === 'pickup' ? state.pickup : state.destination;
    var a = state.vehicle || (state.headingTo ? null : state.pickup);
    var b = state.vehicle ? target : state.destination;
    if (tripLine) { map.removeLayer(tripLine); tripLine=null; }
    if (state.pickup && state.destination) {
      tripLine = L.polyline([ll(state.pickup), ll(state.destination)], { color:'#0B132B', weight:3, opacity:.35, dashArray:'6 8' }).addTo(map);
    }
    if (!a || !b) { if (routeLine) { map.removeLayer(routeLine); routeLine=null; } return; }
    var key = a.lat.toFixed(3)+','+a.lng.toFixed(3)+'>'+b.lat.toFixed(3)+','+b.lng.toFixed(3);
    if (state.nav && routePts && a === state.vehicle && offRoute(a) < 60 && lastRouteKey && lastRouteKey.split('>')[1] === key.split('>')[1]) return;
    if (key === lastRouteKey) return;
    lastRouteKey = key;
    var straight = [ll(a), ll(b)];
    if (routeLine) routeLine.setLatLngs(straight); else routeLine = L.polyline(straight, { color:'#00A886', weight:5, opacity:.85 }).addTo(map);
    fetch('https://router.project-osrm.org/route/v1/driving/'+a.lng+','+a.lat+';'+b.lng+','+b.lat+'?overview=full&geometries=geojson'+(state.nav?'&steps=true':''))
      .then(function(r){ return r.json(); })
      .then(function(j){
        if (key !== lastRouteKey || !j.routes || !j.routes[0]) return;
        var pts = j.routes[0].geometry.coordinates.map(function(c){ return [c[1], c[0]]; });
        routePts = pts;
        routeLine.setLatLngs(pts);
        var steps = [];
        if (state.nav && j.routes[0].legs && j.routes[0].legs[0]) {
          steps = j.routes[0].legs[0].steps.map(function(st){ var m = st.maneuver || {}; var loc = m.location || [0,0];
            return { type: m.type, modifier: m.modifier, exit: m.exit, name: st.name || st.ref || '', distance: st.distance, lat: loc[1], lng: loc[0] }; });
        }
        post({ type:'route', distance_km: Math.round(j.routes[0].distance/100)/10, duration_min: Math.max(1, Math.round(j.routes[0].duration/60)), steps: steps });
      }).catch(function(){});
  }

  function fit(force){
    if (!follow && !force) return;
    if (state.nav && state.vehicle) {
      programmatic = true;
      map.once('moveend', function(){ programmatic = false; });
      var z = map.getZoom(); map.setView(ll(state.vehicle), (z >= 15 && z <= 18) ? z : 17, { animate: true });
      setTimeout(function(){ programmatic = false; }, 800);
      return;
    }
    var pts = [];
    [state.pickup, state.destination, state.vehicle].forEach(function(p){ if (p) pts.push(ll(p)); });
    (state.pins||[]).forEach(function(p){ pts.push(ll(p)); });
    if (!pts.length) return;
    programmatic = true;
    map.once('moveend', function(){ programmatic = false; });
    if (pts.length === 1) map.setView(pts[0], 15, { animate: true });
    else { var fp = state.fitPadding || {}; map.fitBounds(L.latLngBounds(pts), { paddingTopLeft:[40, fp.top || 40], paddingBottomRight:[40, fp.bottom || 40], maxZoom: 16, animate: true }); }
    setTimeout(function(){ programmatic = false; }, 800);
  }

  function post(msg){
    var s = JSON.stringify(msg);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent && window.parent !== window) window.parent.postMessage({ __liveMap: true, data: msg }, '*');
  }

  function apply(next){
    var first = !state.__seen;
    state = next || {}; state.__seen = true;
    pickup = setMarker(pickup, state.pickup, pinIcon('a','A'), state.pickup && ('Pickup: '+(state.pickup.label||'')));
    dest = setMarker(dest, state.destination, pinIcon('b','B'), state.destination && ('Drop-off: '+(state.destination.label||'')));
    moveCar(state.vehicle);
    pinLayer.clearLayers();
    (state.pins||[]).forEach(function(p){
      var m = L.marker(ll(p), { icon: pinIcon('j','•') }).addTo(pinLayer);
      m.bindPopup('<b>'+esc(p.label||'Job')+'</b>'+(p.sub?'<br/>'+esc(p.sub):''));
      m.on('click', function(){ post({ type:'pin', id: p.id }); });
    });
    drawRoute();
    fit(first || follow);
  }

  function onMsg(raw){
    try { var m = typeof raw === 'string' ? JSON.parse(raw) : raw; if (m && m.type === 'state') apply(m.state); } catch(e){}
  }
  window.addEventListener('message', function(e){ onMsg(e.data); });
  document.addEventListener('message', function(e){ onMsg(e.data); });
  window.__applyLiveMap = apply;
  post({ type:'ready' });
})();
</script>
</body></html>`;
