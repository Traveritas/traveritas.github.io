/* 工具星 · 晶体版（2D 画布，24 片风筝形刻面；光照与棱线参数取自 src/scripts/ground.js 的晶体） */
(() => {
  const D = Math.PI / 180, norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t), cl = (x) => Math.max(0, Math.min(1, x));
  const rot = ([x, y, z], a) => { const c = Math.cos(a), s = Math.sin(a), t = 1 - c; [x, y, z] = norm([x, y, z]); return [t*x*x+c, t*x*y-s*z, t*x*z+s*y, t*x*y+s*z, t*y*y+c, t*y*z-s*x, t*x*z-s*y, t*y*z+s*x, t*z*z+c]; };
  const mm = (A, B) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(A[i*3]*B[j] + A[i*3+1]*B[3+j] + A[i*3+2]*B[6+j]); return r; };
  const ap = (m, v) => [0, 3, 6].map((i) => m[i]*v[0] + m[i+1]*v[1] + m[i+2]*v[2]);
  const W = 0.12, V = W / (2 - W), polys = [];
  for (const a of [1, -1]) for (const b of [1, -1]) for (const c of [1, -1]) {
    const v = [V*a, V*b, V*c], x = [a,0,0], y = [0,b,0], z = [0,0,c], xy = [W*a,W*b,0], yz = [0,W*b,W*c], zx = [W*a,0,W*c];
    polys.push([x, xy, v, zx], [y, yz, v, xy], [z, zx, v, yz]);
  }
  const REST = mm(rot([1, 0, 0], 35.264 * D), rot([0, 1, 0], -45 * D));
  const L = norm([-0.48, 0.72, 0.5]), H = norm([-0.48, 0.72, 1.5]);
  const rgb = (c, a = 1) => `rgba(${c.map((x) => Math.round(cl(x) * 255)).join(',')},${a})`;
  window.crystalStar = (cv, { day = false, size = 48, r = 23, ring = false, live = true } = {}) => {
    const dpr = Math.max(2, devicePixelRatio || 1), g = cv.getContext('2d');
    cv.width = cv.height = size * dpr; cv.style.width = cv.style.height = size + 'px';
    const u = size / 48;
    function draw(M) {
      g.setTransform(dpr, 0, 0, dpr, size / 2 * dpr, size / 2 * dpr); g.clearRect(-size, -size, size * 2, size * 2);
      const h = g.createRadialGradient(0, 0, 0, 0, 0, size / 2), hc = day ? '236,239,250' : '7,10,19';
      h.addColorStop(0, `rgba(${hc},${day ? 0.6 : 0.7})`); h.addColorStop(0.5, `rgba(${hc},${day ? 0.28 : 0.4})`); h.addColorStop(1, `rgba(${hc},0)`);
      g.fillStyle = h; g.beginPath(); g.arc(0, 0, size / 2, 0, 7); g.fill();
      if (ring) { g.strokeStyle = day ? 'rgba(84,84,124,.34)' : 'rgba(206,202,232,.24)'; g.lineWidth = 0.8 * u; g.beginPath(); g.arc(0, 0, size / 2 - u, 0, 7); g.stroke(); }
      const F = polys.map((p) => {
        const q = p.map((v) => ap(M, v)), a = q[1].map((x, i) => x - q[0][i]), b = q[3].map((x, i) => x - q[0][i]);
        let n = norm([a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]); const c = [0, 1, 2].map((i) => (q[0][i] + q[1][i] + q[2][i] + q[3][i]) / 4);
        if (dot(n, c) < 0) n = n.map((x) => -x);
        return { q, n, z: q[0][2] };
      }).filter((f) => f.n[2] > 1e-3).sort((a, b) => a.z - b.z); // 按整支的尖排前后
      for (const { q, n } of F) {
        const front = n[2] > 0, lam = dot(n, L), fr = Math.pow(1 - Math.abs(n[2]), 2.1), sp = Math.pow(Math.max(dot(n, H), 0), 14);
        const k = cl(0.5 + 0.5 * lam);
        let c0, c1, e;
        if (day) { c0 = mix([0.27, 0.28, 0.48], [0.90, 0.90, 1], k * k * k); c1 = mix(c0, [0.50, 0.47, 0.72], 0.5); e = mix([0.22, 0.22, 0.40], [0.46, 0.45, 0.66], cl(lam)); }
        else { c0 = mix([0.17, 0.17, 0.33], [0.80, 0.77, 0.95], k * k); c1 = mix(c0, [0.44, 0.40, 0.68], 0.5); e = mix([0.46, 0.45, 0.66], [1, 0.98, 1], cl(0.24 + 0.7 * lam + 0.45 * fr)); }
        c0 = c0.map((x) => x + sp * 0.3);
        const P = q.map((v) => [v[0] * r * u, -v[1] * r * u]), gr = g.createLinearGradient(...P[2], ...P[0]);
        const al = 1; gr.addColorStop(0, rgb(c1, al)); gr.addColorStop(1, rgb(c0, al));
        g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fillStyle = gr; g.fill();
        if (front) { g.strokeStyle = rgb(e, day ? 0.8 : 0.7); g.lineWidth = 0.55 * Math.sqrt(u); g.lineJoin = 'round'; g.beginPath(); g.moveTo(...P[1]); g.lineTo(...P[0]); g.lineTo(...P[3]); g.stroke(); }
      }
    }
    // 转动：两根轴叠成一条曲线，先快后慢，落地正好回到自身对称位；平时不动
    let t0 = 0, raf = 0, th = [90, 180];
    const step = (now) => {
      const t = Math.min(1, (now - t0) / 1300), s = 1 - Math.pow(1 - t, 4);
      draw(mm(mm(REST, rot([0, 1, 0], th[0] * s * D)), rot([1, 0, 0], th[1] * s * D)));
      if (t < 1) raf = requestAnimationFrame(step); else { raf = 0; draw(REST); }
    };
    const spin = () => { if (raf || matchMedia('(prefers-reduced-motion: reduce)').matches) return; th = Math.random() < 0.5 ? [90, 180] : [-180, 90]; t0 = performance.now(); raf = requestAnimationFrame(step); };
    draw(REST);
    if (live) { const b = cv.closest('button') || cv; b.addEventListener('pointerenter', spin); b.addEventListener('click', spin); }
    return { spin };
  };
})();
