/* 线上的细饰：细长、等长、略歪的四芒星与小菱形（SVG，压在线上） */
window.__line = () => {
  const W = innerWidth, H = innerHeight, u = W / 1440, y = (x) => H * 0.58 + (x - W / 2) * 0.2493;
  const wake = document.documentElement.dataset.face === 'wake' || new URLSearchParams(location.search).get('face') === 'wake';
  const C = wake ? { w: '#3b3958', r: '#b0668c', g: '#9a7440', i: '#5b76ab' } : { w: '#fffaf8', r: '#ffc4da', g: '#ffe0a8', i: '#cfe0ff' };
  let s = `<defs>${Object.entries(C).map(([k, v]) => `<radialGradient id="o${k}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1"><stop offset="0" stop-color="${C.w}"/><stop offset=".22" stop-color="${v}"/><stop offset="1" stop-color="${v}" stop-opacity=".12"/></radialGradient>`).join('')}</defs>`;
  const star = (x, L, rot, k, dy = 0, w = 0.045) => { const p = []; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? w : 1; p.push(`${(Math.cos(a) * r).toFixed(4)},${(Math.sin(a) * r).toFixed(4)}`); } s += `<polygon points="${p}" fill="url(#o${k})" transform="translate(${x * u} ${y(x * u) + dy * u}) rotate(${rot}) scale(${L * u})"/>`; };
  const dia = (x, r, k, fill) => { s += `<path d="M0 ${-r * 1.5}L${r} 0 0 ${r * 1.5} ${-r} 0Z" transform="translate(${x * u} ${y(x * u)}) rotate(14)" fill="${fill ? C[k] : 'none'}" stroke="${C[k]}" stroke-width="1"/>`; };
  star(300, 66, 22, 'g'); star(300, 26, 67, 'w', 0, 0.07);
  star(92, 17, 8, 'i'); star(418, 13, 31, 'r'); star(688, 24, 17, 'r'); star(966, 16, 38, 'g'); star(1312, 48, 25, 'r'); star(1392, 13, 5, 'i');
  star(1120, 34, 20, 'i', -390); star(1236, 13, 40, 'g', -330); star(1010, 10, 12, 'r', -300);
  dia(196, 3, 'i'); dia(214, 1.6, 'i', 1); dia(382, 2.4, 'g', 1); dia(640, 1.8, 'i', 1); dia(920, 2.8, 'r'); dia(1228, 3, 'g'); dia(1246, 1.6, 'g', 1);
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible'); el.innerHTML = s;
  document.querySelector('.home .slash').after(el);
};
