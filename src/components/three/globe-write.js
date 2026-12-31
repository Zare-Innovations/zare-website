/* Zare Innovations — particle assembly of the globe, WRITTEN.
   <zare-globe-write> is the third mix in the family that produced
   <zare-mobius-write>:

   - From <zare-mark> (mark.js): the whole particle system. The rest field —
     dust and braids with path-space fBm, quantised depth bands, the slow
     rightward conveyor, per-particle wander — the sizes, and the scroll
     movement: each particle owns a scalar u along a pre-baked path and
     scroll COMPRESSES THE PARAMETER WINDOW, so the stream sweeps the frame
     rightward, arcs over the top and pours down to WRITE the shape.
   - From the zare-website-v3 globe (zare-body.html): the target and its
     life. The shape being written is a PLAIN particle sphere — points
     uniform over the whole surface; geography belongs to the revealed
     globe underneath, never to the field. As the write completes, the
     globe's other layers arrive with it: the opaque navy core, the
     atmospheric rim, illuminated coastlines, faint borders, the bright
     Ethiopia outline, pulsing served-country markers, and delivery arcs
     out of Addis Ababa with moving flight lights. Formed, the globe is
     INTERACTIVE: it spins slowly, fine pointers can drag it, and hovering
     Addis Ababa raises its label.

   HOW THE WRITE MAPS TO A SPHERE. The centreline is the equator,
   parameterised once around from the point diametrically opposite Addis
   Ababa — the write starts on the sphere's far top edge, sweeps the
   meridians around like a scanner, and Ethiopia lands facing the camera as
   the loop closes. Each particle's lateral offset is the 3D vector from
   its equatorial arrival point to its own land dot, eased in as tsp²: at
   arrival pathPoint + lateral reproduces the dot exactly — a sphere of
   the field's own particles.

   THE REVEAL. The particle sphere is not the final globe — it is its
   chrysalis. A second scroll window (setReveal) fades the REAL v3 globe
   in — fine land dots, core, coastlines, borders, Ethiopia, markers,
   arcs, flights — while the field particles LIFT OFF the surface into an
   orbiting shell around it: the atmosphere glow is made of particles,
   not a gradient sprite, and the globe underneath stays clean. Particles
   crossing in front of the disc are veiled out so the geography reads
   unobstructed; the shell shows around the limb, where an atmosphere
   belongs. Fully reversible: scrolling back re-condenses the halo onto
   the sphere and hands it back to the write.

   ONE FRAME, TWO SPACES — same trick as the Möbius: the group holds its
   base pose (tilt 0.38, Ethiopia-forward yaw) from the first frame, and
   the bake carries every view-authored control point into that local frame
   through the inverse pose matrix. Depth banding subtracts the view plane
   (uPlane) so the bands key on the braid wave, not on screen height. The
   idle spin and any drag are applied THROUGH the formation gate, so they
   ease out on reverse scroll and the rest field is never rendered through
   a leftover rotation.

   Geometry data loads at boot: /hero/earth-water.png (land mask) and
   /hero/countries-110m.json (TopoJSON), decoded in JS exactly as the v3
   build script did in Python. A failed load takes the WebGL-failure path.

   Unchanged scaffolding: one draw call for the particles, motion on the
   GPU from a handful of uniforms, IntersectionObserver lazy init,
   tab-visibility pause, reduced-motion static render, WebGL fallback. */
import { createNewYearGlobe, createYearPlay, GLSL_SEAT, yearAt, yearPoints } from './new-year-globe';
import { createIceMaterial, createWinterGlobe } from './winter-globe';

(function () {
  if (customElements.get('zare-globe-write')) return;

  var FALLBACK_BG =
    'radial-gradient(80% 110% at 50% 45%, rgba(64,193,199,.16), rgba(0,0,0,0) 60%)';

  var MASK_SRC = '/hero/earth-water.png';
  var GEO_SRC = '/hero/countries-110m.json';

  /* Globe radius in group-local units, before the host `scale` attribute. */
  var GR = 1.0;
  /* The v3 globe pose: forward tilt, Ethiopia facing the camera. The bake
     depends on both (see header), so they are constants. */
  var TILT_X = 0.38;
  /* served markers — mirrors the marker set on zareinnovations.com's globe */
  var MARKERS = [
    { id: 'ETH', ll: [9.02, 38.75], home: true },
    { id: 'USA', ll: [37.0902, -95.7129] },
    { id: 'CAN', ll: [55.1304, -106.3468] },
    { id: 'SEN', ll: [14.4974, -14.4524] },
    { id: 'ZAF', ll: [-30.5595, 22.9375] },
    { id: 'CYP', ll: [35.1264, 33.4299] },
    { id: 'GBR', ll: [52.5862, -2.1265] }
  ];
  var HOME_ROT = -MARKERS[0].ll[1] * Math.PI / 180; /* Ethiopia faces camera */
  /* Write start: the equator point opposite Addis — the sphere's far edge.
     The sweep runs once around and the loop closes where it began. */
  var LON0 = MARKERS[0].ll[1] + 180;

  /* Globe centre at this fraction of the view half-width. Off-centre
     left — the reveal brings a descriptive block in on the right — but
     well short of the edge. Clamped on narrow viewports. */
  var ANCHOR = -0.28;

  /* How far round the sphere the New Year's digits reach, in radians. */
  var YEAR_ARC = 2.1;

  var SAMPLES = 257;
  var RING_PTS = 240;
  var FLOW_SPEED = -0.006;
  var FORM_T = 7;
  var DEPTH_BANDS = 24;

  function ll2v(lat, lon, r) {
    var la = lat * Math.PI / 180, lo = lon * Math.PI / 180;
    return {
      x: r * Math.cos(la) * Math.sin(lo),
      y: r * Math.sin(la),
      z: r * Math.cos(la) * Math.cos(lo)
    };
  }

  /* Soft dot for the v3 land-mass layers — ported verbatim. The rim glow
     that used to be a gradient sprite is now the particle halo itself. */
  function dotTexture(THREE) {
    var c = document.createElement('canvas');
    c.width = c.height = 32;
    var x = c.getContext('2d');
    var g = x.createRadialGradient(16, 16, 1, 16, 16, 15);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  }

  /* ---- Christmas season (data-festive="true" on the element) ----
     The rest field becomes powder falling onto a snowbank; scroll lifts it
     and packs it into a snowball, which opens into a frosted globe: a gold
     star on Addis Ababa, gold lights that warm each destination as they
     land, and strings of bulbs on the arcs. The ice, the pines and cabins,
     and the skaters live in winter-globe.ts. */
  var GOLD = 0xf2c46d; /* --color-candle */
  var TRAIL = 14;      /* sprites per festive flight: the light and its tail */

  /* Four long rays, four short, over a soft bloom. White; tinted on use. */
  function starTexture(THREE) {
    var S = 256, C = S / 2;
    var c = document.createElement('canvas');
    c.width = c.height = S;
    var x = c.getContext('2d');
    var bloom = x.createRadialGradient(C, C, 0, C, C, C * 0.62);
    bloom.addColorStop(0, 'rgba(255,255,255,.85)');
    bloom.addColorStop(0.16, 'rgba(255,255,255,.34)');
    bloom.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = bloom;
    x.fillRect(0, 0, S, S);
    for (var i = 0; i < 8; i++) {
      var len = i % 2 ? C * 0.4 : C * 0.96, half = i % 2 ? 4 : 6;
      x.save();
      x.translate(C, C);
      x.rotate(i * Math.PI / 4);
      var ray = x.createLinearGradient(0, 0, 0, -len);
      ray.addColorStop(0, 'rgba(255,255,255,1)');
      ray.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = ray;
      x.beginPath();
      x.moveTo(-half, 0);
      x.quadraticCurveTo(-1, -len * 0.25, 0, -len);
      x.quadraticCurveTo(1, -len * 0.25, half, 0);
      x.fill();
      x.restore();
    }
    return new THREE.CanvasTexture(c);
  }

  /* Snow in view space: position holds (ndc x, ndc y, distance), so the
     field fills the frame at any aspect and the globe's core hides the
     flakes that fall behind it. Nearer flakes are larger, softer, faster. */
  function snowPoints(THREE, count, pr) {
    var rand = rng(2512), pos = [], seed = [];
    for (var i = 0; i < count; i++) {
      pos.push(rand() * 2 - 1, rand() * 2 - 1, 4 + 5.5 * Math.sqrt(rand()));
      seed.push(rand());
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    var m = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uOpacity: { value: 0 }, uPR: { value: pr }
      },
      transparent: true, depthWrite: false,
      vertexShader: [
        'attribute float aSeed; uniform float uTime; uniform float uPR;',
        'varying float vA; varying float vSoft; varying float vCrystal; varying float vSpin;',
        'void main(){',
        '  float d = position.z;',
        '  float fall = uTime * (0.2 + 0.12 * aSeed) / d;',
        '  float sway = sin(uTime * (0.25 + 0.3 * aSeed) + aSeed * 40.0) * 0.16 / d;',
        '  float nx = mod(position.x + sway + uTime * 0.035 / d + 1.0, 2.0) - 1.0;',
        '  float ny = mod(position.y - fall + 1.0, 2.0) - 1.0;',
        '  float near = clamp((9.5 - d) / 5.5, 0.0, 1.0);',
        '  vec4 v = vec4(nx * 1.06 * d / projectionMatrix[0][0],',
        '                ny * 1.06 * d / projectionMatrix[1][1], -d, 1.0);',
        '  gl_Position = projectionMatrix * v;',
        '  vCrystal = step(0.8, fract(aSeed * 57.3));',
        '  vSpin = uTime * (aSeed - 0.5) * 0.9 + aSeed * 6.0;',
        '  gl_PointSize = mix(2.2 + 1.6 * aSeed + 5.0 * near * near, 10.0 + 9.0 * near, vCrystal) * uPR;',
        '  vSoft = near;',
        '  vA = mix(0.75, 0.32, near) * (0.6 + 0.4 * aSeed);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uOpacity; varying float vA; varying float vSoft; varying float vCrystal; varying float vSpin;',
        'void main(){',
        '  float r = length(gl_PointCoord - 0.5) * 2.0;',
        '  float a = 1.0 - smoothstep(mix(0.35, 0.05, vSoft), 1.0, r);',
        /* Six arms, each with one pair of barbs, folded into one sector. */
        '  if (vCrystal > 0.5) {',
        '    vec2 q = (gl_PointCoord - 0.5) * 2.0;',
        '    float an = mod(atan(q.y, q.x) + vSpin, 1.0471976) - 0.5235988;',
        '    vec2 s = r * vec2(cos(an), abs(sin(an)));',
        '    float arm = 1.0 - smoothstep(0.03, 0.13, s.y);',
        '    float barb = 1.0 - smoothstep(0.03, 0.12, abs(s.y - (s.x - 0.42) * 0.9));',
        '    barb *= step(0.42, s.x) * step(s.x, 0.74);',
        '    a = max(arm, barb) * (1.0 - smoothstep(0.86, 0.98, r));',
        '  }',
        '  gl_FragColor = vec4(0.9, 0.96, 0.98, a * vA * uOpacity);',
        '}'
      ].join('\n')
    });
    var p = new THREE.Points(g, m);
    p.frustumCulled = false; /* its positions are not world coordinates */
    return p;
  }

  /* Deterministic PRNG (mulberry32) — identical field across reloads. */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Value-noise fBm, bake-time only; sampled in path space (see mark.js). */
  function h2(x, y) {
    var s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }
  function vnoise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
    return ((a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2) - 1;
  }
  function fbm(x, y) {
    var sum = 0, amp = 1, frq = 1, norm = 0;
    for (var i = 0; i < 4; i++) {
      sum += vnoise(x * frq, y * frq) * amp;
      norm += amp;
      amp *= 0.5;
      frq *= 2;
    }
    return sum / norm;
  }

  /* Catmull-Rom through 3D control points. */
  function spline(pts, samples) {
    var P = [pts[0]].concat(pts, [pts[pts.length - 1]]);
    var segs = P.length - 3, out = [];
    for (var i = 0; i <= samples; i++) {
      var t = (i / samples) * segs;
      var s = Math.min(segs - 1, Math.floor(t)), lt = t - s;
      var p0 = P[s], p1 = P[s + 1], p2 = P[s + 2], p3 = P[s + 3];
      var t2 = lt * lt, t3 = t2 * lt;
      var f = function (a, bb, c, d) {
        return 0.5 * (2 * bb + (-a + c) * lt +
          (2 * a - 5 * bb + 4 * c - d) * t2 + (-a + 3 * bb - 3 * c + d) * t3);
      };
      out.push({
        x: f(p0.x, p1.x, p2.x, p3.x),
        y: f(p0.y, p1.y, p2.y, p3.y),
        z: f(p0.z, p1.z, p2.z, p3.z)
      });
    }
    return out;
  }

  /* Inflow + equator, resampled to SAMPLES equal arc-length steps. Texel:
     x, y, strokeU, z — z is the path's REAL local depth (the equator is a
     full 3D circle in the posed frame), plus the braid wave on the inflow. */
  function bakeRow(inflowPts, strokePts, out, rowOffset) {
    var pts = inflowPts.concat(strokePts);
    var arc = [0];
    for (var i = 1; i < pts.length; i++) {
      var dx = pts[i].x - pts[i - 1].x, dy = pts[i].y - pts[i - 1].y,
          dz = pts[i].z - pts[i - 1].z;
      arc.push(arc[i - 1] + Math.sqrt(dx * dx + dy * dy + dz * dz));
    }
    var total = arc[arc.length - 1];
    /* Index inflowPts.length — the FIRST stroke point (see mark.js). */
    var strokeU = 1 - arc[inflowPts.length] / total;

    for (var k = 0; k < SAMPLES; k++) {
      var target = (k / (SAMPLES - 1)) * total;
      var lo = 0, hi = arc.length - 1;
      while (hi - lo > 1) {
        var mid = (lo + hi) >> 1;
        if (arc[mid] <= target) lo = mid; else hi = mid;
      }
      var span = arc[hi] - arc[lo];
      var f = span > 0 ? (target - arc[lo]) / span : 0;
      var o = (rowOffset + k) * 4;
      out[o] = pts[lo].x + (pts[hi].x - pts[lo].x) * f;
      out[o + 1] = pts[lo].y + (pts[hi].y - pts[lo].y) * f;
      out[o + 2] = strokeU;
      var taper = Math.min(1, Math.max(0, 1 - k / (SAMPLES - 1)) / 0.3);
      var wave = Math.sin((k / SAMPLES) * Math.PI * 2 + rowOffset) * 0.35;
      out[o + 3] = pts[lo].z + (pts[hi].z - pts[lo].z) * f + wave * taper;
    }
    return strokeU;
  }

  /* ---- TopoJSON decode, ported from the v3 build script ------------- */
  function decodeGeo(topo) {
    var sx = topo.transform.scale[0], sy = topo.transform.scale[1];
    var tx = topo.transform.translate[0], ty = topo.transform.translate[1];
    var arcs = topo.arcs.map(function (arc) {
      var x = 0, y = 0;
      return arc.map(function (d) {
        x += d[0]; y += d[1];
        return [x * sx + tx, y * sy + ty]; /* [lon, lat] */
      });
    });
    var geoms = topo.objects.countries.geometries;
    var ringsOf = function (g) {
      if (g.type === 'Polygon') return g.arcs;
      if (g.type === 'MultiPolygon') {
        var out = [];
        g.arcs.forEach(function (poly) { poly.forEach(function (r) { out.push(r); }); });
        return out;
      }
      return [];
    };
    var use = {}, ethIdx = {};
    geoms.forEach(function (g) {
      var isEth = g.properties && g.properties.name === 'Ethiopia';
      ringsOf(g).forEach(function (ring) {
        ring.forEach(function (a) {
          var idx = a >= 0 ? a : ~a;
          use[idx] = (use[idx] || 0) + 1;
          if (isEth) ethIdx[idx] = 1;
        });
      });
    });
    var coast = [], border = [], eth = [];
    Object.keys(use).forEach(function (k) {
      var i = +k;
      if (ethIdx[i]) eth.push(arcs[i]);
      else if (use[k] === 1) coast.push(arcs[i]);
      else border.push(arcs[i]);
    });
    /* Ethiopia rings (closed), for the interior dot fill. */
    var ethRings = [];
    geoms.forEach(function (g) {
      if (!(g.properties && g.properties.name === 'Ethiopia')) return;
      ringsOf(g).forEach(function (ring) {
        var pts = [];
        ring.forEach(function (a) {
          var arc = a >= 0 ? arcs[a] : arcs[~a].slice().reverse();
          var from = pts.length ? 1 : 0;
          for (var i = from; i < arc.length; i++) pts.push(arc[i]);
        });
        ethRings.push(pts);
      });
    });
    return { coast: coast, border: border, eth: eth, ethRings: ethRings };
  }

  function inRings(rings, lon, lat) {
    var inside = false;
    for (var r = 0; r < rings.length; r++) {
      var ring = rings[r], j = ring.length - 1;
      for (var i = 0; i < ring.length; i++) {
        var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
        if ((yi > lat) !== (yj > lat) &&
            lon < (xj - xi) * (lat - yi) / (yj - yi + 1e-12) + xi) {
          inside = !inside;
        }
        j = i;
      }
    }
    return inside;
  }

  /* Line material with horizon fade — verbatim from the v3 globe, plus a
     uGate uniform so the geography arrives with the write. */
  function lineMat(THREE, hex, opacity) {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {
        uColor: { value: new THREE.Color(hex) },
        uOpacity: { value: opacity },
        uGate: { value: 0 }
      },
      vertexShader: [
        'varying float vFade;',
        'void main(){',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vec3 n = normalize(wp.xyz);',
        '  vec3 v = normalize(cameraPosition - wp.xyz);',
        '  vFade = smoothstep(-0.08, 0.35, dot(n, v));',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColor; uniform float uOpacity; uniform float uGate; varying float vFade;',
        'void main(){ gl_FragColor = vec4(uColor, uOpacity * uGate * vFade); }'
      ].join('\n')
    });
  }
  function segmentsGeometry(THREE, polylines, r) {
    var pos = [];
    polylines.forEach(function (pts) {
      for (var i = 1; i < pts.length; i++) {
        var a = ll2v(pts[i - 1][1], pts[i - 1][0], r);
        var b = ll2v(pts[i][1], pts[i][0], r);
        pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }

  class ZareGlobeWrite extends HTMLElement {
    static get observedAttributes() { return ['speed']; }

    constructor() {
      super();
      this._speed = 1;
      this._last = 0;
      this._raf = 0;
      this._inView = false;
      this._booted = false;
      this._elapsed = 0;
      this._drift = 0;
      this._rot = 0;           /* extra yaw on top of HOME_ROT: spin + drag */
      this._gate = 0;
      this._dragging = false;
      this._resumeAt = 0;
      this._scrollDriven = false;
      this._formP = 0;
      this._revP = 0;
      this._hoP = 0;
    }

    /** Public. p is 0..1 across the hero's formation range. */
    setFormProgress(p) {
      this._formP = p < 0 ? 0 : p > 1 ? 1 : p;
    }

    /** Public. r is 0..1 across the reveal window: the real globe fades in
     *  while the particle sphere lifts off into the orbiting halo. */
    setReveal(r) {
      this._revP = r < 0 ? 0 : r > 1 ? 1 : r;
    }

    /** Public. h is 0..1 across the hand-off window at the hero's end:
     *  the halo field streams DOWN out of the frame toward the section
     *  below, leaving the clean Earth. Reversible. */
    setHandoff(h) {
      this._hoP = h < 0 ? 0 : h > 1 ? 1 : h;
    }

    /** Public. Hands the formation clock over to the scrollbar. */
    setScrollDriven(on) {
      this._scrollDriven = !!on;
    }

    attributeChangedCallback(n, _o, v) {
      if (n === 'speed') {
        var f = parseFloat(v);
        this._speed = isFinite(f) ? f : 1;
      }
    }

    connectedCallback() {
      var st = this.style;
      st.display = 'block';
      if (getComputedStyle(this).position === 'static') st.position = 'absolute';
      st.inset = '0';
      st.width = '100%';
      st.height = '100%';
      st.pointerEvents = 'none';
      st.overflow = 'hidden';

      var self = this;
      this._io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          self._inView = e.isIntersecting;
          if (e.isIntersecting && !self._booted) self._boot();
          self._syncRunning();
        });
      }, { rootMargin: '120px' });
      this._io.observe(this);

      this._onVis = function () { self._syncRunning(); };
      document.addEventListener('visibilitychange', this._onVis);
    }

    disconnectedCallback() {
      if (this._io) this._io.disconnect();
      document.removeEventListener('visibilitychange', this._onVis);
      if (this._raf) cancelAnimationFrame(this._raf);
      if (this._ro) this._ro.disconnect();
      if (this._onParty) window.removeEventListener('zare:celebrate', this._onParty);
      if (this._pad) this._pad.removeEventListener('pointerenter', this._onPad);
      if (this._renderer) this._renderer.dispose();
    }

    /* Mask AND geography have to arrive before any geometry exists. Either
       failing takes the WebGL-failure path; the copy carries the story. */
    _boot() {
      if (this._booted) return;
      var self = this;
      if (!window.THREE) { setTimeout(function () { self._boot(); }, 80); return; }
      this._booted = true;

      var img = new Image();
      img.decoding = 'async';
      var geo = null, mask = null, done = false;
      var maybe = function () {
        if (done || !geo || !mask) return;
        done = true;
        try { self._setup(mask, geo); } catch (e) { self._fallback(); }
      };
      img.onload = function () { mask = img; maybe(); };
      img.onerror = function () { if (!done) { done = true; self._fallback(); } };
      img.src = MASK_SRC;
      fetch(GEO_SRC).then(function (r) {
        if (!r.ok) throw new Error('geo');
        return r.json();
      }).then(function (j) {
        geo = decodeGeo(j);
        maybe();
      }).catch(function () {
        if (!done) { done = true; self._fallback(); }
      });
    }

    _fallback() {
      // Published so the scroll driver can refuse (or revoke) the pinned
      // choreography when no renderer exists — a flat gradient must never
      // earn 280svh of scrubbing.
      this.dataset.fallback = 'true';
      var d = document.createElement('div');
      d.style.cssText = 'position:absolute;inset:0;background:' + FALLBACK_BG;
      this.appendChild(d);
    }

    _setup(maskImg, geo) {
      var THREE = window.THREE, self = this;
      var coarse = matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
      var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this._static = reduced;
      var festive = this.dataset.festive === 'true';
      /* New Year: the year to write, e.g. "2027". See new-year-globe.ts. */
      var year = this.dataset.year || '';
      this._coarse = coarse;

      var renderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !coarse || this.dataset.festive === 'true', alpha: true,
          powerPreference: 'low-power', preserveDrawingBuffer: true
        });
      } catch (e) { this._fallback(); return; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.75));
      renderer.domElement.style.cssText =
        'position:absolute;inset:0;width:100%;height:100%;display:block;';
      this.appendChild(renderer.domElement);
      this._renderer = renderer;

      var scene = new THREE.Scene();
      var camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
      camera.position.set(0, 0, 6.4);
      this._scene = scene;
      this._camera = camera;

      var group = new THREE.Group();
      var vw = this.clientWidth || 1600, vh = this.clientHeight || 900;
      /* Boot-time fit, like the anchor (the bake depends on the world
         scale): the sphere must fit the view's NARROWER axis with
         breathing room, or a portrait phone crops half the Earth. The
         `scale` attribute is the ceiling, never exceeded. */
      var hvH0 = Math.tan(camera.fov * Math.PI / 360) * camera.position.z;
      group.scale.setScalar(this._fitScale(vw, vh, hvH0));
      scene.add(group);
      this._group = group;
      this._worldR = GR * group.scale.x;

      /* Anchor before the bake: inflow control points live in group-local
         coordinates, which depend on where the group sits. */
      this._applyAnchor(vw, vh);
      var sc = group.scale.x, gx = group.position.x, gy = group.position.y;
      var halfViewH = Math.tan(camera.fov * Math.PI / 360) * camera.position.z;
      var halfView = halfViewH * (vw / vh);
      var lxMin = -halfView - 0.3, lxMax = halfView + 0.3, lyMax = halfViewH + 0.2;

      /* Base pose matrix — built from the SAME Euler the pose applies, so
         bake and render agree exactly. */
      var base = new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(TILT_X, HOME_ROT, 0, 'XYZ'));
      var baseInv = base.clone().invert();
      var toLocal = function (p) {
        return new THREE.Vector3((p.x - gx) / sc, (p.y - gy) / sc, 0)
          .applyMatrix4(baseInv);
      };
      var toView = function (v) {
        var w = new THREE.Vector3(v.x, v.y, v.z).applyMatrix4(base);
        return { x: w.x * sc + gx, y: w.y * sc + gy };
      };

      /* View-plane depth in local coordinates, for the shader's banding:
         the plane maps to z = a·x + b·y + c in the posed frame. */
      var p00 = toLocal({ x: 0, y: 0 }), p10 = toLocal({ x: 1, y: 0 }),
          p01 = toLocal({ x: 0, y: 1 });
      var d1 = { x: p10.x - p00.x, y: p10.y - p00.y, z: p10.z - p00.z };
      var d2 = { x: p01.x - p00.x, y: p01.y - p00.y, z: p01.z - p00.z };
      var det = d1.x * d2.y - d1.y * d2.x || 1;
      var plA = (d1.z * d2.y - d2.z * d1.y) / det;
      var plB = (d2.z * d1.x - d1.z * d2.x) / det;
      var plC = p00.z - plA * p00.x - plB * p00.y;

      /* The centreline: the equator, once around from LON0 (opposite
         Addis). Closed loop — the write meets its own tail. */
      var eqAt = function (t) { return ll2v(0, LON0 + t * 360, GR); };
      var strokeLocal = [];
      for (var rp = 0; rp <= RING_PTS; rp++) strokeLocal.push(eqAt(rp / RING_PTS));
      var s0 = strokeLocal[0];
      var s0v = toView(s0);

      /* ---- Bake the trajectory texture -------------------------------- */
      var ROWS = coarse ? 4 : 7;
      var traj = new Float32Array(SAMPLES * ROWS * 4);
      var maxStrokeU = 0;
      var seed = rng(1337);
      for (var r = 0; r < ROWS; r++) {
        var lane = ROWS > 1 ? (r / (ROWS - 1) - 0.5) * 1.5 : 0;
        var j1 = (seed() - 0.5), j2 = (seed() - 0.5), j3 = (seed() - 0.5);
        var inflow = spline([
          { x: lxMin - 0.6, y: (lane * 0.9 + j1 * 0.3) * lyMax },
          { x: (lxMin + lxMax) / 2 + j2 * 1.2, y: (lane + j1 * 0.25) * lyMax },
          { x: lxMax * 0.82 + j3 * 0.5, y: (lane * 0.55 + 0.25 + j2 * 0.3) * lyMax },
          { x: lxMax * 0.98, y: (0.98 + j3 * 0.2) * lyMax },
          { x: s0v.x + 1.3 + j2 * 0.6, y: lyMax * 1.12 },
          { x: s0v.x + 0.28, y: s0v.y + 0.85 }
        ].map(toLocal), 200);
        var su = bakeRow(inflow, strokeLocal, traj, r * SAMPLES);
        if (su > maxStrokeU) maxStrokeU = su;
      }
      var trajTex = new THREE.DataTexture(
        traj, SAMPLES, ROWS, THREE.RGBAFormat, THREE.FloatType);
      trajTex.magFilter = trajTex.minFilter = THREE.NearestFilter;
      trajTex.needsUpdate = true;

      var flowStart = Math.max(0.3, maxStrokeU + 0.03);
      var flowRange = 1 - flowStart;
      this._flowRange = flowRange;

      var pathAt = function (row, u) {
        var k = Math.round((1 - u) * (SAMPLES - 1));
        var o = (row * SAMPLES + Math.max(0, Math.min(SAMPLES - 1, k))) * 4;
        return { x: traj[o], y: traj[o + 1] };
      };

      /* Where the shader's path stands at arrival, k of the way back along the
         stroke: its own texture walk, in JS. */
      var landingAt = function (row, k) {
        var sp = (1 - k * traj[row * SAMPLES * 4 + 2]) * (SAMPLES - 1);
        var lo = Math.floor(sp), f = sp - lo;
        var a = (row * SAMPLES + lo) * 4;
        var b = (row * SAMPLES + Math.min(lo + 1, SAMPLES - 1)) * 4;
        return {
          x: traj[a] + (traj[b] - traj[a]) * f,
          y: traj[a + 1] + (traj[b + 1] - traj[a + 1]) * f,
          z: traj[a + 3] + (traj[b + 3] - traj[a + 3]) * f
        };
      };

      /* ---- Land dots, from the mask (the v3 build script, in JS) ------ */
      var mc = document.createElement('canvas');
      mc.width = maskImg.naturalWidth;
      mc.height = maskImg.naturalHeight;
      var mx = mc.getContext('2d', { willReadFrequently: true });
      mx.drawImage(maskImg, 0, 0);
      var mdat = mx.getImageData(0, 0, mc.width, mc.height).data;
      var MW = mc.width, MH = mc.height;
      var isLand = function (lat, lon) {
        var x = (((lon + 180) % 360) / 360 * (MW - 1)) | 0;
        var y = ((90 - lat) / 180 * (MH - 1)) | 0;
        return mdat[(y * MW + x) * 4] < 128;
      };
      var N = coarse ? 12000 : 46000;
      var FIB = coarse ? 45000 : 165000; /* ~29% land → about N land dots */
      var ga = Math.PI * (3 - Math.sqrt(5));
      var land = [];
      for (var fi = 0; fi < FIB; fi++) {
        var yy = 1 - (fi / (FIB - 1)) * 2;
        var lat = Math.asin(yy) * 180 / Math.PI;
        var lon = ((ga * fi) % (Math.PI * 2)) * 180 / Math.PI;
        if (lon > 180) lon -= 360;
        if (isLand(lat, lon)) land.push([lat, lon]);
      }
      /* Ethiopia interior fill — denser, brighter (seeded like the build). */
      var erng = rng(42);
      var ethDots = [], tries = 0;
      while (ethDots.length < 220 && tries < 80000) {
        tries++;
        var elon = 32.9 + erng() * (48.2 - 32.9);
        var elat = 3.3 + erng() * (15.0 - 3.3);
        if (inRings(geo.ethRings, elon, elat)) ethDots.push([elat, elon]);
      }

      /* New Year: part of the field takes its seats in the year's digits,
         wrapped on the side of the sphere that faces the camera, so the
         same stream that writes the sphere writes them. */
      var digits = null, onFace, offFace, wrap, inkN = 0;
      if (year) {
        inkN = Math.round(N * (coarse ? 0.46 : 0.42));
        digits = yearPoints(year, inkN);
        wrap = YEAR_ARC / digits.aspect; /* radians to one digit height */
        onFace = baseInv.clone().multiply(new THREE.Matrix4().makeRotationY(
          Math.atan2(-gx, camera.position.z)));
        offFace = onFace.clone().invert();
        this._play = createYearPlay(THREE, year.length);
        this._columns = digits.columns.map(function (c) { return c * wrap; });
        this._yearDrop = wrap / 2;
      }
      var clearOfYear = function (lat, lon) {
        var p = ll2v(lat, lon, 1);
        var q = new THREE.Vector3(p.x, p.y, p.z).applyMatrix4(offFace);
        return q.z < 0 || !digits.near(
          Math.atan2(q.x, q.z) / wrap, Math.asin(Math.max(-1, Math.min(1, q.y))) / wrap);
      };

      /* ---- Particles (the mark's field, targeting the sphere) --------- */
      var DUST_SHARE = 0.42;
      var aLat = new Float32Array(N * 3), aNorm = new Float32Array(N * 3),
          aNoise = new Float32Array(N * 3), aU = new Float32Array(N),
          aRow = new Float32Array(N), aSize = new Float32Array(N),
          aBig = new Float32Array(N), aShade = new Float32Array(N),
          aDetach = new Float32Array(N), aPhase = new Float32Array(N),
          aEth = new Float32Array(N), aYear = new Float32Array(N * 3),
          aFrom = new Float32Array(N * 4);
      /* A seat in the digits, as a point of the sphere's own space. */
      var yearSeat = function (from, i) {
        var ya = from[i * 3] * wrap, yb = from[i * 3 + 1] * wrap;
        return new THREE.Vector3(
          Math.cos(yb) * Math.sin(ya), Math.sin(yb), Math.cos(yb) * Math.cos(ya)
        ).applyMatrix4(onFace).multiplyScalar(GR * (1.05 - 0.05 * from[i * 3 + 2]));
      };

      for (var i = 0; i < N; i++) {
        /* Uniform point on the sphere — the chrysalis is a PLAIN particle
           sphere, no continents. The map arrives only with the revealed
           globe's own land-dot layers underneath. */
        var d = [
          Math.asin(Math.random() * 2 - 1) * 180 / Math.PI,
          Math.random() * 360 - 180
        ];
        /* Grains of the year sit in it; the rest keep out of it. */
        var ink = i < inkN;
        while (digits && !ink && !clearOfYear(d[0], d[1])) {
          d[0] = Math.asin(Math.random() * 2 - 1) * 180 / Math.PI;
          d[1] = Math.random() * 360 - 180;
        }
        aEth[i] = 0;

        /* Sub-dot jitter, then back onto the sphere — several particles can
           share a dot without landing on the same pixel. */
        var v = ll2v(d[0], d[1], GR);
        var jx = v.x + (Math.random() - 0.5) * 0.012;
        var jy = v.y + (Math.random() - 0.5) * 0.012;
        var jz = v.z + (Math.random() - 0.5) * 0.012;
        var jl = Math.sqrt(jx * jx + jy * jy + jz * jz) || 1;
        jx = jx / jl * GR; jy = jy / jl * GR; jz = jz / jl * GR;

        /* Radial normal — breathing and detach push outward. */
        aNorm[i * 3] = jx / GR; aNorm[i * 3 + 1] = jy / GR; aNorm[i * 3 + 2] = jz / GR;

        /* A grain of the year keeps that random normal as the way it leaves
           for the halo; its seat is on the digits, which stand proud of the
           sphere. */
        if (ink) {
          var ys = yearSeat(digits.points, i), yo = yearSeat(digits.before, i);
          d[0] = Math.asin(ys.y / ys.length()) * 180 / Math.PI;
          d[1] = Math.atan2(ys.x, ys.z) * 180 / Math.PI;
          jx = ys.x; jy = ys.y; jz = ys.z;
          aYear[i * 3] = digits.points[i * 3];
          aYear[i * 3 + 1] = digits.points[i * 3 + 1];
          aYear[i * 3 + 2] = 1;
          /* The way back to its seat in the old year, and which digit. */
          aFrom[i * 4] = yo.x - ys.x;
          aFrom[i * 4 + 1] = yo.y - ys.y;
          aFrom[i * 4 + 2] = yo.z - ys.z;
          aFrom[i * 4 + 3] = digits.digit[i];
        }

        /* Write order: the fraction of the sweep between LON0 and this
           dot's longitude — the scanner writes meridian by meridian. */
        var t = (((d[1] - LON0) / 360) % 1 + 1) % 1;
        var tJit = Math.max(0.002, Math.min(1, t + (Math.random() - 0.5) * 0.05));
        var u = flowStart + flowRange * (1 - tJit);
        aU[i] = u;
        var row = (Math.random() * ROWS) | 0;
        aRow[i] = row;

        /* Lateral offset: from the equatorial point this particle's u maps
           the shader to, out to its own land dot — measured against the
           exact point the shader samples, so pathPoint + lateral is the
           dot, exactly, at arrival. */
        /* Lettering has to land true to the pixel, so at New Year this allows
           for the braid wave bakeRow leaves in the path's depth. */
        var lineP = year ? landingAt(row, 1 - tJit) : eqAt(tJit);
        aLat[i * 3] = jx - lineP.x;
        aLat[i * 3 + 1] = jy - lineP.y;
        aLat[i * 3 + 2] = jz - lineP.z;

        var rp2 = pathAt(row, u);
        if (Math.random() < DUST_SHARE) {
          var dp = toLocal({
            x: lxMin + Math.random() * (lxMax - lxMin),
            y: (Math.random() * 2 - 1) * lyMax
          });
          aNoise[i * 3] = (dp.x - rp2.x) / 2.0;
          aNoise[i * 3 + 1] = (dp.y - rp2.y) / 1.5;
        } else {
          aNoise[i * 3] = fbm(rp2.x * 0.5, rp2.y * 0.5) * 0.6 +
            fbm(rp2.x * 2.4 + 7.3, rp2.y * 2.4) * 0.25;
          aNoise[i * 3 + 1] = fbm(rp2.x * 0.5 + 3.1, rp2.y * 0.5 + 3.1) * 0.6 +
            fbm(rp2.x * 2.4, rp2.y * 2.4 + 9.7) * 0.25;
        }
        aNoise[i * 3 + 2] = fbm(rp2.x * 0.7 + 11, rp2.y * 0.7 + 11) * 0.6;

        aSize[i] = 0.5 + Math.random() * Math.random() * 1.25;
        var big = Math.random();
        aBig[i] = big < 0.02 ? 2.8 : big < 0.10 ? 1.9 : 1.0;

        aShade[i] = Math.random();
        aDetach[i] = !ink && Math.random() < 0.03 ? 0.5 + Math.random() : 0.0;
        aPhase[i] = Math.random() * Math.PI * 2;
      }

      var pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(aLat, 3));
      pg.setAttribute('aNorm', new THREE.BufferAttribute(aNorm, 3));
      pg.setAttribute('aNoise', new THREE.BufferAttribute(aNoise, 3));
      pg.setAttribute('aU', new THREE.BufferAttribute(aU, 1));
      pg.setAttribute('aRow', new THREE.BufferAttribute(aRow, 1));
      pg.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
      pg.setAttribute('aBig', new THREE.BufferAttribute(aBig, 1));
      pg.setAttribute('aShade', new THREE.BufferAttribute(aShade, 1));
      pg.setAttribute('aDetach', new THREE.BufferAttribute(aDetach, 1));
      pg.setAttribute('aPhase', new THREE.BufferAttribute(aPhase, 1));
      pg.setAttribute('aEth', new THREE.BufferAttribute(aEth, 1));
      if (year) {
        pg.setAttribute('aYear', new THREE.BufferAttribute(aYear, 3));
        pg.setAttribute('aFrom', new THREE.BufferAttribute(aFrom, 4));
      }

      var pmat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        defines: year ? { NEW_YEAR: '' } : {},
        uniforms: Object.assign({
          uTime: { value: 0 },
          uForm: { value: 0 },
          uDrift: { value: 0 },
          uTraj: { value: trajTex },
          uRows: { value: ROWS },
          uSamples: { value: SAMPLES },
          uFlowStart: { value: flowStart },
          uPlane: { value: new THREE.Vector3(plA, plB, plC) },
          uReveal: { value: 0 },
          uHandoff: { value: 0 },
          uWorldR: { value: this._worldR },
          uPR: { value: Math.min(window.devicePixelRatio || 1, 2) },
          uSnow: { value: festive ? 1 : 0 },
          /* Share of the field that falls; the rest is snowbank. */
          uPowder: { value: coarse ? 0.1 : 0.3 },
          uYearGrain: { value: 1.6 } /* px, to match the lattice */
        }, this._play ? this._play.uniforms : {}),
        vertexShader: [
          'attribute vec3 aNorm; attribute vec3 aNoise;',
          'attribute float aU; attribute float aRow; attribute float aSize; attribute float aBig;',
          'attribute float aShade; attribute float aDetach; attribute float aPhase; attribute float aEth;',
          'uniform float uTime; uniform float uForm; uniform float uDrift;',
          'uniform sampler2D uTraj; uniform float uRows; uniform float uSamples;',
          'uniform float uFlowStart; uniform vec3 uPlane; uniform float uReveal; uniform float uHandoff; uniform float uWorldR; uniform float uPR;',
          'uniform float uSnow; uniform float uPowder; varying float vLit;',
          'varying float vShade; varying float vFade; varying float vForm; varying float vRest; varying float vEth; varying float vHalo; varying float vHop;',
          '#ifdef NEW_YEAR',
          '#define DIGITS ' + (year.length || 1),
          'attribute vec3 aYear; attribute vec4 aFrom; uniform float uYearGrain;',
          'uniform vec3 uPull; uniform vec2 uLean; uniform float uPop[DIGITS]; uniform float uReach;',
          'uniform float uTurn; uniform float uWave; uniform float uLap;',
          'uniform vec3 uWake[4]; uniform vec3 uRipple; float stir;',
          GLSL_SEAT,
          '#endif',
          'varying float vYear; varying float vTop;',
          'float wmod(float v, float r){ return mod(mod(v, r) + r, r); }',
          'vec4 traj(float row, float u){',
          '  float sp = (1.0 - clamp(u, 0.0, 1.0)) * (uSamples - 1.0);',
          '  float lo = floor(sp); float f = sp - lo;',
          '  float hi = min(lo + 1.0, uSamples - 1.0);',
          '  float rv = (row + 0.5) / uRows;',
          '  return mix(texture2D(uTraj, vec2((lo + 0.5) / uSamples, rv)),',
          '             texture2D(uTraj, vec2((hi + 0.5) / uSamples, rv)), f);',
          '}',
          'void main(){',
          '  float ev = 0.82 + 0.15 * fract(aRow * 0.618034 * 7.0);',
          '  float tsp = clamp(uForm / ev, 0.0, 1.0);',
          '  float strokeU = traj(aRow, 0.0).b;',
          '  float flowRange = 1.0 - uFlowStart;',
          /* THE CORE MOVE (see mark.js): the window compresses from
             [flowStart, 1] to [0, strokeU]; the stream head crosses the
             equator first and the sweep writes the sphere meridian by
             meridian. Unlike the flat glyph, the path's z is kept whole —
             the equator is a full 3D circle in the posed frame — and the
             lateral offset carries each dot's remaining depth. */
          '  float flowing = wmod(aU - uFlowStart + uDrift, flowRange);',
          '  float squeeze = 1.0 + (strokeU / flowRange - 1.0) * tsp;',
          '  float cu = (uFlowStart * (1.0 - tsp) + flowing) * squeeze;',
          '  vec4 s4 = traj(aRow, cu);',
          '  float nU = (1.0 - tsp) * smoothstep(strokeU, strokeU + 0.22, cu);',
          '  float lat = tsp * tsp;',
          '  vec3 pos = vec3(s4.xy, s4.a)',
          '           + position * lat',
          '           + aNoise * nU * vec3(2.0, 1.5, 1.0);',
          '  float rest = 1.0 - tsp;',
          '  pos += vec3(sin(uTime * 0.05 + aPhase) + 0.6 * sin(uTime * 0.13 + aPhase * 2.1),',
          '              cos(uTime * 0.06 + aPhase * 1.7) + 0.6 * cos(uTime * 0.11 + aPhase * 3.3),',
          '              sin(uTime * 0.04 + aPhase * 2.3)) * 0.035 * rest;',
          '  float formed = smoothstep(0.96, 1.0, tsp);',
          '#ifdef NEW_YEAR',
          '  formed *= 1.0 - aYear.z;', /* the year holds still */
          '#endif',
          '  pos += aNorm * sin(uTime * 0.5 + aPhase) * 0.006 * formed;',
          '  float dr = max(0.0, sin(uTime * 0.12 + aPhase));',
          '  pos += aNorm * dr * dr * aDetach * 0.10 * formed;',
          /* THE REVEAL: the written shell releases into an orbiting halo —
             the atmosphere is particles. Each particle rides out along its
             own radial to a personal shell radius and circles the sphere
             at its own speed and direction (half with the spin, half
             against), so the glow is a current, not a printed ring. Gated
             by tsp so nothing lifts that has not first arrived. */
          '  float rv = uReveal * tsp;',
          '#ifdef NEW_YEAR',
          '  float beat = fract(aPhase * 17.3 + aShade * 5.1);',
          /* The old year first: a digit that changes flies apart and lands as
             the new one, grain by grain. */
          '  float turned = smoothstep(0.0, 1.0, clamp(uTurn * 1.5 - 0.5 * beat, 0.0, 1.0));',
          '  float aloft = sin(turned * 3.14159) * step(0.00001, dot(aFrom.xyz, aFrom.xyz));',
          '  pos += aFrom.xyz * (1.0 - turned) * lat;',
          /* The year comes apart grain by grain, turning as it goes. */
          '  rv = mix(rv, clamp((rv - 0.35 * beat) / 0.65, 0.0, 1.0), aYear.z);',
          '  pos += vec3(sin(aPhase + rv * 4.0), cos(aPhase * 1.3 + rv * 4.0), 0.6) * 0.3 * sin(rv * 3.14159) * aYear.z;',
          '#endif',
          '  if (rv > 0.001) {',
          '    float hr = 1.12 + fract(aShade * 7.13) * 0.5;',
          '    float ds = step(0.5, fract(aPhase * 0.31831)) * 2.0 - 1.0;',
          '    float oa = uTime * (0.015 + 0.05 * fract(aPhase * 1.618)) * ds;',
          '    vec3 hd = vec3(aNorm.x * cos(oa) + aNorm.z * sin(oa), aNorm.y,',
          '                   -aNorm.x * sin(oa) + aNorm.z * cos(oa));',
          '    vec3 halo = hd * hr + aNoise * 0.04;',
          '    pos = mix(pos, halo, smoothstep(0.0, 1.0, rv));',
          '  }',
          /* THE HAND-OFF: at the hero's end the halo pours DOWN toward the
             section below — per-particle staggered so the field unfurls
             rather than sinking as one body, with a little lateral spread.
             A pure function of scroll; reversing re-forms the halo. */
          '  float hop = smoothstep(0.0, 1.0, clamp(uHandoff * 1.35 - fract(aShade * 3.7) * 0.35, 0.0, 1.0))',
          '            * smoothstep(0.0, 1.0, rv);',
          '  pos.y -= hop * hop * 7.5;',
          '  pos.x += (fract(aPhase * 0.618) - 0.5) * hop * 1.8;',
          '  vHalo = rv;',
          '  vec4 mv = modelViewMatrix * vec4(pos, 1.0);',
          /* CHRISTMAS REST: in view space, a third of the field falls as
             powder and the rest lies as a snowbank along the frame's foot,
             low under the copy and drifting up into the corners. Each
             grain leaves for the stream on its own beat, with a gust. */
          '  float settle = 0.0; float grain = 1.0; float glow = 1.0;',
          '  if (uSnow > 0.5) {',
          '    float h1 = fract(aPhase * 43.17), h2 = fract(aShade * 91.7), h3 = fract(aPhase * 17.3 + aShade * 5.1);',
          '    float lift = smoothstep(0.0, 1.0, clamp((uForm - 0.22 * h3) / 0.36, 0.0, 1.0));',
          '    settle = 1.0 - lift;',
          '    if (settle > 0.0) {',
          '      float dist = 4.8 + 3.4 * h3;',
          '      float x; float y;',
          '      if (fract(aShade * 7.7) < uPowder) {',
          '        x = mod(h1 * 2.0 + uTime * 0.05 / dist + sin(uTime * 0.3 + aPhase * 3.0) * 0.012, 2.0) - 1.0;',
          '        y = mod(h2 * 2.0 - uTime * (0.16 + 0.16 * h3) / dist, 2.0) - 1.0;',
          '        float big = step(0.965, fract(aPhase * 7.9));',
          '        grain = mix(1.1 + h1, 3.2 + 3.0 * h2, big);',
          '        glow = mix(0.5, 1.15, big);',
          '      } else {',
          '        x = h1 * 2.04 - 1.02;',
          '        float crest = 0.07 + 0.2 * pow(abs(x), 3.0) + 0.018 * sin(x * 7.0 + 1.0) + 0.01 * sin(x * 17.0);',
          '        y = -1.02 + crest * sqrt(h2);',
          '        grain = 1.3 + 1.2 * h3;',
          '        glow = 0.6 + 0.9 * pow(max(0.0, sin(uTime * 0.8 + aPhase * 9.0)), 12.0);',
          '      }',
          '      vec3 still = vec3(x * dist / projectionMatrix[0][0], y * dist / projectionMatrix[1][1], -dist);',
          '      float gust = sin(lift * 3.14159);',
          '      still += vec3(sin(aPhase + lift * 5.0), cos(aPhase * 1.3 + lift * 4.0), 0.0) * 0.45 * gust;',
          '      mv.xyz = mix(mv.xyz, still, settle);',
          '    }',
          '  }',
          /* NEW YEAR: the grains bound for the year turn gold as they stream
             in, so it can be seen coming. */
          '  vYear = 0.0; vTop = 0.0;',
          '#ifdef NEW_YEAR',
          '  vTop = aYear.y + 0.5;',
          '  vYear = aYear.z * smoothstep(0.1, 0.6, tsp) * (1.0 - smoothstep(0.3, 1.0, rv));',
          '  float stand = smoothstep(0.8, 1.0, tsp) * (1.0 - smoothstep(0.0, 0.4, rv));',
          '  stir = 0.0;',
          '  float comet = 0.0; float drawn = 0.0;',
          '  if (stand > 0.0) {',
          '    vec3 hub = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;',
          '    vec3 o = mv.xyz - hub;',
          /* The whole sphere leans toward the pointer. */
          '    vec2 tip = uLean * stand;',
          '    o.yz = mat2(cos(tip.x), sin(tip.x), -sin(tip.x), cos(tip.x)) * o.yz;',
          '    o.xz = mat2(cos(tip.y), -sin(tip.y), sin(tip.y), cos(tip.y)) * o.xz;',
          /* The digit in mid-turn: a swirl, out toward the eye. */
          '    float spin = aPhase + turned * 5.0;',
          '    o += vec3(cos(spin), sin(spin), 0.9 + beat) * (0.14 + 0.3 * beat) * uWorldR * aloft;',
          '    stir = aloft;',
          /* A comet of the sphere's own grains, once and a half round it. */
          '    if (uLap < 4.0) {',
          '      vec3 n = normalize(o);',
          '      vec3 pole = normalize(vec3(0.42, 1.0, 0.3));',
          '      vec3 e1 = normalize(cross(pole, vec3(0.0, 0.0, 1.0)));',
          '      float head = uLap * 3.1;',
          '      float behind = mod(head - 3.14159 - atan(dot(n, e1), dot(n, cross(pole, e1))), 6.28318);',
          '      float lane = dot(n, pole) / 0.26;',
          '      comet = exp(-behind * 0.75) * (1.0 - smoothstep(0.7, 1.0, abs(lane))) * step(behind, head)',
          '            * (1.0 - smoothstep(2.9, 3.9, uLap)) * stand * (1.0 - aYear.z);',
          /* They gather from a wide lane into a thin ring clear of the digits. */
          '      float join = smoothstep(0.0, 0.35, comet);',
          '      vec3 lined = normalize(n - pole * dot(n, pole) * (0.93 - 0.12 * min(behind, 2.5))) * uWorldR * (1.17 + 0.05 * beat);',
          '      o = mix(o, lined, join);',
          '    }',
          '    if (aYear.z > 0.5) {',
          '      int digit = int(aFrom.w + 0.5);',
          /* The digits hop in turn. */
          '      float hop1 = clamp((uWave - aFrom.w * 0.13) / 0.62, 0.0, 1.0);',
          '      float rise = sin(hop1 * 3.14159) * (1.0 - 0.3 * hop1);',
          '      o += vec3(0.0, 0.15, 0.16) * uWorldR * rise;',
          '      stir = max(stir, 0.6 * rise);',
          /* One bursts, hangs, falls a little, and finds its way home. */
          '      float t = max(0.0, uPop[digit] - 0.06 * beat);',
          '      float far = fract(aShade * 37.7);',
          '      float gone = (1.0 - exp(-t * 6.5)) * (1.0 - smoothstep(0.75 + 0.4 * beat, 1.6 + 0.8 * beat, t));',
          '      o += (aNorm * vec3(1.0, 1.0, 0.7) * (0.2 + 0.8 * sqrt(far)) * 0.6 * uReach',
          '            - vec3(0.0, 0.2 * t * t, 0.0)) * uWorldR * gone;',
          '      stir = max(stir, gone);',
          '    }',
          '    mv.xyz = hub + o;',
          /* Held: the year is drawn into a galaxy under the pointer. */
          '    drawn = smoothstep(0.3 * beat, 0.7 + 0.3 * beat, uPull.z) * stand * aYear.z;',
          '    if (drawn > 0.0) {',
          '      vec3 eye = seat(uPull.xy, -hub.z - uWorldR * 1.05);',
          '      float arm = floor(fract(aShade * 7.3) * 3.0) * 2.0944;',
          '      float out1 = 0.05 + 0.42 * pow(fract(aShade * 53.1), 0.8);',
          '      float way1 = arm + out1 * 9.0 + (fract(aPhase * 3.7) - 0.5) * 0.9 - uTime * 2.6;',
          '      vec3 disc = vec3(cos(way1) * out1, sin(way1) * out1 * 0.62, sin(way1) * out1 * 0.5) * uWorldR;',
          '      disc.xy = mat2(0.94, 0.34, -0.34, 0.94) * disc.xy;',
          '      mv.xyz = mix(mv.xyz, eye + disc, drawn);',
          '    }',
          /* The pointer parts the grains and lifts them toward the eye. */
          '    for (int w = 0; w < 4; w++) {',
          '      vec2 off = mv.xy - seat(uWake[w].xy, -mv.z).xy;',
          '      float r = length(off) / (uWorldR * 0.2);',
          '      float pull = exp(-r * r * 1.6) * uWake[w].z * (0.5 + 0.8 * beat) * stand;',
          '      vec2 way = off / max(length(off), 0.001);',
          '      mv.xy += (way * 0.09 + vec2(-way.y, way.x) * 0.05) * uWorldR * pull;',
          '      mv.z += 0.1 * uWorldR * pull * beat;',
          '      stir = max(stir, pull);',
          '    }',
          /* A press: one ring runs out over the sphere. */
          '    vec2 hit = mv.xy - seat(uRipple.xy, -mv.z).xy;',
          '    float front = length(hit) - uRipple.z * 2.4;',
          '    float ring = exp(-front * front * 26.0) * exp(-uRipple.z * 1.6) * stand;',
          '    mv.xy += hit / max(length(hit), 0.001) * ring * 0.13 * (0.4 + beat);',
          '    stir = max(stir, ring);',
          '  }',
          '#endif',
          '  vLit = 0.42 + 0.75 * max(0.0, dot(normalize(normalMatrix * aNorm), normalize(vec3(-0.5, 0.7, 0.55))));',
          '  gl_Position = projectionMatrix * mv;',
          /* Keep the revealed globe CLEAN: halo particles crossing in
             front of the disc are veiled out; the shell shows around the
             limb, where an atmosphere belongs. */
          '  vec4 mvC = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);',
          '  vec3 offv = mv.xyz - mvC.xyz;',
          '  float veil = smoothstep(uWorldR * 0.98, uWorldR * 0.62, length(offv.xy))',
          '             * step(0.0, offv.z) * vHalo * (1.0 - hop);',
          /* Banding keys on the braid wave: s4.a minus the view plane's
             own depth at this texel (uPlane), not on screen height. */
          '  float dz = (s4.a - (uPlane.x * s4.x + uPlane.y * s4.y + uPlane.z)) * rest',
          '           + aNoise.z * nU;',
          '  float band = min(' + (DEPTH_BANDS - 1) + '.0, floor(clamp(dz * 0.9 + 0.5, 0.0, 1.0) * ' + DEPTH_BANDS + '.0));',
          '  float dt = band / ' + (DEPTH_BANDS - 1) + '.0;',
          '  gl_PointSize = aSize * uPR * (22.0 / -mv.z) * (0.5 + 0.5 * tsp)',
          '    * mix(mix(0.6, 1.4, dt) * aBig, 1.0, tsp) * (1.0 + aEth * 0.25 * tsp)',
          '    * (1.0 - vHalo * 0.35 + hop * 0.55);',
          '  gl_PointSize = mix(gl_PointSize, grain * uPR, settle);',
          '  vShade = aShade;',
          '  float edge = smoothstep(0.0, 0.05, flowing)',
          '             * (1.0 - smoothstep(flowRange - 0.05, flowRange, flowing));',
          '  float tw = 0.85 + 0.15 * sin(uTime * 0.55 + aPhase * 4.0);',
          '  vFade = mix(0.72 * tw * mix(0.55, 1.0, dt) * edge, 1.0, tsp);',
          '  vFade = mix(vFade, glow, settle);',
          '#ifdef NEW_YEAR',
          /* A few grains glint. */
          '  float glint = pow(max(0.0, sin(uTime * 1.1 + aPhase * 9.0)), 10.0);',
          /* A light passes along the digits, as it does over the logo. */
          '  float shine = exp(-pow((aYear.x + 0.35 * aYear.y - (mod(uTime, 5.5) * 1.3 - 3.0)) / 0.28, 2.0));',
          '  shine *= 1.0 - drawn;',
          '  vYear = max(vYear, smoothstep(0.02, 0.3, comet));',
          '  float set = vYear * smoothstep(0.55, 1.0, tsp);',
          '  float ember = uYearGrain * (0.85 + 0.3 * beat) + 1.2 * glint + 0.5 * shine + 1.1 * stir * beat + 1.8 * comet;',
          '  gl_PointSize = mix(gl_PointSize, ember * uPR, set);',
          '  vFade = mix(vFade, 1.7 + 1.4 * glint + 1.2 * shine + stir + 1.6 * comet, set);',
          '  vFade *= 1.0 - 0.5 * drawn;',
          /* Behind the year the sphere steps back, its far side most. */
          '  float face = normalize(normalMatrix * aNorm).z;',
          '  vFade *= mix(1.0, mix(0.25, 0.7, smoothstep(-0.1, 0.3, face)), stand * (1.0 - aYear.z) * (1.0 - min(1.0, comet * 3.0)));',
          '#endif',
          '  vFade *= 1.0 - veil * 0.9;',
          '  vFade *= 1.0 - smoothstep(0.82, 1.0, hop) * 0.7;',
          '  vHop = hop;',
          '  vForm = smoothstep(0.45, 0.95, tsp);',
          '  vRest = rest;',
          '  vEth = aEth;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform float uSnow; varying float vLit;',
          'varying float vYear; varying float vTop;',
          'varying float vShade; varying float vFade; varying float vForm; varying float vRest; varying float vEth; varying float vHalo; varying float vHop;',
          'void main(){',
          '  float d = length(gl_PointCoord - 0.5);',
          '  float a = smoothstep(0.5, mix(mix(0.10, 0.34, vRest), 0.34, vYear), d) * vFade;',
          /* The v3 globe's land palette: pale teal dots, Ethiopia brighter.
             Flat like the reference — the globe reads by geography, not by
             a lit surface. The rest field stays the mark's pale white; the
             halo takes the atmosphere teal and sits quieter than the
             sphere it surrounds. */
          '  vec3 landA = vec3(0.659, 0.867, 0.882);',
          '  vec3 landB = vec3(0.847, 0.984, 0.988);',
          '  vec3 ethC  = vec3(0.561, 0.941, 0.957);',
          '  vec3 land = mix(landA, landB, vShade * 0.35);',
          '  land = mix(land, ethC, vEth);',
          '  vec3 pale = vec3(0.86, 0.94, 0.97);',
          '  vec3 col = mix(pale, land, vForm);',
          /* The snowball: white, lit from the upper left. Its halo stays
             snow rather than turning atmosphere teal. */
          '  col = mix(col, mix(vec3(0.45, 0.68, 0.82), vec3(1.0), vLit) * (0.55 + 0.6 * vLit), uSnow * vForm);',
          '  col = mix(col, mix(vec3(0.35, 0.80, 0.83), vec3(0.80, 0.93, 0.98), uSnow), vHalo * 0.8);',
          '  col = mix(col, vec3(0.10, 0.81, 0.82), vHop);',
          '  col = mix(col, mix(vec3(0.90, 0.60, 0.26), vec3(1.0, 0.93, 0.76), clamp(vTop * 0.8 + 0.2 * vShade, 0.0, 1.0)), smoothstep(0.1, 0.9, vYear));',
          '  float alpha = a * (0.30 + 0.26 * vRest) * (1.0 + 1.1 * uSnow * vForm * (1.0 - vHalo)) * (1.0 + vEth * 0.8);',
          '  gl_FragColor = vec4(col, alpha * (1.0 - vHalo * 0.45 * (1.0 - vHop)) * (1.0 + vHop * 0.6));',
          '}'
        ].join('\n')
      });

      group.add(new THREE.Points(pg, pmat));
      this._pmat = pmat;

      /* ---- The REAL globe, revealed from inside the particle sphere ---- */
      /* Opaque navy core: occludes the far side once the globe exists.
         Rendered first so the depth buffer is in place for everything else. */
      var core = new THREE.Mesh(
        new THREE.SphereGeometry(GR * 0.992, 64, 40),
        festive ? createIceMaterial(THREE, maskImg)
          : new THREE.MeshBasicMaterial({ color: 0x03111b, transparent: true, opacity: 0 })
      );
      core.renderOrder = -1;
      core.visible = false;
      group.add(core);
      this._core = core;
      /* No rim sprite: the atmosphere glow is the particle halo itself. */

      var dtex = dotTexture(THREE);

      /* The v3 land masses — its own fine dots, so the revealed globe is
         clean and the field's big particles stay OFF it. PointsMaterial
         size is world units and does not scale with the group, hence the
         explicit worldR factor. */
      var landGeom = (function () {
        var pos = [], stride = coarse ? 2 : 1;
        for (var li = 0; li < land.length; li += stride) {
          var lv = ll2v(land[li][0], land[li][1], GR);
          pos.push(lv.x, lv.y, lv.z);
        }
        var g2 = new THREE.BufferGeometry();
        g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        return g2;
      })();
      var landMat = new THREE.PointsMaterial({
        map: dtex, color: festive ? 0xf4fbff : 0xa8dde1,
        size: (coarse ? 0.017 : festive ? 0.0155 : 0.0125) * this._worldR,
        transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, sizeAttenuation: true
      });
      group.add(new THREE.Points(landGeom, landMat));
      this._landMat = landMat;

      var ethGeom = (function () {
        var pos = [];
        for (var ei = 0; ei < ethDots.length; ei++) {
          var evv = ll2v(ethDots[ei][0], ethDots[ei][1], GR * 1.001);
          pos.push(evv.x, evv.y, evv.z);
        }
        var g3 = new THREE.BufferGeometry();
        g3.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        return g3;
      })();
      var ethMat = new THREE.PointsMaterial({
        map: dtex, color: 0x8ff0f4,
        size: (coarse ? 0.019 : 0.014) * this._worldR,
        transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, sizeAttenuation: true
      });
      group.add(new THREE.Points(ethGeom, ethMat));
      this._ethMat = ethMat;

      /* coastlines (brighter) > country borders (faint) > Ethiopia (brightest) */
      this._lineMats = [];
      var addLines = function (polys, r, hex, op) {
        var m = lineMat(THREE, hex, op);
        group.add(new THREE.LineSegments(segmentsGeometry(THREE, polys, r), m));
        self._lineMats.push(m);
      };
      addLines(geo.coast, GR * 1.002, festive ? 0xdff5fb : 0x7adfe3, 0.5);
      addLines(geo.border, GR * 1.0015, 0x40c1c7, 0.16);
      addLines(geo.eth, GR * 1.003, 0x10cfd1, 0.95);

      /* delivery arcs from Addis Ababa + moving flight lights */
      var home = ll2v(MARKERS[0].ll[0], MARKERS[0].ll[1], GR * 1.005);
      var homeV = new THREE.Vector3(home.x, home.y, home.z);
      this._flights = [];
      MARKERS.forEach(function (m, i) {
        if (m.home) return;
        var pl = ll2v(m.ll[0], m.ll[1], GR * 1.005);
        var pnt = new THREE.Vector3(pl.x, pl.y, pl.z);
        var mid = homeV.clone().add(pnt).normalize()
          .multiplyScalar(GR + homeV.distanceTo(pnt) * 0.28);
        var curve = new THREE.QuadraticBezierCurve3(homeV, mid, pnt);
        var pts = curve.getPoints(72), seg = [];
        for (var s2 = 0; s2 < pts.length - 1; s2++) {
          seg.push(pts[s2].x, pts[s2].y, pts[s2].z,
                   pts[s2 + 1].x, pts[s2 + 1].y, pts[s2 + 1].z);
        }
        var ag = new THREE.BufferGeometry();
        ag.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
        var am = lineMat(THREE, 0x40c1c7, 0.38);
        group.add(new THREE.LineSegments(ag, am));
        self._lineMats.push(am);
        /* One light per arc; in season it is gold and draws a short tail. */
        for (var k = 0; k < (festive ? TRAIL : 1); k++) {
          var fade = 1 - k / TRAIL;
          var fl = new THREE.Sprite(new THREE.SpriteMaterial({
            map: dtex, color: festive ? GOLD : 0xd8fbfc, transparent: true,
            opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
          }));
          fl.scale.setScalar(GR * (festive ? 0.036 * (0.3 + 0.7 * fade) : 0.035));
          group.add(fl);
          self._flights.push({
            s: fl, curve: curve, off: i / MARKERS.length, lag: k * 0.011, dim: fade
          });
        }
      });

      /* pulsing served-country markers */
      this._pulse = [];
      MARKERS.forEach(function (m, i) {
        var pl = ll2v(m.ll[0], m.ll[1], GR * 1.006);
        var base = (m.home ? 0.085 : 0.05) * GR;
        var dot = new THREE.Sprite(new THREE.SpriteMaterial({
          map: dtex, color: m.home ? 0x10cfd1 : 0x40c1c7, transparent: true,
          opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
        }));
        dot.scale.setScalar(base);
        dot.position.set(pl.x, pl.y, pl.z);
        group.add(dot);
        var halo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: dtex, color: m.home ? 0x10cfd1 : 0x40c1c7, transparent: true,
          opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
        }));
        halo.scale.setScalar(base * 1.9);
        halo.position.copy(dot.position);
        group.add(halo);
        self._pulse.push({
          dot: dot, halo: halo, base: base, phase: i * 0.9,
          off: i / MARKERS.length, home: !!m.home
        });
      });

      if (festive) {
        /* Star over Addis. Drawn without a depth test, or the sphere's own
           bulge would cut its rays; _tick hides it on the far side. */
        this._pulse[0].dot.material.color.setHex(GOLD);
        this._pulse[0].halo.material.color.setHex(GOLD);
        /* Same for the landing glows: they are wide enough to be sliced. */
        for (var h = 1; h < this._pulse.length; h++) {
          this._pulse[h].halo.material.depthTest = false;
        }
        var star = new THREE.Sprite(new THREE.SpriteMaterial({
          map: starTexture(THREE), color: GOLD, transparent: true, opacity: 0,
          depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
        }));
        star.position.copy(this._pulse[0].dot.position);
        star.renderOrder = 2;
        group.add(star);
        this._star = star;
        this._gold = new THREE.Color(GOLD);
        this._teal = new THREE.Color(0x40c1c7);

        this._winter = createWinterGlobe(THREE, scene, group, this._worldR);

        /* Bulbs strung along the arcs, in two sets that twinkle in turn. */
        this._bulbs = [0, 1].map(function (set) {
          var bp = [], bc = [], tint = new THREE.Color();
          var hues = [GOLD, 0xff5a5f, 0x6fe6ea];
          self._flights.forEach(function (f) {
            if (f.lag) return;
            for (var b = 1 + set; b < 18; b += 2) {
              var at = f.curve.getPoint(b / 18);
              bp.push(at.x, at.y, at.z);
              tint.setHex(hues[b % 3]);
              bc.push(tint.r, tint.g, tint.b);
            }
          });
          var bg = new THREE.BufferGeometry();
          bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
          bg.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
          var bm = new THREE.PointsMaterial({
            map: dtex, vertexColors: true, size: 0.034 * self._worldR,
            transparent: true, opacity: 0, depthWrite: false,
            blending: THREE.AdditiveBlending
          });
          group.add(new THREE.Points(bg, bm));
          return bm;
        });

        this._snow = snowPoints(THREE, coarse ? 44 : 170, renderer.getPixelRatio());
        this._snow.renderOrder = 1;
        scene.add(this._snow);
      }
      if (year) {
        this._newYear = createNewYearGlobe(THREE, scene, group, camera, this._worldR, {
          coarse: coarse, pixelRatio: renderer.getPixelRatio(),
          logo: function () { return self._logoBox(); },
          arcs: this._flights.map(function (f) { return f.curve; })
        });
        /* Its rockets fly the arcs in place of the plain lights. */
        this._flights.forEach(function (f) { f.s.visible = false; });
        /* A pointer on the logo sends one up; a party (party.ts), a few. */
        this._onParty = function () { self._newYear.salute(4); };
        window.addEventListener('zare:celebrate', this._onParty);
        var pad = document.querySelector('header a[href="/"]');
        if (pad) {
          this._pad = pad;
          this._onPad = function () { self._newYear.salute(); };
          pad.addEventListener('pointerenter', this._onPad);
        }
      }
      var hl = ll2v(MARKERS[0].ll[0], MARKERS[0].ll[1], GR * 1.02);
      this._homeLocal = new THREE.Vector3(hl.x, hl.y, hl.z);

      this._evHost = this.closest('section') || document.body;
      this._ro = new ResizeObserver(function () { self._resize(); });
      this._ro.observe(this);
      this._resize();

      /* ---- Interactivity: drag + Addis label, on the hero <section> ----
         The element itself is pointer-events-none inside a none wrapper
         (see mark.js) — the section is the ancestor that actually receives
         events. Both are gated on the formed globe, and pointerdowns that
         start on a link, a button or the descriptive block are left
         alone, so its CTAs stay clickable and its text selectable.
         Touch drags too: `touch-action` in globals.css keeps vertical
         swipes for scrolling, which cancels the drag here. */
      var evHost = this._evHost;
      if (this._play) {
        var play = this._play;
        var aim = function (e) {
          var b = self.getBoundingClientRect();
          play.move((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2);
        };
        evHost.addEventListener('pointermove', aim);
        evHost.addEventListener('pointerdown', function (e) {
          aim(e);
          if ((self._gathered || 0) < 0.97 || (e.target.closest && e.target.closest('a,button'))) return;
          play.press();
          evHost.dataset.yearPlayed = 'true';
        });
        evHost.addEventListener('pointerup', function (e) {
          play.release();
          if (e.pointerType !== 'mouse') play.leave();
        });
        ['pointerleave', 'pointercancel'].forEach(function (n) {
          evHost.addEventListener(n, function () { play.leave(); });
        });
      }
      if (!reduced) {
        var label = document.createElement('div');
        label.className = 'globe-label';
        label.textContent = 'ADDIS ABABA · ETHIOPIA';
        this.appendChild(label);
        this._label = label;

        evHost.addEventListener('pointerdown', function (e) {
          if (self._gate < 0.5) return;
          if (e.target && e.target.closest && e.target.closest('a,button,[data-hero-desc]')) return;
          if (!e.isPrimary) return;
          self._dragging = true;
          self._dragX = e.clientX;
          evHost.classList.add('globe-dragging');
          try { evHost.setPointerCapture(e.pointerId); } catch (err) {}
        });
        evHost.addEventListener('pointermove', function (e) {
          if (self._dragging) {
            self._rot += (e.clientX - self._dragX) * 0.005;
            self._dragX = e.clientX;
            if (self._label) self._label.classList.remove('on');
            return;
          }
          if (self._gate < 0.5 || !self._label) return;
          var pt = self._homeScreen();
          if (!pt) { self._label.classList.remove('on'); return; }
          var rect = self.getBoundingClientRect();
          var dx = e.clientX - rect.left - pt.x, dy = e.clientY - rect.top - pt.y;
          if (dx * dx + dy * dy < 30 * 30) {
            self._label.style.left = pt.x + 'px';
            self._label.style.top = pt.y + 'px';
            self._label.classList.add('on');
          } else self._label.classList.remove('on');
        });
        var end = function () {
          if (!self._dragging) return;
          self._dragging = false;
          self._resumeAt = performance.now() + 1500;
          evHost.classList.remove('globe-dragging');
        };
        evHost.addEventListener('pointerup', end);
        evHost.addEventListener('pointercancel', end);
        evHost.addEventListener('pointerleave', function () {
          if (self._label) self._label.classList.remove('on');
        });
      }

      if (reduced) {
        /* Static frame: globe revealed, halo parked, Ethiopia forward. */
        this._pmat.uniforms.uTime.value = 200;
        this._pmat.uniforms.uForm.value = 1;
        this._pmat.uniforms.uDrift.value = 0;
        this._pmat.uniforms.uReveal.value = 1;
        this._gate = 1;
        this._applyGate(1);
        this._flights.forEach(function (f, i) {
          f.s.position.copy(f.curve.getPoint((0.35 + i * 0.08) % 1));
          f.s.material.opacity = 0.7;
        });
        this._pulse.forEach(function (pl2) {
          pl2.dot.material.opacity = 0.8;
          pl2.halo.material.opacity = 0.2;
        });
        this._pose();
        this._renderOnce();
        return;
      }
      this._syncRunning();
    }

    /* Seats the globe left of centre; the descriptive block owns the
       right. Clamped so narrow viewports keep the sphere on screen —
       Math.min(0, ...) stops the clamp itself pushing it right of centre. */
    _applyAnchor(w, h) {
      var halfView = Math.tan(this._camera.fov * Math.PI / 360) *
        this._camera.position.z * (w / h);
      var want = ANCHOR * halfView;
      var minX = -(halfView - this._worldR - 0.25);
      this._group.position.x = Math.min(0, Math.max(want, minX));
      this._group.position.y = 0;
    }

    _fitScale(w, h, halfH) {
      var attr = parseFloat(this.getAttribute('scale') || '1') || 1;
      return Math.min(attr, Math.min(halfH * (w / h), halfH) * 0.92 / GR);
    }

    /* Phones: the copy takes part of the screen, so the globe is seated in
       the clear box that is left, in px. null puts it back.
       Portrait (no `right`): the box is the band between header and card, and
       the globe's equator sits on the card's top edge. It never rises under
       the header: where the band is shorter than half the globe, the card
       covers a little more of it.
       Landscape (`right` given): the whole globe, centred and shrunk to fit. */
    setSeat(box) {
      this._seat = box;
      this._applySeat();
    }

    /* Moves the camera's view, not the group: the bake depends on where the
       group sits. It rides the reveal, so the write stays centred.
       The globe is sized once, at boot; `base` refits it when a phone is
       turned, and is 1 until then. */
    _applySeat() {
      if (!this._camera || !this._group) return;
      var cam = this._camera, seat = this._seat;
      var w = this.clientWidth || 1, h = this.clientHeight || 1;
      var g = this._gate || 0, e = g * g * (3 - 2 * g);
      var dx = 0, dy = 0, base = 1, zoom = 1;
      if (seat) {
        var halfH = Math.tan(cam.fov * Math.PI / 360) * cam.position.z;
        var pxPerUnit = h / 2 / halfH;
        base = zoom = this._fitScale(w, h, halfH) / this._group.scale.x;
        var r = this._worldR * pxPerUnit * 1.12; /* room for trees and skaters */
        if (seat.right) {
          zoom = Math.min((seat.bottom - seat.top) / 2 / r, seat.right / 2 / r);
          dx = (w / 2 + this._group.position.x * pxPerUnit * zoom - seat.right / 2) * e;
          dy = (h / 2 - (seat.top + seat.bottom) / 2) * e;
        } else {
          dx = this._group.position.x * pxPerUnit * zoom;
          dy = Math.max(0, h / 2 - Math.max(seat.bottom, seat.top + r * zoom)) * e;
        }
      }
      cam.zoom = base + (zoom - base) * e;
      if (dx || dy) cam.setViewOffset(w, h, dx, dy, w, h);
      else {
        if (cam.view) cam.clearViewOffset();
        cam.updateProjectionMatrix();
      }
    }

    _resize() {
      if (!this._renderer) return;
      var w = this.clientWidth || 1, h = this.clientHeight || 1;
      this._renderer.setSize(w, h, false);
      this._camera.aspect = w / h;
      this._camera.updateProjectionMatrix();
      this._applySeat();
      this._placeYear();
      if (this._static) this._renderOnce();
    }

    /* Where the digits end on screen, for the greeting under them (see
       globals.css), and the grain that suits their size. */
    _placeYear() {
      if (!this._yearDrop || !this._evHost) return;
      var w = this.clientWidth || 1, h = this.clientHeight || 1;
      var c = this._group.position, r = this._worldR * 1.05, a = this._yearDrop;
      this._camera.updateMatrixWorld();
      var at = c.clone().project(this._camera);
      var foot = c.clone();
      foot.y -= Math.sin(a) * r;
      foot.z += Math.cos(a) * r;
      foot.project(this._camera);
      var style = this._evHost.style;
      style.setProperty('--year-x', Math.round((at.x + 1) / 2 * w) + 'px');
      style.setProperty('--year-foot', Math.round((1 - foot.y) / 2 * h) + 'px');
      for (var i = 0; i < this._columns.length; i++) {
        var col = c.clone();
        col.x += Math.sin(this._columns[i]) * r;
        col.z += Math.cos(this._columns[i]) * r;
        col.project(this._camera);
        this._play.places[i].x = col.x;
        this._play.places[i].y = col.y;
      }
      this._pmat.uniforms.uYearGrain.value =
        Math.min(2.2, Math.max(1.25, (at.y - foot.y) * h / 135));
    }

    _homeScreen() {
      if (!this._group) return null;
      this._group.updateMatrixWorld();
      var wp = this._homeLocal.clone().applyMatrix4(this._group.matrixWorld);
      /* Addis on the far side → no label. Threshold scales with the globe. */
      if (wp.z < this._group.position.z + this._worldR * 0.25) return null;
      var ndc = wp.project(this._camera);
      return {
        x: (ndc.x * 0.5 + 0.5) * this.clientWidth,
        y: (-ndc.y * 0.5 + 0.5) * this.clientHeight
      };
    }

    /* The header's logo, in this canvas's ndc: the New Year rockets' pad. */
    _logoBox() {
      var a = document.querySelector('header a[href="/"]');
      var b = a && a.getBoundingClientRect(), c = this.getBoundingClientRect();
      if (!b || !b.width || !c.width || !c.height) return null;
      return {
        x: ((b.left + b.right) / 2 - c.left) / c.width * 2 - 1,
        y: 1 - ((b.top + b.bottom) / 2 - c.top) / c.height * 2,
        w: b.width / c.width * 2,
        h: b.height / c.height * 2
      };
    }

    /* Base pose plus the gated spin/drag. The base never moves — the bake
       depends on it; only _rot (gated) turns the sphere. */
    _pose() {
      this._group.rotation.set(TILT_X, HOME_ROT + this._rot * this._gate, 0);
    }

    /* Everything that is not field particles rides the REVEAL: the real
       globe fades in as the particle sphere lifts off around it. */
    _applyGate(g) {
      this._gate = g;
      if (this._seat) this._applySeat();
      this._core.visible = g > 0.02;
      if (this._core.material.uniforms) this._core.material.uniforms.uOpacity.value = g;
      else this._core.material.opacity = g;
      this._landMat.opacity = (this._star ? 0.26 : 0.62) * g;
      this._ethMat.opacity = 0.95 * g;
      for (var i = 0; i < this._lineMats.length; i++) {
        this._lineMats[i].uniforms.uGate.value = g;
      }
    }

    _renderOnce() {
      if (this._renderer) this._renderer.render(this._scene, this._camera);
    }

    _syncRunning() {
      var should = this._booted && !this._static && this._inView
        && !document.hidden && this._renderer;
      if (should && !this._raf) { this._last = performance.now(); this._tick(); }
      if (!should && this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
    }

    _tick() {
      var self = this;
      this._raf = requestAnimationFrame(function () { if (self._raf) self._tick(); });

      var now = performance.now();
      var dt = Math.min(now - this._last, 100) / 1000;
      this._last = now;
      var sp = this._speed * (this._coarse ? 0.75 : 1);
      var g = 0;

      if (this._pmat) {
        this._elapsed += dt;
        this._pmat.uniforms.uTime.value = this._elapsed;

        var form = this._scrollDriven
          ? this._formP
          : Math.min(1, this._elapsed / FORM_T);
        this._pmat.uniforms.uForm.value = form;

        /* The conveyor, damped by progress — zero at arrival, reversible. */
        var fr = this._flowRange || 0.7;
        if (form < 0.02) {
          this._drift = ((this._drift + dt * FLOW_SPEED) % fr + fr) % fr;
          if (this._drift > fr / 2) this._drift -= fr;
        }
        this._pmat.uniforms.uDrift.value =
          this._drift * Math.pow(1 - form, 1.5);

        /* The REVEAL window: scroll-driven through setReveal, or on the
           clock after the timed formation completes. Core, geography,
           markers, arcs, the halo lift-off and the spin all ride it — and
           reverse with it. */
        g = this._scrollDriven
          ? this._revP
          : Math.max(0, Math.min(1, (this._elapsed - FORM_T - 0.5) / 1.5));
        this._applyGate(g);
        this._pmat.uniforms.uReveal.value = g;
        this._pmat.uniforms.uHandoff.value = this._scrollDriven ? this._hoP : 0;

        if (!this._dragging && now > this._resumeAt) {
          this._rot += dt * 0.085 * sp * g; /* ~74s per revolution */
        }

        if (this._newYear) {
          var gathered = yearAt(form, g);
          if (gathered !== this._gathered) {
            this._gathered = gathered;
            this._placeYear();
            this._evHost.style.setProperty('--hero-year', gathered.toFixed(3));
          }
          this._play.step(dt, gathered, this._newYear);
          var up = gathered > 0.97 ? (this._play.turned() ? 'new' : 'old') : '';
          if (up !== this._evHost.dataset.yearUp) this._evHost.dataset.yearUp = up;
          this._newYear.update(dt, {
            reveal: g,
            leaving: this._scrollDriven ? this._hoP : 0,
            yaw: HOME_ROT + this._rot * g,
            year: gathered,
            width: this.clientWidth || 1, height: this.clientHeight || 1
          });
        }

        var t = now / 1000;
        for (var i = 0; i < this._pulse.length; i++) {
          var pl2 = this._pulse[i];
          var w = 0.5 + 0.5 * Math.sin(t * 2.4 + pl2.phase);
          pl2.dot.material.opacity = (0.45 + 0.55 * w) * g;
          pl2.halo.material.opacity = (0.08 + 0.3 * w) * g;
          pl2.halo.scale.setScalar(pl2.base * (1.5 + 0.9 * w));
          if (this._star && !pl2.home) {
            /* A gold light has just landed: the marker warms, then cools. */
            var since = (t * 0.11 + pl2.off) % 1;
            /* Drawn over the sphere (see setup), so it fades by facing. */
            var mz = pl2.dot.position.clone()
              .applyMatrix4(this._group.matrixWorld).z - this._group.position.z;
            var seen = Math.max(0, Math.min(1, (mz / this._worldR - 0.05) * 3));
            var warm = Math.pow(Math.max(0, 1 - since / 0.22), 2);
            pl2.dot.material.color.copy(this._teal).lerp(this._gold, warm);
            pl2.halo.material.color.copy(pl2.dot.material.color);
            pl2.halo.material.opacity = (pl2.halo.material.opacity + 0.5 * warm * g) * seen;
            pl2.halo.scale.multiplyScalar(1 + 1.5 * warm);
          }
        }

        this._pose();
        this._group.updateMatrixWorld();
        for (var j = 0; j < this._flights.length; j++) {
          var f = this._flights[j];
          var ft = (t * 0.11 + f.off) % 1 - f.lag;
          if (ft < 0) { f.s.material.opacity = 0; continue; }
          var pos = f.curve.getPoint(ft);
          f.s.position.copy(pos);
          var wz = pos.clone().applyMatrix4(this._group.matrixWorld).z
            - this._group.position.z;
          f.s.material.opacity = Math.max(0, Math.min(1,
            (wz / this._worldR + 0.1) * 2.4))
            * (0.35 + 0.65 * Math.sin(ft * Math.PI)) * f.dim * g;
        }

        if (this._star) {
          var sz = this._star.position.clone()
            .applyMatrix4(this._group.matrixWorld).z - this._group.position.z;
          var facing = Math.max(0, Math.min(1, (sz / this._worldR - 0.05) * 3));
          /* Two slow, unrelated sines: a glimmer, not a blink. */
          var glim = 0.5 + 0.3 * Math.sin(t * 1.1) + 0.2 * Math.sin(t * 2.7 + 1);
          this._star.material.opacity = (0.7 + 0.3 * glim) * facing * g;
          this._star.scale.setScalar(GR * (0.4 + 0.07 * glim));

          this._bulbs[0].opacity = (0.6 + 0.4 * Math.sin(t * 1.6)) * g;
          this._bulbs[1].opacity = (0.6 - 0.4 * Math.sin(t * 1.6)) * g;
          this._winter.update(t, g);

          /* Full at rest, thinner beside the globe's copy, gone by release. */
          this._snow.material.uniforms.uTime.value = this._elapsed;
          this._snow.material.uniforms.uOpacity.value =
            (1 - 0.55 * g) * (1 - (this._scrollDriven ? this._hoP : 0));
        }

        if (this._label && this._label.classList.contains('on')) {
          var pt = this._homeScreen();
          if (pt && g > 0.5) {
            this._label.style.left = pt.x + 'px';
            this._label.style.top = pt.y + 'px';
          } else this._label.classList.remove('on');
        }
      }

      this._renderer.render(this._scene, this._camera);
    }
  }

  customElements.define('zare-globe-write', ZareGlobeWrite);
})();

/* Marks this as an ES module so it can be side-effect imported from
   TypeScript, matching the other hero elements. */
export {};
