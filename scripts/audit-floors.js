// Page expression for scripts/shot.mjs (SHOT_EVAL): audits visible structure floors against the terrain.
// Usage: SHOT_EVAL="$(cat scripts/audit-floors.js)" node scripts/shot.mjs "http://localhost:5179/?autotest=0.1" out.png
// Reports square meters per model: fight = floor coplanar with the terrain (flicker), poke = terrain sticking
// through a floor (samples are offset from round numbers, where plank gaps usually are), grassInside = grass that is the walkable floor under a roof, noCol = floor the player
// would sink into (a collision surface above it just means a hidden lower layer),
// overlap = two upward faces of the model itself, with different colors, less than 5 mm apart (flicker).
(() => {
  const { terrain: T, locations: L, collision: C, scene } = window.__game;
  const V = scene.position.constructor, S = 0.5, out = {};
  const a = new V(), b = new V(), c = new V(), e1 = new V(), e2 = new V(), n = new V(), up = new V(0, 1, 0), p = new V();
  for (const st of L.structures) {
    const name = st.root.name.replace(/^.*\//, '') + '@' + st.root.position.x.toFixed(0) + ',' + st.root.position.z.toFixed(0);
    const r = { fight: 0, poke: 0, noCol: 0, grassInside: 0, overlap: 0 }, at = {}, layers = new Map();
    const seen = { fight: new Set(), poke: new Set(), noCol: new Set(), overlap: new Set() };
    st.root.updateMatrixWorld(true);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    st.root.traverse((o) => {
      if (!o.isMesh) return;
      for (let q = o; q; q = q.parent) if (/^COL_/.test(q.name)) return;
      if (o.userData.hull) return;
      const flip = o.matrixWorld.determinant() < 0 ? -1 : 1;
      const K = o.geometry.attributes.color, mc = o.material?.color;
      const P = o.geometry.attributes.position, I = o.geometry.index, N = I ? I.count : P.count;
      for (let i = 0; i + 2 < N; i += 3) {
        const g = (k) => (I ? I.getX(i + k) : i + k);
        a.fromBufferAttribute(P, g(0)).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, g(1)).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, g(2)).applyMatrix4(o.matrixWorld);
        for (const v of [a, b, c]) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); }
        n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a));
        const len = n.length(); if (len < 0.02 || (n.y * flip) / len < 0.9) continue; // only faces seen from above
        const D = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(D) < 1e-9) continue;
        for (let x = Math.ceil((Math.min(a.x, b.x, c.x) - 0.17) / S) * S + 0.17; x <= Math.max(a.x, b.x, c.x); x += S)
          for (let z = Math.ceil((Math.min(a.z, b.z, c.z) - 0.23) / S) * S + 0.23; z <= Math.max(a.z, b.z, c.z); z += S) {
            const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / D, v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / D;
            if (u < 0 || v < 0 || u + v > 1) continue;
            const y = u * a.y + v * b.y + (1 - u - v) * c.y, d = y - T.heightAt(x, z), k = x.toFixed(2) + ',' + z.toFixed(2);
            if (u > 0.002 && v > 0.002 && u + v < 0.998) {
              const q = g(0), col = [0, 1, 2].map((e) => (K ? K.getComponent(q, e) : 1) * (mc ? mc.toArray()[e] : 1));
              const L0 = layers.get(k) || layers.set(k, []).get(k);
              for (const w of L0) if (Math.abs(w.y - y) < 0.005 && Math.hypot(w.col[0] - col[0], w.col[1] - col[1], w.col[2] - col[2]) > 0.02 && !seen.overlap.has(k)) {
                seen.overlap.add(k); if ((at.overlap ||= []).length < 6) at.overlap.push([x, +y.toFixed(3), z, +Math.abs(w.y - y).toFixed(4), o.name]);
              }
              L0.push({ y, col });
            }
            const hit = (t) => { seen[t].add(k); (at[t] ||= []).length < 4 && at[t].push([x, +y.toFixed(2), z, +d.toFixed(2)]); };
            if (Math.abs(d) < 0.04) hit('fight'); else if (d < 0 && d > -0.5) hit('poke');
            if (d > 0 && d < 0.5 && y - C.floorAt(x, z, y + 0.3) > 0.12) hit('noCol');
          }
      }
    });
    for (const t of Object.keys(seen)) r[t] = +(seen[t].size * S * S).toFixed(1);
    for (let x = Math.ceil(x0); x <= x1; x++) for (let z = Math.ceil(z0); z <= z1; z++) {
      if (T.surfaceAt(x, z) !== 'grass' || T.isCovered(x, z)) continue; // covered: no blade grows there
      const h = T.heightAt(x, z);
      if (C.floorAt(x, z, h + 0.4) > h - 0.05) continue;
      if (C.raycast(p.set(x, h + 0.6, z), up, 25) < 25) { r.grassInside++; (at.grass ||= []).length < 4 && at.grass.push([x, +h.toFixed(2), z]); }
    }
    out[name] = { ...r, at };
  }
  return JSON.stringify(out);
})()
