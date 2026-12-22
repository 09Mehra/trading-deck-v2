/* ==========================================================================
   Trading Command Deck - 3D globe with real city markers and session rings
   (Three.js r128; textures from CDN with a generated-Earth fallback)
   ========================================================================== */
(() => {
  if (!window.THREE) {
    $('globe').innerHTML = '<p class="mut" style="padding:16px">3D globe load nahi hua: internet ya ad-blocker check karein.</p>';
    return;
  }
  const el = $('globe'), R = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2));
  el.appendChild(R.domElement);
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 1, .1, 100);
  cam.position.z = 3.3;
  const g = new THREE.Group();
  g.rotation.x = .35;
  sc.add(g);
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 64), new THREE.ShaderMaterial({
    uniforms: { uS: { value: new THREE.Vector3(1, 0, 0) } },
    vertexShader: 'varying vec3 vN;void main(){vN=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 uS;varying vec3 vN;void main(){float d=dot(normalize(vN),uS);vec3 c=mix(vec3(.01,.03,.07),vec3(.05,.2,.38),smoothstep(-.12,.25,d));gl_FragColor=vec4(c,1.);}'
  }));
  g.add(earth);
  const pts = [], N = 3200;
  for (let i = 0; i < N; i++) {
    const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), a = i * 2.399963;
    pts.push(Math.cos(a) * r * 1.004, y * 1.004, Math.sin(a) * r * 1.004);
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const od = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0x4fd1e8, size: .010, transparent: true, opacity: .2 }));
  od.name = 'dots';
  g.add(od);
  sc.add(new THREE.Mesh(new THREE.SphereGeometry(1.16, 48, 48), new THREE.ShaderMaterial({
    transparent: true, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: 'varying vec3 n;void main(){n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 n;void main(){float i=pow(.74-dot(n,vec3(0.,0.,1.)),3.);gl_FragColor=vec4(.3,.8,1.,1.)*i;}'
  })));

  // real world map: land points from world-atlas (falls back to plain dots)
  let landRes;
  window.landP = new Promise(r => landRes = r);
  fetch('https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json').then(r => r.json()).then(t => {
    const land = topojson.feature(t, t.objects.land), W = 1024, H = 512, cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const x = cv.getContext('2d');
    x.fillStyle = '#fff';
    (land.features || [land]).forEach(f => {
      const gm = f.geometry, polys = gm.type == 'Polygon' ? [gm.coordinates] : gm.coordinates;
      polys.forEach(pl => {
        x.beginPath();
        pl.forEach(rr => rr.forEach((q, i) => {
          const X = (q[0] + 180) / 360 * W, Y = (90 - q[1]) / 180 * H;
          i ? x.lineTo(X, Y) : x.moveTo(X, Y);
        }));
        x.fill('evenodd');
      });
    });
    const d = x.getImageData(0, 0, W, H).data, lp = [], M = 11000;
    landRes({ d, W, H, cv });
    for (let i = 0; i < M; i++) {
      const y = 1 - 2 * (i + .5) / M, r = Math.sqrt(1 - y * y), a = i * 2.399963;
      const px = Math.cos(a) * r, pz = Math.sin(a) * r;
      let tt = Math.atan2(pz, -px);
      if (tt < 0) tt += 6.283185;
      const X = Math.min(W - 1, Math.floor(tt / 6.283185 * W));
      const Y = Math.min(H - 1, Math.floor(Math.acos(y) / Math.PI * H));
      if (d[(Y * W + X) * 4 + 3] > 128) lp.push(px * 1.006, y * 1.006, pz * 1.006);
    }
    if (!lp.length) return;
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    const ld = new THREE.Points(lg, new THREE.PointsMaterial({ color: 0x8ff0ff, size: .014, transparent: true, opacity: .95 }));
    ld.name = 'dots';
    ld.visible = !window.realEarth;
    g.add(ld);
  }).catch(e => { landRes(null); console.log('map not loaded', e); });

  const sp = [];
  for (let i = 0; i < 600; i++) {
    const t = Math.random() * 6.283, u = Math.random() * 2 - 1, r = Math.sqrt(1 - u * u), d = 10 + Math.random() * 10;
    sp.push(r * Math.cos(t) * d, u * d, r * Math.sin(t) * d);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  sc.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: .05, transparent: true, opacity: .7 })));

  const C = CITIES;
  const v = (la, lo, r = 1.01) => {
    const p = (90 - la) * Math.PI / 180, t = (lo + 180) * Math.PI / 180;
    return new THREE.Vector3(-r * Math.sin(p) * Math.cos(t), r * Math.cos(p), r * Math.sin(p) * Math.sin(t));
  };
  const sun = () => {
    const d = new Date(), h = d.getUTCHours() + d.getUTCMinutes() / 60;
    const doy = (d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5;
    earth.material.uniforms.uS.value.copy(v(-23.44 * Math.cos(2 * Math.PI * (doy + 10) / 365), (12 - h) * 15, 1));
  };
  sun();
  setInterval(sun, 30000);

  const lab = n => {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 64;
    const x = cv.getContext('2d');
    x.font = '600 30px sans-serif';
    x.fillStyle = '#e6edf7';
    x.textAlign = 'center';
    x.shadowColor = '#4fd1e8';
    x.shadowBlur = 10;
    x.fillText(n, 128, 42);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, depthTest: false
    }));
    sprite.scale.set(.36, .09, 1);
    return sprite;
  };
  const labs = [], hits = [], rings = [];
  const dots = C.map((c, i) => {
    const p = v(c[1], c[2]);
    const m = new THREE.Mesh(new THREE.SphereGeometry(.022, 12, 12), new THREE.MeshBasicMaterial({ color: 0x4a5d78 }));
    m.position.copy(p);
    g.add(m);
    const h = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    h.position.copy(p);
    h.userData.i = i;
    g.add(h);
    hits.push(h);
    const l = lab(c[0]);
    l.position.copy(v(c[1], c[2], 1.1));
    g.add(l);
    labs.push(l);
    const rg = new THREE.Mesh(new THREE.RingGeometry(.03, .038, 32), new THREE.MeshBasicMaterial({
      color: 0x3ddc97, transparent: true, side: THREE.DoubleSide
    }));
    rg.position.copy(p);
    rg.lookAt(p.clone().multiplyScalar(2));
    g.add(rg);
    rings.push(rg);
    return m;
  });

  const curves = C.map((a, i) => {
    const b = C[(i + 1) % C.length], s = v(a[1], a[2]), e = v(b[1], b[2]);
    const mid = s.clone().add(e).normalize().multiplyScalar(1.1 + s.distanceTo(e) * .35);
    const cv = new THREE.QuadraticBezierCurve3(s, mid, e);
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(cv.getPoints(48)),
      new THREE.LineBasicMaterial({ color: 0x4fd1e8, transparent: true, opacity: .3 })));
    return cv;
  });
  const pulses = curves.map((cv, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(.017, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    g.add(m);
    return { m, cv, t: i / curves.length };
  });

  // photo-real Earth: real NASA-style textures if reachable, else generated Earth from the land map
  let clouds = null;
  const tv = new THREE.Vector3(), tv2 = new THREE.Vector3();
  const cloudField = (W, H) => {
    const gr = [[8, .5], [16, .3], [32, .2]].map(([n, a]) => ({
      n, a, g: Array.from({ length: n * (n / 2 + 1) }, Math.random)
    }));
    const out = new Float32Array(W * H);
    const nz = (o, u, vv) => {
      const X = u * o.n, Y = vv * o.n / 2, i = Math.floor(X), j = Math.floor(Y);
      const fx = X - i, fy = Y - j;
      const q = (a, b) => o.g[Math.min(b, o.n / 2) * o.n + (a % o.n)];
      return (q(i, j) * (1 - fx) + q(i + 1, j) * fx) * (1 - fy) + (q(i, j + 1) * (1 - fx) + q(i + 1, j + 1) * fx) * fy;
    };
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let n = 0;
        gr.forEach(o => n += o.a * nz(o, x / W, y / H));
        out[y * W + x] = Math.max(0, Math.min(1, (n - .47) * 3.2));
      }
    }
    return out;
  };
  const cvs2 = (W, H) => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const procClouds = () => {
    const W = 1024, H = 512, c = cvs2(W, H), x = c.getContext('2d');
    const im = x.createImageData(W, H), f = cloudField(W, H);
    for (let i = 0; i < W * H; i++) {
      im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255;
      im.data[i * 4 + 3] = f[i] * 255;
    }
    x.putImageData(im, 0, 0);
    return new THREE.CanvasTexture(c);
  };
  const procNight = m => {
    const W = 1024, H = 512, c = cvs2(W, H), x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,205,120,1)';
    for (let i = 0; i < 12000; i++) {
      const X = Math.random() * W, Y = H * (.1 + Math.random() * .62);
      if (m.d[(Math.floor(Y) * m.W + Math.floor(X)) * 4 + 3] > 128) {
        const lat = 90 - Y / H * 180;
        if (Math.random() < Math.exp(-(((lat - 32) / 24) ** 2))) {
          x.globalAlpha = .4 + Math.random() * .6;
          x.fillRect(X, Y, 1.7, 1.7);
        }
      }
    }
    return new THREE.CanvasTexture(c);
  };
  const procDay = m => {
    const W = 2048, H = 1024, c = cvs2(W, H), x = c.getContext('2d');
    const og = x.createLinearGradient(0, 0, 0, H);
    og.addColorStop(0, '#2a5f8f'); og.addColorStop(.5, '#0b4a86'); og.addColorStop(1, '#1a4f80');
    x.fillStyle = og; x.fillRect(0, 0, W, H);
    x.save();
    x.shadowColor = 'rgba(80,180,230,.9)';
    x.shadowBlur = 26;
    x.drawImage(m.cv, 0, 0, W, H);
    x.restore();
    const Lc = cvs2(W, H), l = Lc.getContext('2d');
    l.drawImage(m.cv, 0, 0, W, H);
    l.globalCompositeOperation = 'source-in';
    const grd = l.createLinearGradient(0, 0, 0, H);
    [[0, '#e9eef2'], [.1, '#a9b39a'], [.17, '#58724a'], [.27, '#4f7f3f'], [.33, '#b9a56e'], [.42, '#c7ae72'],
     [.47, '#3f8a3f'], [.55, '#2e7a3a'], [.62, '#a89a5c'], [.7, '#5f8a45'], [.8, '#6b8e55'], [.86, '#e9eef2'], [1, '#fff']]
      .forEach(([o, cc]) => grd.addColorStop(o, cc));
    l.fillStyle = grd; l.fillRect(0, 0, W, H);
    l.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 2500; i++) {
      l.fillStyle = `hsla(${30 + Math.random() * 90},35%,${25 + Math.random() * 30}%,.12)`;
      l.beginPath(); l.arc(Math.random() * W, Math.random() * H, 4 + Math.random() * 26, 0, 6.3); l.fill();
    }
    l.fillStyle = 'rgba(240,245,250,.93)';
    l.beginPath(); l.ellipse(.383 * W, .115 * H, .05 * W, .075 * H, .2, 0, 6.3); l.fill();
    x.drawImage(Lc, 0, 0);
    const ig = x.createLinearGradient(0, 0, 0, H * .06);
    ig.addColorStop(0, 'rgba(240,248,255,.95)'); ig.addColorStop(1, 'rgba(240,248,255,0)');
    x.fillStyle = ig; x.fillRect(0, 0, W, H * .06);
    const jg = x.createLinearGradient(0, H * .92, 0, H);
    jg.addColorStop(0, 'rgba(240,248,255,0)'); jg.addColorStop(1, 'rgba(240,248,255,.95)');
    x.fillStyle = jg; x.fillRect(0, H * .92, W, H * .08);
    return new THREE.CanvasTexture(c);
  };

  {
    const TL = new THREE.TextureLoader();
    TL.setCrossOrigin('anonymous');
    let ready = false;
    const R3 = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r128/examples/textures/planets/';
    const TH = 'https://threejs.org/examples/textures/planets/';
    const TG = 'https://cdn.jsdelivr.net/npm/three-globe/example/img/';
    const TU = 'https://unpkg.com/three-globe/example/img/';
    const tryLoad = us => us.reduce((p, u) => p.catch(() => new Promise((ok, no) => {
      const t = setTimeout(no, 6000);
      TL.load(u, x => { clearTimeout(t); ok(x); }, undefined, () => { clearTimeout(t); no(); });
    })), Promise.reject());
    const VS = 'varying vec3 vN;varying vec2 vU;void main(){vN=normalize(position);vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
    const uS = earth.material.uniforms.uS;
    const apply = (day, night, cl, t) => {
      day.anisotropy = 8;
      cl.wrapS = THREE.RepeatWrapping;
      if (ready) {
        const u = earth.material.uniforms;
        u.D.value = day; u.N.value = night; u.T.value = t || day; u.uHT.value = t ? 1 : 0;
        clouds.material.uniforms.C.value = cl;
        return;
      }
      ready = true;
      earth.material = new THREE.ShaderMaterial({
        uniforms: {
          uS, uCam: { value: new THREE.Vector3(0, 0, 3) }, D: { value: day }, N: { value: night },
          T: { value: t || day }, uHT: { value: t ? 1 : 0 }
        },
        vertexShader: VS,
        fragmentShader: 'uniform vec3 uS,uCam;uniform sampler2D D,N,T;uniform float uHT;varying vec3 vN;varying vec2 vU;void main(){vec3 d=texture2D(D,vU).rgb,n=texture2D(N,vU).rgb;vec3 nn=normalize(vN);float k=dot(nn,uS);float w=smoothstep(.02,.16,d.b-max(d.r,d.g));' +
          'if(uHT>.5){float e=1./1024.;float h1=texture2D(T,vU-vec2(e,0.)).r,h2=texture2D(T,vU+vec2(e,0.)).r,h3=texture2D(T,vU+vec2(0.,e)).r,h4=texture2D(T,vU-vec2(0.,e)).r;d*=clamp(1.+8.*((h2-h1)+(h4-h3))*.5,.6,1.5);}' +
          'vec3 lit=d*(.32+.9*smoothstep(-.1,.7,k));vec3 V=normalize(uCam-nn);float sp=pow(max(dot(reflect(-uS,nn),V),0.),36.)*w*.9;lit+=vec3(.9,.95,1.)*sp*step(0.,k);vec3 nt=d*.05+n*1.5;gl_FragColor=vec4(mix(nt,lit,smoothstep(-.14,.16,k)),1.);}'
      });
      clouds = new THREE.Mesh(new THREE.SphereGeometry(1.012, 64, 64), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uS, C: { value: cl }, T: { value: 0 } },
        vertexShader: VS,
        fragmentShader: 'uniform vec3 uS;uniform sampler2D C;uniform float T;varying vec3 vN;varying vec2 vU;void main(){vec4 c=texture2D(C,vU+vec2(T,0.));float a=c.a*smoothstep(.25,.9,c.r);float k=dot(normalize(vN),uS);gl_FragColor=vec4(vec3(1.),a*.75*(.12+.88*smoothstep(-.1,.4,k)));}'
      }));
      g.add(clouds);
      window.realEarth = true;
      g.children.forEach(o => { if (o.name == 'dots') o.visible = false; });
    };
    window.landP.then(m => { if (m && !ready) apply(procDay(m), procNight(m), procClouds()); })
      .catch(e => console.log('generated earth failed', e));
    tryLoad([R3 + 'earth_atmos_2048.jpg', TG + 'earth-blue-marble.jpg', TU + 'earth-blue-marble.jpg', TH + 'earth_atmos_2048.jpg'])
      .then(day => Promise.all([
        tryLoad([R3 + 'earth_lights_2048.png', TG + 'earth-night.jpg', TU + 'earth-night.jpg'])
          .catch(() => window.landP.then(m => m && procNight(m))),
        tryLoad([R3 + 'earth_clouds_1024.png', TH + 'earth_clouds_1024.png']).catch(() => procClouds()),
        tryLoad([TG + 'earth-topology.png', TU + 'earth-topology.png']).catch(() => null)
      ]).then(([n, c, t]) => { if (n) apply(day, n, c, t); }))
      .catch(e => console.log('photo textures not loaded', e));
  }

  // tap effects
  const fx = [];
  function burst(i) {
    const p = dots[i].position.clone(), n = p.clone().normalize();
    for (let k = 0; k < 3; k++) {
      const rg = new THREE.Mesh(new THREE.RingGeometry(.03, .04, 48), new THREE.MeshBasicMaterial({
        color: 0x4fd1e8, transparent: true, side: THREE.DoubleSide, depthWrite: false
      }));
      rg.position.copy(p);
      rg.lookAt(p.clone().multiplyScalar(2));
      g.add(rg);
      fx.push({ m: rg, t: -k * .25, type: 'r' });
    }
    const N = 60, pos = new Float32Array(N * 3), vel = [];
    for (let k = 0; k < N; k++) {
      pos.set([p.x, p.y, p.z], k * 3);
      vel.push(new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5)
        .multiplyScalar(.5).add(n.clone().multiplyScalar(.8)));
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pm = new THREE.Points(gg, new THREE.PointsMaterial({
      color: 0xffe08a, size: .025, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    g.add(pm);
    fx.push({ m: pm, t: 0, type: 'p', vel, pos });
  }
  const cd = document.createElement('div');
  cd.className = 'gcard';
  el.appendChild(cd);
  let sel = -1, tg = null, zt = 3.3, idle = 0, dr = null;
  const close = () => { cd.style.display = 'none'; sel = -1; tg = null; zt = 3.3; };
  function card(i) {
    const c = C[i], u = new Date(), h = u.getUTCHours() + u.getUTCMinutes() / 60;
    const on = h >= c[3] && h < c[4];
    let tm = '';
    try { tm = u.toLocaleTimeString('en-IN', { timeZone: c[7], hour: '2-digit', minute: '2-digit' }); } catch (e) { /* ignore */ }
    cd.innerHTML = `<b>${c[0]}</b> <span class="${on ? 'up' : 'dn'}">${on ? '\u25cf OPEN' : '\u25cb CLOSED'}</span>
      <div class="mut" style="margin:4px 0 8px">${c[6]} \u00b7 local time ${tm}</div>
      <button class="btn" id="gc">\ud83d\udcc8 Chart kholo</button>
      <button class="btn" id="gx" style="background:#16304f;color:#e6edf7;box-shadow:none">\u2715</button>`;
    cd.style.display = 'block';
    $('gc').onclick = () => { chart(c[5]); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    $('gx').onclick = close;
  }
  function select(i) {
    sel = i;
    const p = dots[i].position, r = Math.hypot(p.x, p.z);
    tg = { y: Math.atan2(-p.x, p.z), x: Math.atan2(p.y, r) };
    zt = 2.5;
    burst(i);
    card(i);
  }
  const cvs = R.domElement, rc = new THREE.Raycaster(), mp = new THREE.Vector2();
  cvs.style.touchAction = 'none';
  cvs.addEventListener('pointerdown', e => { dr = { x: e.clientX, y: e.clientY, m: false }; cvs.setPointerCapture(e.pointerId); });
  cvs.addEventListener('pointermove', e => {
    if (!dr) return;
    const dx = e.clientX - dr.x, dy = e.clientY - dr.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) dr.m = true;
    if (dr.m) {
      g.rotation.y += dx * .006;
      g.rotation.x = Math.max(-1.2, Math.min(1.2, g.rotation.x + dy * .004));
      dr.x = e.clientX; dr.y = e.clientY;
      tg = null; idle = 180;
    }
  });
  cvs.addEventListener('pointerup', e => {
    if (dr && !dr.m) {
      const b = cvs.getBoundingClientRect();
      mp.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1);
      rc.setFromCamera(mp, cam);
      const h = rc.intersectObjects([earth, ...hits]);
      if (h.length && h[0].object.userData.i !== undefined) select(h[0].object.userData.i);
      else if (sel >= 0) close();
    }
    dr = null;
  });
  cvs.addEventListener('wheel', e => { e.preventDefault(); zt = Math.max(2.1, Math.min(5, zt + e.deltaY * .002)); }, { passive: false });
  const fit = () => {
    const w = el.clientWidth, h = el.clientHeight;
    R.setSize(w, h);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  addEventListener('resize', fit);
  fit();
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const wr = d => Math.atan2(Math.sin(d), Math.cos(d));
  let tt = 0;
  (function loop() {
    tt += .016;
    if (tg) {
      g.rotation.y += wr(tg.y - g.rotation.y) * .07;
      g.rotation.x += (tg.x - g.rotation.x) * .07;
    } else if (!still && !dr && idle <= 0 && sel < 0) g.rotation.y += .0025;
    if (idle > 0) idle--;
    cam.position.z += (zt - cam.position.z) * .08;
    const d = new Date(), u = d.getUTCHours() + d.getUTCMinutes() / 60;
    dots.forEach((m, i) => {
      const on = u >= C[i][3] && u < C[i][4];
      m.material.color.set(on ? 0x3ddc97 : 0xe6edf7);
      rings[i].visible = on;
      const k = (tt * .6 + i * .3) % 1;
      rings[i].scale.setScalar(1 + k * 2.2);
      rings[i].material.opacity = 1 - k;
      m.scale.setScalar(i == sel ? 1.6 + Math.sin(tt * 6) * .3 : 1);
      labs[i].visible = m.getWorldPosition(tv).dot(tv2.copy(cam.position).sub(tv)) > .05;
    });
    pulses.forEach(p => { p.t = (p.t + .004) % 1; p.m.position.copy(p.cv.getPoint(p.t)); });
    for (let i = fx.length - 1; i >= 0; i--) {
      const e = fx[i];
      e.t += .016;
      if (e.t < 0) continue;
      if (e.type == 'r') {
        const k = e.t / 1.4;
        e.m.scale.setScalar(1 + k * 9);
        e.m.material.opacity = Math.max(0, 1 - k);
        if (k >= 1) { g.remove(e.m); fx.splice(i, 1); }
      } else {
        const k = e.t / 1.2;
        for (let j = 0; j < e.vel.length; j++) {
          e.pos[j * 3] += e.vel[j].x * .012;
          e.pos[j * 3 + 1] += e.vel[j].y * .012;
          e.pos[j * 3 + 2] += e.vel[j].z * .012;
        }
        e.m.geometry.attributes.position.needsUpdate = true;
        e.m.material.opacity = Math.max(0, 1 - k);
        if (k >= 1) { g.remove(e.m); fx.splice(i, 1); }
      }
    }
    if (clouds) clouds.material.uniforms.T.value = tt * .004;
    if (earth.material.uniforms.uCam) earth.material.uniforms.uCam.value.copy(g.worldToLocal(tv.copy(cam.position)));
    
    // 3000 points move astronaut feature
    const astronautBtn = document.getElementById('astronautBtn');
    let dailyPoints = 0;
    let astronautShown = false;
    astronautBtn.addEventListener('click', () => {
      dailyPoints += 1000; // simulate 1000 point move per click
      if (Math.abs(dailyPoints) >= 3000 && !astronautShown) {
        showAstronaut();
      }
    });
    
    function showAstronaut() {
      astronautShown = true;
      astronautBtn.innerHTML = '✅ Astronaut landed!';
      astronautBtn.style.color = '#4fd1e8';
      astronautBtn.style.pointerEvents = 'none';
      // Create astronaut visual
      const astronautDiv = document.createElement('div');
      astronautDiv.style.position = 'absolute';
      astronautDiv.style.bottom = '20px';
      astronautDiv.style.left = '50%';
      astronautDiv.style.transform = 'translateX(-50%)';
      astronautDiv.style.background = 'rgba(8,19,36,0.8)';
      astronautDiv.style.padding = '10px 20px';
      astronautDiv.style.borderRadius = '8px';
      astronautDiv.style.color = '#3ddc97';
      astronautDiv.innerHTML = '🚀 Astronaut landed! Market moved 3000pts';
      const globeDiv = document.querySelector('#globe').parentElement;
      if (globeDiv) globeDiv.appendChild(astronautDiv);
    }
    R.render(sc, cam);
    requestAnimationFrame(loop);
  })();
})();
