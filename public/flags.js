// Shared flag renderer (same drawing code as the game) for the Host Control Panel
window.ACRFlags = (() => {
// ================= FLAGS (vector, drawn on canvas) =================
function star(c, cx, cy, r, rot = -Math.PI / 2, color = '#000', points = 5) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 ? r * 0.382 : r;
    const a = rot + i * Math.PI / points;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    i ? c.lineTo(x, y) : c.moveTo(x, y);
  }
  c.closePath(); c.fillStyle = color; c.fill();
}
// parameterized flag templates (stripes given as fractions of height/width)
function hBands(c, x, y, w, h, bands) { let yy = y; for (const [col, f] of bands) { c.fillStyle = col; c.fillRect(x, yy, w, h * f + 0.6); yy += h * f; } }
function vBands(c, x, y, w, h, bands) { let xx = x; for (const [col, f] of bands) { c.fillStyle = col; c.fillRect(xx, y, w * f + 0.6, h); xx += w * f; } }
function poly(c, pts, col) { c.beginPath(); pts.forEach(([px, py], i) => i ? c.lineTo(px, py) : c.moveTo(px, py)); c.closePath(); c.fillStyle = col; c.fill(); }
function disc(c, cx, cy, r, col) { c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fillStyle = col; c.fill(); }
function crescent(c, cx, cy, r, dx, col) { // crescent opening to the right
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2, false); c.arc(cx + dx, cy, r * 0.8, 0, Math.PI * 2, true); c.fillStyle = col; c.fill('evenodd');
}
function hoistTriangle(c, x, y, w, h, reach, col) { poly(c, [[x, y], [x + w * reach, y + h / 2], [x, y + h]], col); }
const T3 = 1 / 3;
const drawFlag = (() => {
  const cache = new Map();
  return function (c, code, x, y, w, h) {
    const key = code + '|' + Math.round(w) + 'x' + Math.round(h);
    let cv = cache.get(key);
    if (!cv) { cv = document.createElement('canvas'); cv.width = Math.ceil(w) + 2; cv.height = Math.ceil(h) + 2; paintFlag(cv.getContext('2d'), code, 1, 1, w, h); cache.set(key, cv); }
    c.drawImage(cv, x - 1, y - 1);
  };
})();
function paintFlag(c, code, x, y, w, h) {
  c.save();
  c.beginPath(); c.roundRect(x, y, w, h, Math.min(6, h * 0.12)); c.clip();
  const cx = x + w / 2, cy = y + h / 2;
  const h3 = (a, b, d) => hBands(c, x, y, w, h, [[a, T3], [b, T3], [d, T3]]);
  const v3 = (a, b, d) => vBands(c, x, y, w, h, [[a, T3], [b, T3], [d, T3]]);
  switch (code) {
    // ---- default 12 ----
    case 'CM': v3('#007A5E', '#CE1126', '#FCD116'); star(c, cx, cy, h * 0.27, -Math.PI / 2, '#FCD116'); break;
    case 'NG': v3('#008751', '#FFFFFF', '#008751'); break;
    case 'TD': v3('#002664', '#FECB00', '#C60C30'); break;
    case 'CF':
      hBands(c, x, y, w, h, [['#003082', .25], ['#FFFFFF', .25], ['#289728', .25], ['#FFCE00', .25]]);
      c.fillStyle = '#D21034'; c.fillRect(cx - w * 0.085, y, w * 0.17, h);
      star(c, x + w * 0.2, y + h * 0.125, h * 0.11, -Math.PI / 2, '#FFCE00'); break;
    case 'CG':
      poly(c, [[x, y], [x + w, y], [x, y + h]], '#009543');
      poly(c, [[x + w, y], [x + w, y + h], [x, y + h]], '#DC241F');
      c.save(); c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + w, y); c.lineWidth = h * 0.42; c.strokeStyle = '#FBDE4A'; c.stroke(); c.restore(); break;
    case 'GA': h3('#009E60', '#FCD116', '#3A75C4'); break;
    case 'GQ': h3('#3E9A00', '#FFFFFF', '#E32118'); hoistTriangle(c, x, y, w, h, 0.26, '#0073CE');
      c.fillStyle = '#9C7A3C'; c.fillRect(cx - w * 0.05, cy - h * 0.12, w * 0.1, h * 0.24); disc(c, cx, cy - h * 0.15, h * 0.07, '#2E8B2E'); break;
    case 'CD': c.fillStyle = '#007FFF'; c.fillRect(x, y, w, h);
      c.save(); c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + w, y); c.lineWidth = h * 0.36; c.strokeStyle = '#F7D618'; c.stroke();
      c.lineWidth = h * 0.24; c.strokeStyle = '#CE1021'; c.stroke(); c.restore();
      star(c, x + w * 0.17, y + h * 0.27, h * 0.2, -Math.PI / 2, '#F7D618'); break;
    case 'BJ': c.fillStyle = '#008751'; c.fillRect(x, y, w * 0.4, h); c.fillStyle = '#FCD116'; c.fillRect(x + w * 0.4, y, w * 0.6, h / 2); c.fillStyle = '#E8112D'; c.fillRect(x + w * 0.4, y + h / 2, w * 0.6, h / 2); break;
    case 'TG':
      for (let i = 0; i < 5; i++) { c.fillStyle = i % 2 ? '#FFCE00' : '#006A4E'; c.fillRect(x, y + h * i / 5, w, h / 5 + 0.5); }
      c.fillStyle = '#D21034'; c.fillRect(x, y, w * 0.4, h * 0.6);
      star(c, x + w * 0.2, y + h * 0.3, h * 0.2, -Math.PI / 2, '#FFFFFF'); break;
    case 'GH': h3('#CE1126', '#FCD116', '#006B3F'); star(c, cx, cy, h * 0.27, -Math.PI / 2, '#000'); break;
    case 'CI': v3('#F77F00', '#FFFFFF', '#009E60'); break;
    // ---- the other 42 ----
    case 'DZ': c.fillStyle = '#006233'; c.fillRect(x, y, w / 2, h); c.fillStyle = '#FFF'; c.fillRect(x + w / 2, y, w / 2, h);
      crescent(c, cx - h * 0.03, cy, h * 0.31, h * 0.11, '#D21034'); star(c, cx + h * 0.13, cy, h * 0.15, 0, '#D21034'); break;
    case 'AO': c.fillStyle = '#CC092F'; c.fillRect(x, y, w, h / 2); c.fillStyle = '#000000'; c.fillRect(x, y + h / 2, w, h / 2);
      c.strokeStyle = '#FFCB00'; c.lineWidth = Math.max(1.5, h * 0.07); c.beginPath(); c.arc(cx + w * 0.02, cy - h * 0.04, h * 0.2, Math.PI * 0.15, Math.PI * 1.25); c.stroke();
      star(c, cx, cy + h * 0.02, h * 0.13, -Math.PI / 2, '#FFCB00'); break;
    case 'BW': hBands(c, x, y, w, h, [['#75AADB', .375], ['#FFFFFF', .083], ['#000000', .084], ['#FFFFFF', .083], ['#75AADB', .375]]); break;
    case 'BF': c.fillStyle = '#EF2B2D'; c.fillRect(x, y, w, h / 2); c.fillStyle = '#009E49'; c.fillRect(x, y + h / 2, w, h / 2); star(c, cx, cy, h * 0.24, -Math.PI / 2, '#FCD116'); break;
    case 'BI': c.fillStyle = '#CE1126'; c.fillRect(x, y, w, h);
      poly(c, [[x, cy], [cx, y], [x + w, cy], [cx, y + h]], '#1EB53A');
      c.strokeStyle = '#FFFFFF'; c.lineWidth = h * 0.13; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y + h); c.moveTo(x + w, y); c.lineTo(x, y + h); c.stroke();
      disc(c, cx, cy, h * 0.27, '#FFFFFF');
      star(c, cx, cy - h * 0.1, h * 0.08, -Math.PI / 2, '#CE1126'); star(c, cx - w * 0.07, cy + h * 0.07, h * 0.08, -Math.PI / 2, '#CE1126'); star(c, cx + w * 0.07, cy + h * 0.07, h * 0.08, -Math.PI / 2, '#CE1126'); break;
    case 'CV': hBands(c, x, y, w, h, [['#003893', .5], ['#FFFFFF', .125], ['#CF2027', .125], ['#FFFFFF', .125], ['#003893', .125]]);
      for (let i = 0; i < 10; i++) { const a = Math.PI * 0.35 + (i / 9) * Math.PI * 1.3; star(c, x + w * 0.375 + Math.cos(a) * h * 0.27, y + h * 0.625 + Math.sin(a) * h * 0.27, h * 0.05, -Math.PI / 2, '#F7D116'); } break;
    case 'KM': hBands(c, x, y, w, h, [['#FFC61E', .25], ['#FFFFFF', .25], ['#CE1126', .25], ['#3A75C4', .25]]);
      hoistTriangle(c, x, y, w, h, 0.5, '#3D8E33');
      c.beginPath(); c.arc(x + w * 0.2, cy, h * 0.27, 0, Math.PI * 2, false); c.arc(x + w * 0.27, cy, h * 0.22, 0, Math.PI * 2, true); c.fillStyle = '#FFF'; c.fill('evenodd');
      for (let i = 0; i < 4; i++) star(c, x + w * 0.21, y + h * (0.3 + i * 0.135), h * 0.045, -Math.PI / 2, '#FFF'); break;
    case 'DJ': c.fillStyle = '#6AB2E7'; c.fillRect(x, y, w, h / 2); c.fillStyle = '#12AD2B'; c.fillRect(x, y + h / 2, w, h / 2);
      hoistTriangle(c, x, y, w, h, 0.5, '#FFFFFF'); star(c, x + w * 0.17, cy, h * 0.17, -Math.PI / 2, '#D7141A'); break;
    case 'EG': h3('#CE1126', '#FFFFFF', '#000000');
      c.fillStyle = '#C09300'; c.beginPath(); c.moveTo(cx, cy - h * 0.12); c.lineTo(cx + w * 0.06, cy + h * 0.02); c.lineTo(cx + w * 0.03, cy + h * 0.1); c.lineTo(cx - w * 0.03, cy + h * 0.1); c.lineTo(cx - w * 0.06, cy + h * 0.02); c.closePath(); c.fill();
      c.fillRect(cx - w * 0.012, cy - h * 0.13, w * 0.024, h * 0.05); break;
    case 'ER': poly(c, [[x, y], [x + w, y], [x + w, cy], [x, y]], '#12AD2B'); poly(c, [[x, y + h], [x + w, y + h], [x + w, cy], [x, y + h]], '#4189DD');
      hoistTriangle(c, x, y, w, h, 1.0, '#EA0437');
      c.strokeStyle = '#FFC726'; c.lineWidth = Math.max(1, h * 0.05); c.beginPath(); c.arc(x + w * 0.3, cy, h * 0.2, 0, Math.PI * 2); c.stroke(); break;
    case 'SZ': hBands(c, x, y, w, h, [['#3E5EB9', .2], ['#FFD900', .067], ['#B10C0C', .466], ['#FFD900', .067], ['#3E5EB9', .2]]);
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.ellipse(cx, cy, w * 0.2, h * 0.17, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#000'; c.fillRect(cx - w * 0.2, cy - h * 0.02, w * 0.4, h * 0.04); break;
    case 'ET': h3('#078930', '#FCDD09', '#DA121A'); disc(c, cx, cy, h * 0.3, '#0F47AF'); star(c, cx, cy, h * 0.25, -Math.PI / 2, '#FCDD09'); break;
    case 'GM': hBands(c, x, y, w, h, [['#CE1126', .3], ['#FFFFFF', .067], ['#0C1C8C', .266], ['#FFFFFF', .067], ['#3A7728', .3]]); break;
    case 'GN': v3('#CE1126', '#FCD116', '#009460'); break;
    case 'GW': c.fillStyle = '#CE1126'; c.fillRect(x, y, w / 3, h); c.fillStyle = '#FCD116'; c.fillRect(x + w / 3, y, w * 2 / 3, h / 2); c.fillStyle = '#009E49'; c.fillRect(x + w / 3, y + h / 2, w * 2 / 3, h / 2);
      star(c, x + w / 6, cy, h * 0.22, -Math.PI / 2, '#000000'); break;
    case 'KE': hBands(c, x, y, w, h, [['#000000', .3], ['#FFFFFF', .05], ['#BB0000', .3], ['#FFFFFF', .05], ['#006600', .3]]);
      c.fillStyle = '#FFF'; c.beginPath(); c.ellipse(cx, cy, w * 0.07, h * 0.34, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#BB0000'; c.beginPath(); c.ellipse(cx, cy, w * 0.045, h * 0.27, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#000'; c.fillRect(cx - w * 0.045, cy - h * 0.08, w * 0.09, h * 0.16);
      c.strokeStyle = '#FFF'; c.lineWidth = Math.max(1, h * 0.04); c.beginPath(); c.moveTo(cx - w * 0.1, cy - h * 0.36); c.lineTo(cx + w * 0.1, cy + h * 0.36); c.moveTo(cx + w * 0.1, cy - h * 0.36); c.lineTo(cx - w * 0.1, cy + h * 0.36); c.stroke(); break;
    case 'LS': h3('#00209F', '#FFFFFF', '#009543');
      c.fillStyle = '#000'; c.beginPath(); c.moveTo(cx - w * 0.1, cy + h * 0.1); c.quadraticCurveTo(cx, cy - h * 0.25, cx + w * 0.1, cy + h * 0.1); c.closePath(); c.fill(); c.fillRect(cx - w * 0.14, cy + h * 0.1, w * 0.28, h * 0.05); break;
    case 'LR': for (let i = 0; i < 11; i++) { c.fillStyle = i % 2 ? '#FFFFFF' : '#BF0A30'; c.fillRect(x, y + h * i / 11, w, h / 11 + 0.5); }
      c.fillStyle = '#002868'; c.fillRect(x, y, w * 0.36, h * 6 / 11); star(c, x + w * 0.18, y + h * 3 / 11, h * 0.17, -Math.PI / 2, '#FFFFFF'); break;
    case 'LY': hBands(c, x, y, w, h, [['#E70013', .25], ['#000000', .5], ['#239E46', .25]]);
      crescent(c, cx - h * 0.03, cy, h * 0.2, h * 0.07, '#FFFFFF'); star(c, cx + h * 0.15, cy, h * 0.1, 0, '#FFFFFF'); break;
    case 'MG': c.fillStyle = '#FFFFFF'; c.fillRect(x, y, w / 3, h); c.fillStyle = '#FC3D32'; c.fillRect(x + w / 3, y, w * 2 / 3, h / 2); c.fillStyle = '#007E3A'; c.fillRect(x + w / 3, y + h / 2, w * 2 / 3, h / 2); break;
    case 'MW': h3('#000000', '#CE1126', '#339E35');
      c.fillStyle = '#CE1126'; c.beginPath(); c.arc(cx, y + h * 0.33, h * 0.2, Math.PI, 0); c.closePath(); c.fill();
      c.strokeStyle = '#CE1126'; c.lineWidth = Math.max(1, h * 0.035);
      for (let i = 0; i < 9; i++) { const a = Math.PI + (i + 0.5) * Math.PI / 9; c.beginPath(); c.moveTo(cx + Math.cos(a) * h * 0.23, y + h * 0.33 + Math.sin(a) * h * 0.23); c.lineTo(cx + Math.cos(a) * h * 0.3, y + h * 0.33 + Math.sin(a) * h * 0.3); c.stroke(); } break;
    case 'ML': v3('#14B53A', '#FCD116', '#CE1126'); break;
    case 'MR': c.fillStyle = '#006233'; c.fillRect(x, y, w, h); c.fillStyle = '#D01C1F'; c.fillRect(x, y, w, h * 0.17); c.fillRect(x, y + h * 0.83, w, h * 0.17);
      c.beginPath(); c.arc(cx, cy + h * 0.05, h * 0.25, Math.PI * 1.1, Math.PI * 1.9, true); c.arc(cx, cy + h * 0.14, h * 0.24, Math.PI * 1.85, Math.PI * 1.15, false); c.closePath(); c.fillStyle = '#FFD700'; c.fill();
      star(c, cx, cy - h * 0.12, h * 0.11, -Math.PI / 2, '#FFD700'); break;
    case 'MU': hBands(c, x, y, w, h, [['#EA2839', .25], ['#1A206D', .25], ['#FFD500', .25], ['#00A551', .25]]); break;
    case 'MA': c.fillStyle = '#C1272D'; c.fillRect(x, y, w, h); {
      const r = h * 0.3; c.beginPath();
      for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 4 * Math.PI / 5; const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; i ? c.lineTo(px, py) : c.moveTo(px, py); }
      c.closePath(); c.strokeStyle = '#006233'; c.lineWidth = Math.max(1.5, h * 0.07); c.lineJoin = 'miter'; c.stroke(); } break;
    case 'MZ': hBands(c, x, y, w, h, [['#009739', .29], ['#FFFFFF', .045], ['#000000', .29], ['#FFFFFF', .045], ['#FCE100', .33]]);
      hoistTriangle(c, x, y, w, h, 0.45, '#D21034'); star(c, x + w * 0.14, cy, h * 0.15, -Math.PI / 2, '#FCE100'); break;
    case 'NA': poly(c, [[x, y], [x + w, y], [x, y + h]], '#003580'); poly(c, [[x + w, y], [x + w, y + h], [x, y + h]], '#009543');
      c.save(); c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + w, y); c.lineWidth = h * 0.42; c.strokeStyle = '#FFFFFF'; c.stroke(); c.lineWidth = h * 0.28; c.strokeStyle = '#D21034'; c.stroke(); c.restore();
      disc(c, x + w * 0.22, y + h * 0.25, h * 0.12, '#FFCE00'); break;
    case 'NE': h3('#E05206', '#FFFFFF', '#0DB02B'); disc(c, cx, cy, h * 0.16, '#E05206'); break;
    case 'RW': hBands(c, x, y, w, h, [['#00A1DE', .5], ['#FAD201', .25], ['#20603D', .25]]);
      disc(c, x + w * 0.76, y + h * 0.25, h * 0.1, '#E5BE01');
      c.strokeStyle = '#E5BE01'; c.lineWidth = Math.max(1, h * 0.025);
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.beginPath(); c.moveTo(x + w * 0.76 + Math.cos(a) * h * 0.12, y + h * 0.25 + Math.sin(a) * h * 0.12); c.lineTo(x + w * 0.76 + Math.cos(a) * h * 0.18, y + h * 0.25 + Math.sin(a) * h * 0.18); c.stroke(); } break;
    case 'ST': hBands(c, x, y, w, h, [['#12AD2B', .28], ['#FFCE00', .44], ['#12AD2B', .28]]); hoistTriangle(c, x, y, w, h, 0.3, '#D21034');
      star(c, x + w * 0.52, cy, h * 0.15, -Math.PI / 2, '#000'); star(c, x + w * 0.76, cy, h * 0.15, -Math.PI / 2, '#000'); break;
    case 'SN': v3('#00853F', '#FDEF42', '#E31B23'); star(c, cx, cy, h * 0.27, -Math.PI / 2, '#00853F'); break;
    case 'SC': poly(c, [[x, y + h], [x, y], [x + w * 0.33, y]], '#003F87'); poly(c, [[x, y + h], [x + w * 0.33, y], [x + w * 0.67, y]], '#FCD856');
      poly(c, [[x, y + h], [x + w * 0.67, y], [x + w, y], [x + w, y + h * 0.33]], '#D62828'); poly(c, [[x, y + h], [x + w, y + h * 0.33], [x + w, y + h * 0.67]], '#FFFFFF'); poly(c, [[x, y + h], [x + w, y + h * 0.67], [x + w, y + h]], '#007A3D'); break;
    case 'SL': h3('#1EB53A', '#FFFFFF', '#0072C6'); break;
    case 'SO': c.fillStyle = '#4189DD'; c.fillRect(x, y, w, h); star(c, cx, cy, h * 0.3, -Math.PI / 2, '#FFFFFF'); break;
    case 'ZA': {
      c.fillStyle = '#DE3831'; c.fillRect(x, y, w, h / 2); c.fillStyle = '#002395'; c.fillRect(x, y + h / 2, w, h / 2);
      poly(c, [[x, y], [x + w * 0.42, cy], [x, y + h], [x + w, y + h], [x + w, y + h * 0.66], [x + w * 0.62, y + h * 0.66], [x + w * 0.62, y + h * 0.34], [x + w, y + h * 0.34], [x + w, y]], '#FFFFFF');
      poly(c, [[x, y + h * 0.12], [x + w * 0.3, cy], [x, y + h * 0.88]], '#FFB612');
      poly(c, [[x, y + h * 0.22], [x + w * 0.22, cy], [x, y + h * 0.78]], '#000000');
      poly(c, [[x, y + h * 0.3], [x + w * 0.16, cy], [x + w * 0.36, y + h * 0.42], [x + w, y + h * 0.42], [x + w, y + h * 0.58], [x + w * 0.36, y + h * 0.58], [x + w * 0.16, cy]], '#007A4D');
      break; }
    case 'SS': hBands(c, x, y, w, h, [['#000000', .28], ['#FFFFFF', .055], ['#DA121A', .33], ['#FFFFFF', .055], ['#078930', .28]]);
      hoistTriangle(c, x, y, w, h, 0.42, '#0F47AF'); star(c, x + w * 0.13, cy, h * 0.17, -Math.PI / 2, '#FCDD09'); break;
    case 'SD': h3('#D21034', '#FFFFFF', '#000000'); hoistTriangle(c, x, y, w, h, 0.34, '#007229'); break;
    case 'TZ': poly(c, [[x, y], [x + w, y], [x, y + h]], '#1EB53A'); poly(c, [[x + w, y], [x + w, y + h], [x, y + h]], '#00A3DD');
      c.save(); c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + w, y); c.lineWidth = h * 0.5; c.strokeStyle = '#FCD116'; c.stroke(); c.lineWidth = h * 0.32; c.strokeStyle = '#000000'; c.stroke(); c.restore(); break;
    case 'TN': c.fillStyle = '#E70013'; c.fillRect(x, y, w, h); disc(c, cx, cy, h * 0.32, '#FFFFFF');
      crescent(c, cx - h * 0.02, cy, h * 0.22, h * 0.08, '#E70013'); star(c, cx + h * 0.1, cy, h * 0.11, 0, '#E70013'); break;
    case 'UG': for (let i = 0; i < 6; i++) { c.fillStyle = ['#000000', '#FCDC04', '#D90000'][i % 3]; c.fillRect(x, y + h * i / 6, w, h / 6 + 0.5); }
      disc(c, cx, cy, h * 0.2, '#FFFFFF'); c.fillStyle = '#555'; c.beginPath(); c.ellipse(cx, cy + h * 0.02, w * 0.04, h * 0.1, 0, 0, Math.PI * 2); c.fill(); break;
    case 'ZM': c.fillStyle = '#198A00'; c.fillRect(x, y, w, h);
      c.fillStyle = '#EF7D00'; c.fillRect(x + w * 0.7, y + h * 0.5, w * 0.1, h * 0.5); c.fillStyle = '#DE2010'; c.fillRect(x + w * 0.8, y + h * 0.5, w * 0.1, h * 0.5); c.fillStyle = '#000000'; c.fillRect(x + w * 0.9, y + h * 0.5, w * 0.1, h * 0.5);
      c.fillStyle = '#EF7D00'; c.beginPath(); c.ellipse(x + w * 0.8, y + h * 0.3, w * 0.1, h * 0.06, 0, 0, Math.PI * 2); c.fill(); break;
    case 'ZW': for (let i = 0; i < 7; i++) { c.fillStyle = ['#319208', '#FFD200', '#DE2010', '#000000', '#DE2010', '#FFD200', '#319208'][i]; c.fillRect(x, y + h * i / 7, w, h / 7 + 0.5); }
      poly(c, [[x, y], [x + w * 0.4, cy], [x, y + h]], '#000000'); poly(c, [[x + w * 0.012, y + h * 0.05], [x + w * 0.37, cy], [x + w * 0.012, y + h * 0.95]], '#FFFFFF');
      star(c, x + w * 0.13, cy, h * 0.2, -Math.PI / 2, '#DE2010'); c.fillStyle = '#F5C518'; c.beginPath(); c.ellipse(x + w * 0.13, cy + h * 0.02, w * 0.03, h * 0.1, 0, 0, Math.PI * 2); c.fill(); break;
    default: c.fillStyle = '#888'; c.fillRect(x, y, w, h);
  }
  c.restore();
  c.save(); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2; c.beginPath(); c.roundRect(x, y, w, h, Math.min(6, h * 0.12)); c.stroke(); c.restore();
}


return { drawFlag };
})();
