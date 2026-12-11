/* W9K Classes – Erweiterung „GLOOP (3D, BETA)“: Darstellung mit three.js (lokal, MIT-Lizenz, vendor/three.module.min.js).
 * ES-Modul; wird von gloop-rt.js beim ersten new GLKamera(...) per import() nachgeladen.
 * Liest in jedem Bild den Zustand der GLOOP-Objekte (WG.gloop.$szene) und zeichnet ihn in die Fenster aller Kameras.
 * Renderer: WebGL 2 (läuft auch auf iPads ohne WebGPU). Beleuchtung im klassischen OpenGL-Stil (Phong, ohne Farbmanagement). */
import * as THREE from './vendor/three.module.min.js';

export function erzeuge(G) {
  const S = G.$szene;
  THREE.ColorManagement.enabled = false;
  const PI = Math.PI;
  // Lichtabschwächung wie im klassischen OpenGL (1/(1 + a·d)): Shader-Baustein von three.js einmalig erweitern.
  // Findet sich die Stelle nicht (andere three.js-Fassung), bleibt setzeAbschwaechung ohne Wirkung.
  const linearAbschwaechung = (() => {
    const C = THREE.ShaderChunk, alt = 'float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );';
    if (!C || typeof C.lights_pars_begin !== 'string') return false;
    if (C.lights_pars_begin.includes('/*w9k-linear*/')) return true;
    if (!C.lights_pars_begin.includes(alt)) return false;
    C.lights_pars_begin = C.lights_pars_begin.replace(alt,
      '/*w9k-linear*/ float distanceFalloff = decayExponent < 0.0 ? 1.0 / ( 1.0 - decayExponent * lightDistance ) : 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );');
    return true;
  })();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0, 0, 0);
  const umgebung = new THREE.AmbientLight(0xffffff, 0.2 * PI); scene.add(umgebung);
  const meshes = new Map();   // GLObjekt → three-Objekt
  const texturen = new Map(); // Dateiname → THREE.Texture
  const gruppen = { achsen: new THREE.AxesHelper(1), gitter: new THREE.GridHelper(2000, 20, 0x888888, 0x444444) };
  gruppen.achsen.scale.setScalar(300); gruppen.achsen.visible = false; gruppen.gitter.visible = false;
  scene.add(gruppen.achsen, gruppen.gitter);
  let bodenMesh = null, himmelMesh = null, szeneV = -1;
  const renderers = new Map(); // GLKamera → {renderer, cam}
  let raf = 0;

  // ---------------------------------------------------------------- Texturen
  function textur(name, kachel) {
    if (!name) return null;
    const key = name + (kachel ? '#k' : '');
    if (texturen.has(key)) return texturen.get(key);
    const b = G.$bild(name);
    let t = null;
    if (b) {
      t = new THREE.Texture(b.img); t.needsUpdate = true; t.anisotropy = 4;
      if (kachel) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    }
    texturen.set(key, t);
    return t;
  }

  // ---------------------------------------------------------------- Geometrien
  function geometrie(o) {
    const g = o.$geo, q = o.$qual;
    let geo;
    switch (g.art) {
      case 'kugel': geo = new THREE.SphereGeometry(g.r, q, Math.max(2, q >> 1)); break;
      case 'quader': geo = g.a !== undefined ? new THREE.BoxGeometry(g.a, g.a, g.a) : new THREE.BoxGeometry(g.lx, g.ly, g.lz); break;
      // Zylinder, Kegel, Kegelstumpf, Prismoid liegen in GLOOP entlang der z-Achse (three.js: y-Achse → um x drehen)
      case 'zylinder': geo = new THREE.CylinderGeometry(g.r, g.r, g.h, q).rotateX(PI / 2); break;
      case 'kegel': geo = new THREE.CylinderGeometry(0, g.r, g.h, q).rotateX(PI / 2); break;
      case 'kegelstumpf': geo = new THREE.CylinderGeometry(g.r2, g.r1, g.h, q).rotateX(PI / 2); break;
      case 'prismoid': geo = new THREE.CylinderGeometry(g.r2, g.r1, g.h, Math.max(3, g.n | 0)).rotateX(PI / 2); if (!o.$glatt) geo = geo.toNonIndexed(), geo.computeVertexNormals(); break;
      case 'torus': geo = new THREE.TorusGeometry(g.r, g.d, Math.max(6, q >> 1), Math.max(8, q)); break;
      case 'tafel': geo = new THREE.PlaneGeometry(g.lx, g.ly); break;
      case 'terrain': {
        const H = o.$hoehen, n = H ? H.n : 2, m = H ? H.m : 2;
        geo = new THREE.PlaneGeometry(g.lx, g.lz, m - 1, n - 1).rotateX(-PI / 2);
        if (H) { const p = geo.attributes.position; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) p.setY(i * m + j, H.d[i][j] * g.ly); geo.computeVertexNormals(); }
        break;
      }
      default: geo = new THREE.BoxGeometry(1, 1, 1);
    }
    return geo;
  }

  // ---------------------------------------------------------------- Tafel-Beschriftung (Canvas-Textur)
  function tafelTextur(o, mesh) {
    const g = o.$geo, px = Math.min(2048, Math.max(64, Math.round(g.lx * 4))), py = Math.min(2048, Math.max(32, Math.round(g.ly * 4)));
    let c = mesh.userData.canvas; if (!c) c = mesh.userData.canvas = document.createElement('canvas');
    c.width = px; c.height = py;
    const ctx = c.getContext('2d'), f = o.$farbe, tf = o.$textFarbe;
    const bild = o.$textur ? G.$bild(o.$textur) : null;
    ctx.fillStyle = `rgb(${f.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(',')})`; ctx.fillRect(0, 0, px, py);
    if (bild) ctx.drawImage(bild.img, 0, 0, px, py);
    if (o.$text) {
      const gr = Math.max(4, o.$textGr * 4 * (px / (g.lx * 4)));
      ctx.fillStyle = `rgb(${tf.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(',')})`;
      ctx.font = `${gr}px "Segoe UI", Helvetica, Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const zeilen = String(o.$text).split('\n');
      zeilen.forEach((z, i) => ctx.fillText(z, px / 2, py / 2 + (i - (zeilen.length - 1) / 2) * gr * 1.2));
    }
    let t = mesh.userData.tex; if (!t) t = mesh.userData.tex = new THREE.CanvasTexture(c); else t.needsUpdate = true;
    return t;
  }

  // ---------------------------------------------------------------- Material
  function material(o, mesh) {
    let m = mesh.material;
    const licht = !(o.$geo.art === 'tafel' && o.$licht === false);
    if (!m || m.userData.licht !== licht) { if (m) m.dispose(); m = mesh.material = licht ? new THREE.MeshPhongMaterial() : new THREE.MeshBasicMaterial(); m.userData.licht = licht; }
    const mt = o.$mat;
    const diff = mt ? mt.diff : o.$farbe;
    if (o.$geo.art === 'tafel') { m.color.setRGB(1, 1, 1); m.map = tafelTextur(o, mesh); m.side = THREE.DoubleSide; }
    else { m.color.setRGB(diff[0], diff[1], diff[2]); m.map = textur(o.$textur, false); }
    if (licht) {
      if (mt) { m.specular.setRGB(mt.spec[0], mt.spec[1], mt.spec[2]); m.shininess = mt.h; }
      else if (o.$glanz) { m.specular.setRGB(o.$glanz[0], o.$glanz[1], o.$glanz[2]); m.shininess = Math.max(1, o.$glanz[3]); }
      else { m.specular.setRGB(0, 0, 0); m.shininess = 30; }
      m.emissive.setRGB(o.$leuchten[0], o.$leuchten[1], o.$leuchten[2]);
      m.flatShading = o.$geo.art === 'prismoid' && !o.$glatt;
    }
    if (o.$geo.art === 'terrain') m.side = o.$unten ? THREE.DoubleSide : THREE.FrontSide;
    m.needsUpdate = true;
  }

  // ---------------------------------------------------------------- Abgleich Zustand → Szene
  function abgleich() {
    // Objekte, die nicht mehr in der Szene sind (loesche, VM zurückgesetzt)
    for (const [o, mesh] of meshes) if (!S.objekte.has(o)) { scene.remove(mesh); if (mesh.geometry) mesh.geometry.dispose(); if (mesh.material) mesh.material.dispose(); meshes.delete(o); }
    let umg = null, lichter = 0;
    for (const o of S.objekte) {
      let mesh = meshes.get(o);
      if (o.$geo && o.$geo.art === 'licht') {
        if (!mesh) { mesh = new THREE.PointLight(0xffffff, PI, 0, 0); mesh.userData.v = -1; meshes.set(o, mesh); scene.add(mesh); }
        if (mesh.userData.v !== o.$v) {
          const L = o.$licht; mesh.userData.v = o.$v;
          mesh.position.set(o.$p[0], o.$p[1], o.$p[2]); mesh.color.setRGB(L.farbe[0], L.farbe[1], L.farbe[2]);
          // Abschwächung a: Helligkeit · 1/(1 + a·d). three.js kennt nur d^-decay – ein negativer Wert für decay schaltet
          // im angepassten Shader-Baustein (linearAbschwaechung) auf die lineare Formel um; 0 = keine Abschwächung.
          mesh.decay = L.abschw > 0 && linearAbschwaechung ? -L.abschw : 0; mesh.intensity = PI;
          mesh.visible = o.$sichtbar;
        }
        if (o.$sichtbar) { lichter++; if (o.$licht.umgebung) umg = o.$licht.umgebung; }
        continue;
      }
      if (!mesh) { mesh = new THREE.Mesh(geometrie(o)); mesh.userData.v = -1; mesh.userData.gv = o.$gv; mesh.userData.o = o; meshes.set(o, mesh); scene.add(mesh); }
      if (mesh.userData.gv !== o.$gv) { mesh.geometry.dispose(); mesh.geometry = geometrie(o); mesh.userData.gv = o.$gv; }
      if (mesh.userData.v !== o.$v) {
        mesh.userData.v = o.$v;
        mesh.position.set(o.$p[0], o.$p[1], o.$p[2]);
        mesh.quaternion.set(o.$q[0], o.$q[1], o.$q[2], o.$q[3]);
        mesh.scale.set(o.$s[0], o.$s[1], o.$s[2]);
        mesh.visible = o.$sichtbar;
        material(o, mesh);
      }
    }
    if (umg) umgebung.color.setRGB(umg[0], umg[1], umg[2]); else umgebung.color.setRGB(1, 1, 1);
    umgebung.intensity = (umg ? 1 : 0.2) * PI;

    // Boden: „endlose“ gekachelte Ebene in y = 0
    const B = S.boden;
    if (B && !bodenMesh) {
      bodenMesh = new THREE.Mesh(new THREE.PlaneGeometry(200000, 200000).rotateX(-PI / 2), new THREE.MeshPhongMaterial({ shininess: 5, specular: 0x000000 }));
      bodenMesh.userData.v = -1; scene.add(bodenMesh);
    }
    if (!B && bodenMesh) { scene.remove(bodenMesh); bodenMesh = null; }
    if (B && bodenMesh && (bodenMesh.userData.v !== B.$v || bodenMesh.userData.b !== B)) {
      bodenMesh.userData.v = B.$v; bodenMesh.userData.b = B;
      const t = textur(B.$textur, true); if (t) t.repeat.set(400, 400); // Kachel 500 × 500
      bodenMesh.material.map = t; bodenMesh.material.color.setRGB(...B.$farbe); bodenMesh.material.needsUpdate = true; bodenMesh.visible = B.$sichtbar;
    }
    // Himmel: Kugel um die Kamera, Textur auf der Innenseite, ohne Licht und Nebel
    const Hm = S.himmel;
    if (Hm && !himmelMesh) {
      himmelMesh = new THREE.Mesh(new THREE.SphereGeometry(90000, 48, 24), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }));
      himmelMesh.scale.x = -1; himmelMesh.renderOrder = -1; himmelMesh.userData.v = -1; scene.add(himmelMesh);
    }
    if (!Hm && himmelMesh) { scene.remove(himmelMesh); himmelMesh = null; }
    if (Hm && himmelMesh && (himmelMesh.userData.v !== Hm.$v || himmelMesh.userData.h !== Hm)) {
      himmelMesh.userData.v = Hm.$v; himmelMesh.userData.h = Hm;
      const t = textur(Hm.$textur, false);
      himmelMesh.material.map = t; himmelMesh.material.color.setRGB(...(t ? Hm.$farbe : [0.45, 0.65, 0.95])); himmelMesh.material.needsUpdate = true; himmelMesh.visible = Hm.$sichtbar;
      himmelMesh.material.side = THREE.BackSide;
    }
    // Nebel
    const N = S.nebel;
    if (N) { if (!scene.fog) scene.fog = new THREE.Fog(); scene.fog.color.setRGB(...N.$farbe); scene.fog.near = N.$von; scene.fog.far = N.$bis; scene.background = scene.fog.color; }
    else { if (scene.fog) scene.fog = null; scene.background = new THREE.Color(0, 0, 0); }
    void lichter; szeneV = S.v;
  }

  // ---------------------------------------------------------------- Zeichnen
  const tmpQ = new THREE.Quaternion();
  function zeichneKamera(k) {
    let r = renderers.get(k);
    if (!k.$canvas || !k.$canvas.isConnected) { if (r) { r.renderer.dispose(); renderers.delete(k); } return; }
    if (!r) {
      let renderer;
      try { renderer = new THREE.WebGLRenderer({ canvas: k.$canvas, antialias: true, preserveDrawingBuffer: true }); }
      catch (e) { k.$canvas.replaceWith(Object.assign(document.createElement('div'), { className: 'gloop-fehler', textContent: 'WebGL ist in diesem Browser nicht verfügbar – GLOOP kann nicht zeichnen.' })); return; }
      renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      r = { renderer, cam: new THREE.PerspectiveCamera(45, 4 / 3, 1, 250000), w: 0, h: 0, bild: -1 };
      renderers.set(k, r);
    }
    const w = Math.max(1, k.$canvas.clientWidth), h = Math.max(1, k.$canvas.clientHeight);
    if (w !== r.w || h !== r.h) { r.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.renderer.setSize(w, h, false); r.cam.aspect = w / h; r.cam.updateProjectionMatrix(); r.w = w; r.h = h; r.bild = -1; }
    if (!k.$an && r.bild === k.$einzelbild) return; // ausgeschaltet: nur bei erstelleEinzelbild() zeichnen
    r.bild = k.$einzelbild;
    const c = r.cam;
    c.position.set(...k.$pos); c.up.set(...k.$oben); c.lookAt(...k.$ziel);
    gruppen.achsen.visible = !!k.$achsen; gruppen.gitter.visible = !!k.$gitter;
    if (himmelMesh) himmelMesh.position.copy(c.position);
    // Tafeln mit Autodrehung/Kamerafixierung zeigen zur Kamera
    for (const [o, mesh] of meshes) if (o.$geo && o.$geo.art === 'tafel' && (o.$auto || o.$fix)) { c.getWorldQuaternion(tmpQ); mesh.quaternion.copy(tmpQ); mesh.userData.v = -1; }
    r.renderer.render(scene, c);
  }
  function bild() {
    raf = 0;
    if (!S.kameras.length) return;
    try { abgleich(); for (const k of S.kameras) zeichneKamera(k); }
    catch (e) { console.error('GLOOP-Darstellung:', e); }
    raf = requestAnimationFrame(bild);
  }

  return {
    THREE,
    wecken() { if (!raf) raf = requestAnimationFrame(bild); },
    reset() {
      for (const [, mesh] of meshes) { scene.remove(mesh); if (mesh.geometry) mesh.geometry.dispose(); if (mesh.material) mesh.material.dispose(); }
      meshes.clear();
      for (const [, r] of renderers) r.renderer.dispose(); renderers.clear();
      if (bodenMesh) { scene.remove(bodenMesh); bodenMesh = null; } if (himmelMesh) { scene.remove(himmelMesh); himmelMesh = null; }
      scene.fog = null; texturen.clear(); szeneV = -1; void szeneV;
    },
    /** Sys.gibObjekt(x, y): Strahl durch den Bildpunkt der ersten Kamera */
    pick(x, y) {
      const k = S.kameras[0], r = k && renderers.get(k); if (!r) return null;
      const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(x / r.w * 2 - 1, -(y / r.h) * 2 + 1), r.cam);
      const treffer = ray.intersectObjects([...meshes.values()].filter(m => m.isMesh && m.visible), false);
      return treffer.length ? treffer[0].object.userData.o || null : null;
    },
  };
}
