// 1. KaTeX Auto-Render (with resilient retry)
function initMath() {
  if (typeof renderMathInElement === 'function') {
    renderMathInElement(document.body, {
      delimiters: [
        { left: '\\[', right: '\\]', display: true },
        { left: '\\(', right: '\\)', display: false }
      ],
      throwOnError: false
    });
  } else {
    setTimeout(initMath, 120);
  }
}
window.addEventListener('DOMContentLoaded', initMath);

// 2. Scroll progress bar & Active TOC highlight
const progressBar = document.getElementById('progress-bar');
const tocLinks = Array.from(document.querySelectorAll('#toc-nav a'));
const sections = tocLinks.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);

function onScroll() {
  const doc = document.documentElement;
  const pct = (doc.scrollTop / (doc.scrollHeight - doc.clientHeight || 1)) * 100;
  progressBar.style.width = Math.min(100, Math.max(0, pct)) + '%';

  let currentId = sections[0]?.id;
  for (const sec of sections) {
    if (sec.getBoundingClientRect().top <= 130) currentId = sec.id;
  }
  tocLinks.forEach(a => {
    a.classList.toggle('active', a.getAttribute('href') === '#' + currentId);
  });
}
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

// Helper: HiDPI canvas setup
function setupCanvas(canvas, logicalH) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(320, rect.width || 800);
  const h = logicalH;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.height = h + 'px';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function drawArrow(ctx, x1, y1, x2, y2, color, width = 2.5, headLen = 9, dashed = false) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;
  const ang = Math.atan2(dy, dx);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  if (dashed) ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - Math.cos(ang) * (headLen * 0.7), y2 - Math.sin(ang) * (headLen * 0.7));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(ang - Math.PI / 6), y2 - headLen * Math.sin(ang - Math.PI / 6));
  ctx.lineTo(x2 - headLen * Math.cos(ang + Math.PI / 6), y2 - headLen * Math.sin(ang + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawRoundRect(ctx, x, y, w, h, r, fill, stroke) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.2; ctx.stroke(); }
  ctx.restore();
}

// =========================================================================
// VIZ 1: Path Collision Crossroads & (2q - 1)e Residual
// =========================================================================
const sliderT = document.getElementById('slider-t');
const sliderE = document.getElementById('slider-e');

function renderCollision() {
  const t = parseFloat(sliderT.value);
  const eMag = parseFloat(sliderE.value);
  document.getElementById('val-t').textContent = t.toFixed(2);
  document.getElementById('val-e').textContent = eMag.toFixed(1);

  const canvas = document.getElementById('canvas-collision');
  const { ctx, w, h } = setupCanvas(canvas, 330);

  const splitX = w * 0.52;
  // Left panel: Forward path collision at x_t
  drawRoundRect(ctx, 8, 8, splitX - 18, h - 16, 10, '#f8fafc', '#e2e8f0');
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('① 前向加噪“多对一碰撞”：固定中间态 s_t = (x_t, t, c)', 22, 32);

  const cx = splitX * 0.48;
  const cy = h * 0.56;

  // As t decreases (closer to clean), x_t reveals endpoint quality -> posterior shifts strongly toward high-reward paths
  const bias = Math.pow(1 - t, 1.15); // 0 at t=1, ~0.82 at t=0.15
  const paths = [
    { label: '高分视频 A (r=0.92)', r: 0.92, ang: -0.58, len: 108, wBase: 0.28 + 0.34 * bias, col: '#059669' },
    { label: '高分视频 B (r=0.78)', r: 0.78, ang: -0.18, len: 96,  wBase: 0.22 + 0.16 * bias, col: '#10b981' },
    { label: '低分视频 C (r=0.26)', r: 0.26, ang:  0.42, len: 92,  wBase: 0.25 - 0.22 * bias, col: '#f87171' },
    { label: '低分视频 D (r=0.12)', r: 0.12, ang:  0.88, len: 100, wBase: 0.25 - 0.28 * bias, col: '#dc2626' }
  ];
  const wSum = paths.reduce((s, p) => s + Math.max(0.03, p.wBase), 0);
  paths.forEach(p => { p.prob = Math.max(0.03, p.wBase) / wSum; });

  // Compute posterior stats
  let q = 0, vFwdX = 0, vFwdY = 0;
  paths.forEach(p => {
    const ux = Math.cos(p.ang) * (p.len / 100);
    const uy = Math.sin(p.ang) * (p.len / 100);
    p.ux = ux; p.uy = uy;
    q += p.prob * p.r;
    vFwdX += p.prob * ux;
    vFwdY += p.prob * uy;
  });
  let gX = 0, gY = 0;
  paths.forEach(p => {
    gX += p.prob * (p.r - q) * (p.ux - vFwdX);
    gY += p.prob * (p.r - q) * (p.uy - vFwdY);
  });
  // Amplify g slightly for clean visual readability while preserving exact scaling
  const scale = 115;

  // Draw incoming dashed noise lines & outgoing u_t arrows passing through x_t
  paths.forEach(p => {
    const thickness = 1.4 + p.prob * 7.5;
    const ex = cx + Math.cos(p.ang) * p.len;
    const ey = cy + Math.sin(p.ang) * p.len;
    const sx = cx - Math.cos(p.ang) * 58;
    const sy = cy - Math.sin(p.ang) * 58;

    ctx.save();
    ctx.strokeStyle = p.col;
    ctx.globalAlpha = 0.22 + p.prob * 0.55;
    ctx.lineWidth = Math.max(1.2, thickness * 0.65);
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(cx, cy); ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.35 + p.prob * 0.65;
    drawArrow(ctx, cx, cy, ex, ey, p.col, thickness, 8);
    ctx.restore();

    ctx.fillStyle = p.col;
    ctx.font = '600 11px sans-serif';
    ctx.fillText(`p=${(p.prob*100).toFixed(0)}%`, ex + 6, ey + 4);
  });

  // Draw crossroads node s_t
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('s_t = (x_t, t, c)', cx - 44, cy + 26);

  // Legend at bottom of left panel
  ctx.fillStyle = '#64748b';
  ctx.font = '11.5px sans-serif';
  ctx.fillText('线宽 = 该轨迹路过 x_t 的后验概率 Q_old(x₀,ε | s_t)', 22, h - 20);

  // Right panel: Force decomposition at s_t
  const rx = splitX + 4;
  const rw = w - rx - 8;
  drawRoundRect(ctx, rx, 8, rw, h - 16, 10, '#ffffff', '#cbd5e1');
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('② 输出空间受力分解：F_NFT = 2g + (2q-1)e', rx + 14, 32);

  const ox = rx + rw * 0.28;
  const oy = h * 0.60;

  // Reference vector directions
  const v2gX = gX * 2 * 320;
  const v2gY = gY * 2 * 320;
  // Consistency gap e points roughly orthogonal/down-right relative to ideal g
  const eVecX = eMag * 78;
  const eVecY = eMag * 56;
  const imb = 2 * q - 1;
  const resX = imb * eVecX;
  const resY = imb * eVecY;
  const netX = v2gX + resX;
  const netY = v2gY + resY;

  // Grid cross
  ctx.save();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(rx + 20, oy); ctx.lineTo(rx + rw - 20, oy);
  ctx.moveTo(ox, 50); ctx.lineTo(ox, h - 26);
  ctx.stroke();
  ctx.restore();

  // Origin v_old
  ctx.beginPath(); ctx.arc(ox, oy, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#1e293b'; ctx.fill();
  ctx.fillStyle = '#334155'; ctx.font = 'bold 11.5px sans-serif';
  ctx.fillText('v_old', ox - 36, oy + 16);

  // Pure 2g arrow (green)
  drawArrow(ctx, ox, oy, ox + v2gX, oy + v2gY, '#059669', 3.2, 10);
  ctx.fillStyle = '#059669'; ctx.font = 'bold 12px sans-serif';
  ctx.fillText('2g (纯 Reward 引导)', ox + v2gX + 8, oy + v2gY - 4);

  // Residual (2q-1)e arrow from tip of 2g (red)
  if (Math.hypot(resX, resY) > 3) {
    drawArrow(ctx, ox + v2gX, oy + v2gY, ox + netX, oy + netY, '#dc2626', 3.0, 9, true);
    ctx.fillStyle = '#dc2626'; ctx.font = 'bold 11.5px sans-serif';
    ctx.fillText('(2q-1)e 残留误差', ox + (v2gX + netX)/2 + 10, oy + (v2gY + netY)/2 + 4);
  }

  // Net NFT force (blue/slate)
  drawArrow(ctx, ox, oy, ox + netX, oy + netY, '#2563eb', 3.5, 10);
  ctx.fillStyle = '#1d4ed8'; ctx.font = 'bold 12px sans-serif';
  ctx.fillText('实际净推力 F_NFT', ox + netX + 8, oy + netY + 14);

  // Update metric pills
  const gNorm = Math.hypot(gX * 2, gY * 2) * 2.2;
  const resNorm = Math.abs(imb) * eMag;
  document.getElementById('m-q').textContent = q.toFixed(2);
  document.getElementById('m-imb').textContent = (imb >= 0 ? '+' : '') + imb.toFixed(2);
  document.getElementById('m-g').textContent = gNorm.toFixed(2);
  document.getElementById('m-res').textContent = resNorm.toFixed(2);
}

sliderT.addEventListener('input', renderCollision);
sliderE.addEventListener('input', renderCollision);

// =========================================================================
// VIZ 2: NFT Restoration Paradox vs ART Alignment
// =========================================================================
let paradoxMode = 'nft-loose';
document.querySelectorAll('#paradox-mode .btn-toggle').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#paradox-mode .btn-toggle').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    paradoxMode = btn.dataset.mode;
    renderParadox();
  });
});

function renderParadox() {
  const canvas = document.getElementById('canvas-paradox');
  const { ctx, w, h } = setupCanvas(canvas, 310);

  const leftW = w * 0.50;
  const rightX = leftW + 14;
  const rightW = w - rightX - 8;

  drawRoundRect(ctx, 8, 8, leftW - 12, h - 16, 10, '#f8fafc', '#e2e8f0');
  drawRoundRect(ctx, rightX, 8, rightW, h - 16, 10, '#ffffff', '#cbd5e1');

  ctx.fillStyle = '#0f172a'; ctx.font = 'bold 13px sans-serif';
  ctx.fillText('各状态 s_t 上的输出空间受力（反向传播前）', 22, 32);
  ctx.fillText('聚合到参数梯度后的净效果（反向传播后）', rightX + 14, 32);

  const states = [
    { x: leftW * 0.25, y: 105, lbl: 's₁ (t=0.8)' },
    { x: leftW * 0.72, y: 105, lbl: 's₂ (t=0.5)' },
    { x: leftW * 0.25, y: 225, lbl: 's₃ (t=0.3)' },
    { x: leftW * 0.72, y: 225, lbl: 's₄ (t=0.1)' }
  ];

  // Heterogeneous angles for NFT vs aligned for ART
  const nftAngles = [-0.85, 1.35, -2.25, 0.55];
  const nftErrAngles = [0.25, 0.50, 0.15, 0.35];

  states.forEach((st, i) => {
    ctx.beginPath(); ctx.arc(st.x, st.y, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b'; ctx.fill();
    ctx.fillStyle = '#475569'; ctx.font = '11px sans-serif';
    ctx.fillText(st.lbl, st.x - 24, st.y + 20);

    if (paradoxMode === 'nft-loose') {
      const a = nftAngles[i];
      drawArrow(ctx, st.x, st.y, st.x + Math.cos(a)*46, st.y + Math.sin(a)*46, '#059669', 2.4, 7);
      const ea = nftErrAngles[i];
      drawArrow(ctx, st.x, st.y, st.x + Math.cos(ea)*44, st.y + Math.sin(ea)*44, '#dc2626', 2.8, 8);
    } else if (paradoxMode === 'nft-tight') {
      const a = nftAngles[i];
      drawArrow(ctx, st.x, st.y, st.x + Math.cos(a)*46, st.y + Math.sin(a)*46, '#059669', 2.2, 7);
      // Consistent small restoration arrow pointing left (toward v_old)
      drawArrow(ctx, st.x, st.y, st.x - 24, st.y + 4, '#d97706', 2.6, 7);
    } else {
      // ART: all states aligned along G(c) (up-right), zero error, tiny adaptive restoration on update 2
      drawArrow(ctx, st.x, st.y, st.x + 54, st.y - 24, '#059669', 3.2, 8);
      drawArrow(ctx, st.x, st.y, st.x - 12, st.y + 5, '#d97706', 1.8, 6, true);
    }
  });

  // Right Panel: Aggregated Bar Comparison
  const bx = rightX + 34;
  const barMaxW = rightW - 110;
  const drawBar = (y, label, val, maxVal, color, note) => {
    ctx.fillStyle = '#334155'; ctx.font = 'bold 12px sans-serif';
    ctx.fillText(label, bx, y - 7);
    drawRoundRect(ctx, bx, y, barMaxW, 24, 6, '#f1f5f9', '#e2e8f0');
    const bw = Math.max(8, (val / maxVal) * barMaxW);
    drawRoundRect(ctx, bx, y, bw, 24, 6, color, null);
    ctx.fillStyle = '#0f172a'; ctx.font = 'bold 12px monospace';
    ctx.fillText(note, bx + bw + 8, y + 16);
  };

  const capEl = document.getElementById('paradox-caption');
  if (paradoxMode === 'nft-loose') {
    drawBar(80,  '纯 Reward 引导参数梯度（杂乱互消）', 18, 100, '#059669', '弱');
    drawBar(145, '残留一致性误差 (2q-1)e 梯度（无约束）', 92, 100, '#dc2626', '失控爆炸!');
    drawBar(210, 'EMA 恢复力梯度（d=0 失效）', 4, 100, '#d97706', '≈ 0');
    ctx.fillStyle = '#dc2626'; ctx.font = 'bold 13px sans-serif';
    ctx.fillText('结果：梯度范数飙升，策略迅速崩塌！', bx, 275);
    capEl.innerHTML = '<strong>NFT 去 EMA / 弱 β：</strong>每个状态单样本引导方向杂乱互相抵消，而 d=0 时恢复弹簧失效，无约束的残留一致性误差 (2q-1)e 主导参数更新，导致训练崩塌。';
  } else if (paradoxMode === 'nft-tight') {
    drawBar(80,  '纯 Reward 引导参数梯度（跨状态抵消）', 17, 100, '#059669', '1.0×');
    drawBar(145, 'EMA 恢复力参数梯度（同向叠加不抵消）', 84, 100, '#d97706', '4.9× (反客为主)');
    drawBar(210, '残留一致性误差 (2q-1)e', 26, 100, '#dc2626', '被压制但仍占噪');
    ctx.fillStyle = '#b45309'; ctx.font = 'bold 13px sans-serif';
    ctx.fillText('结果：训练稳住了，但模型被弹簧锁死，Reward 推不动！', bx, 275);
    capEl.innerHTML = '<strong>NFT 强 EMA / 大 β（论文实测悖论）：</strong>虽然恢复力在单状态输出 RMS 比引导小 <strong>9.4×</strong>，但因为方向高度一致不抵消，汇总到参数梯度后范数反而比引导大 <strong>4.9×</strong>，导致优化速度暴跌甚至停滞。';
  } else {
    drawBar(80,  '共享方向 G(c) 参数梯度（全步同向合力）', 88, 100, '#059669', '强且干净!');
    drawBar(145, '一致性误差 (2q-1)e', 0, 100, '#dc2626', '0（彻底消除）');
    drawBar(210, 'Update 2 自适应恢复力 -d（仅作护栏）', 24, 100, '#d97706', '按需轻拉');
    ctx.fillStyle = '#059669'; ctx.font = 'bold 13px sans-serif';
    ctx.fillText('结果：引导主导推进、恢复只管护栏，效率提升 12×！', bx, 275);
    capEl.innerHTML = '<strong>DiffusionART：</strong>共享的 G(c) 让所有去噪步的梯度同向叠加，彻底消灭一致性误差 e；Update 1 零恢复阻力全力推进，Update 2 按漂移量自适应护航，兼得速度与稳定。';
  }
}

// =========================================================================
// VIZ 3: ART Endpoint Aggregation -> RMS -> ODE Broadcast
// =========================================================================
const sliderSpread = document.getElementById('slider-spread');
document.querySelectorAll('#art-preset .btn-toggle').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#art-preset .btn-toggle').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    sliderSpread.value = btn.dataset.spread;
    renderArtAgg();
  });
});

function renderArtAgg() {
  const spread = parseFloat(sliderSpread.value);
  document.getElementById('val-spread').textContent = spread.toFixed(2);

  const canvas = document.getElementById('canvas-art-agg');
  const { ctx, w, h } = setupCanvas(canvas, 330);

  const p1W = w * 0.36;
  const p2X = p1W + 10;
  const p2W = w * 0.25;
  const p3X = p2X + p2W + 10;
  const p3W = w - p3X - 8;

  // Panel 1: K=4 endpoints in x0 space
  drawRoundRect(ctx, 8, 8, p1W - 12, h - 16, 10, '#f8fafc', '#e2e8f0');
  ctx.fillStyle = '#0f172a'; ctx.font = 'bold 12.5px sans-serif';
  ctx.fillText('① 端点空间：K=4 条视频 x₀⁽ⁱ⁾', 20, 31);

  const mx = p1W * 0.48;
  const my = h * 0.56;

  // Base unit offsets for 4 videos (top-right has higher reward, bottom-left lower)
  const samples = [
    { dx:  0.95, dy: -0.78, R: 0.90, lbl: 'v₁ (高分)' },
    { dx:  0.40, dy: -0.22, R: 0.65, lbl: 'v₂' },
    { dx: -0.45, dy:  0.30, R: 0.35, lbl: 'v₃' },
    { dx: -0.90, dy:  0.70, R: 0.10, lbl: 'v₄ (低分)' }
  ];
  const Rbar = 0.50;
  const Rscale = 0.25 + 0.75 * spread; // Reward difference also shrinks when videos are nearly identical!

  let covX = 0, covY = 0;
  const pxScale = 75 * spread;

  // Mean circle (diversity radius)
  ctx.save();
  ctx.strokeStyle = '#cbd5e1'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(mx, my, Math.max(14, pxScale * 1.15), 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  samples.forEach(s => {
    const x = mx + s.dx * pxScale;
    const y = my + s.dy * pxScale;
    const dR = (s.R - Rbar) * Rscale;
    covX += dR * (s.dx * spread) / 4;
    covY += dR * (s.dy * spread) / 4;

    ctx.strokeStyle = dR >= 0 ? 'rgba(5,150,105,0.35)' : 'rgba(220,38,38,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(x, y); ctx.stroke();

    ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = dR >= 0 ? '#059669' : '#dc2626';
    ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();

    if (spread > 0.28 || s.lbl.length > 2) {
      ctx.fillStyle = '#334155'; ctx.font = '600 10.5px sans-serif';
      ctx.fillText(s.lbl, x + (s.dx >= 0 ? 8 : -48), y + (s.dy >= 0 ? 14 : -6));
    }
  });

  // Group mean x̄_{0,c}
  ctx.beginPath(); ctx.arc(mx, my, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a'; ctx.fill();
  ctx.fillStyle = '#0f172a'; ctx.font = 'bold 11px sans-serif';
  ctx.fillText('x̄₀,c (组均值)', mx - 34, my + 24);

  ctx.fillStyle = '#64748b'; ctx.font = '11px sans-serif';
  ctx.fillText(`组内散布度 σ = ${spread.toFixed(2)}`, 20, h - 20);

  // Panel 2: Raw Cov vs RMS Normalized G(c)
  drawRoundRect(ctx, p2X, 8, p2W, h - 16, 10, '#f4fdf9', '#a7f3d0');
  ctx.fillStyle = '#065f46'; ctx.font = 'bold 12.5px sans-serif';
  ctx.fillText('② 协方差 → RMS 归一化', p2X + 12, 31);

  const c2x = p2X + p2W * 0.30;
  const c2y = h * 0.62;
  const covNorm = Math.hypot(covX, covY) || 1e-6;
  const ux = covX / covNorm, uy = covY / covNorm;

  // Normalized G(c) always constant length 86px
  const gLen = 88;
  const rawLen = Math.min(88, covNorm * 240);

  drawArrow(ctx, c2x, c2y, c2x + ux * gLen, c2y + uy * gLen, '#059669', 4.0, 11);
  drawArrow(ctx, c2x, c2y, c2x + ux * Math.max(4, rawLen), c2y + uy * Math.max(4, rawLen), '#f59e0b', 3.0, 8);

  ctx.fillStyle = '#059669'; ctx.font = 'bold 11.5px sans-serif';
  ctx.fillText('G(c) 归一化后', c2x + ux * gLen - 34, c2y + uy * gLen - 12);
  ctx.fillStyle = '#047857'; ctx.font = 'bold 11px monospace';
  ctx.fillText('RMS = 1.00', c2x + ux * gLen - 26, c2y + uy * gLen + 14);

  ctx.fillStyle = '#b45309'; ctx.font = 'bold 11px sans-serif';
  ctx.fillText(`原始 Cov 幅值 = ${covNorm.toFixed(3)}`, p2X + 12, h - 42);
  ctx.fillStyle = '#065f46'; ctx.font = 'bold 11px sans-serif';
  ctx.fillText(`放大倍数 = ${(1 / Math.max(0.005, covNorm * 2.5)).toFixed(1)}×`, p2X + 12, h - 22);

  // Panel 3: Broadcast G(c) to Reverse ODE Trajectory
  drawRoundRect(ctx, p3X, 8, p3W, h - 16, 10, '#eff6ff', '#bfdbfe');
  ctx.fillStyle = '#1e40af'; ctx.font = 'bold 12.5px sans-serif';
  ctx.fillText('③ 广播到反向 ODE 轨迹状态（无 e）', p3X + 12, 31);

  const tSteps = [
    { t: 't=0.9 (高噪·权重大)', x: p3X + p3W*0.18, y: 245, w: 0.9 },
    { t: 't=0.6',              x: p3X + p3W*0.46, y: 175, w: 0.6 },
    { t: 't=0.3 (低噪)',        x: p3X + p3W*0.74, y: 105, w: 0.3 }
  ];

  // Trajectory curve
  ctx.save();
  ctx.strokeStyle = '#93c5fd'; ctx.lineWidth = 2.5; ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(tSteps[0].x, tSteps[0].y);
  ctx.lineTo(tSteps[1].x, tSteps[1].y);
  ctx.lineTo(tSteps[2].x, tSteps[2].y);
  ctx.stroke();
  ctx.restore();

  tSteps.forEach(st => {
    // Cached old velocity v^(0)(s_t) along ODE path
    const vx = 42, vy = -40;
    drawArrow(ctx, st.x, st.y, st.x + vx, st.y + vy, '#64748b', 2.2, 7);
    // Shared G(c) added to tip of v^(0)
    const gx = ux * 52, gy = uy * 52;
    drawArrow(ctx, st.x + vx, st.y + vy, st.x + vx + gx, st.y + vy + gy, '#059669', 3.0, 8);
    // Resulting target v_tgt
    drawArrow(ctx, st.x, st.y, st.x + vx + gx, st.y + vy + gy, '#2563eb', 2.2, 7, true);

    ctx.beginPath(); ctx.arc(st.x, st.y, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#1d4ed8'; ctx.fill();
    ctx.fillStyle = '#1e3a8a'; ctx.font = '600 10.5px sans-serif';
    ctx.fillText(st.t, st.x - 16, st.y + 18);
  });

  ctx.fillStyle = '#64748b'; ctx.font = '11px sans-serif';
  ctx.fillText('灰: vθ⁽⁰⁾(s_t)   绿: +G(c)   蓝虚: 冻结目标 v_tgt', p3X + 12, h - 20);
}

sliderSpread.addEventListener('input', () => {
  document.querySelectorAll('#art-preset .btn-toggle').forEach(b => b.classList.remove('active'));
  renderArtAgg();
});

// =========================================================================
// VIZ 5: Trust-Region Masking Geometry
// =========================================================================
const sliderTrAng = document.getElementById('slider-tr-ang');
const sliderTrRad = document.getElementById('slider-tr-rad');

function renderTrust() {
  const deg = parseFloat(sliderTrAng.value);
  const rad = parseFloat(sliderTrRad.value);
  document.getElementById('val-tr-ang').textContent = deg + '°';
  document.getElementById('val-tr-rad').textContent = rad.toFixed(2);

  const canvas = document.getElementById('canvas-trust');
  const { ctx, w, h } = setupCanvas(canvas, 290);

  const cx = w * 0.34;
  const cy = h * 0.54;
  const R = 76; // Trust-region radius corresponds to rad = 1.0 (m(s_t) = delta)

  // Guidance G(c) vector: points straight right, magnitude 1.65 * R
  const Gx = 1.65 * R, Gy = 0;

  // Current displacement d
  const ang = (deg * Math.PI) / 180;
  const dx = Math.cos(ang) * rad * R;
  const dy = -Math.sin(ang) * rad * R;

  // Step 2 descent direction: G - d
  const fx = Gx - dx;
  const fy = Gy - dy;

  const overLimit = rad >= 1.0;
  const dot = dx * fx + dy * fy;
  const outward = dot > 0;
  const masked = overLimit && outward;

  // Draw Trust-Region circle
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(37, 99, 235, 0.08)';
  ctx.fill();
  ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#1d4ed8'; ctx.font = 'bold 11.5px sans-serif';
  ctx.fillText('Trust-Region 边界 m(s_t) = δ', cx - 78, cy - R - 10);

  // Origin v0 and Target v_tgt
  drawArrow(ctx, cx, cy, cx + Gx, cy + Gy, 'rgba(5,150,105,0.45)', 2.5, 9, true);
  ctx.beginPath(); ctx.arc(cx + Gx, cy + Gy, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#059669'; ctx.fill();
  ctx.fillStyle = '#059669'; ctx.font = 'bold 11.5px sans-serif';
  ctx.fillText('v_tgt = vθ⁽⁰⁾ + G(c)', cx + Gx - 32, cy + 20);

  ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a'; ctx.fill();
  ctx.fillStyle = '#0f172a'; ctx.font = 'bold 11.5px sans-serif';
  ctx.fillText('vθ⁽⁰⁾', cx - 34, cy + 16);

  // Displacement d
  drawArrow(ctx, cx, cy, cx + dx, cy + dy, '#2563eb', 3, 9);
  ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = masked ? '#dc2626' : '#059669';
  ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();

  // Update 2 direction (G - d) from v1
  const fLen = Math.hypot(fx, fy) || 1;
  const drawFLen = Math.min(72, fLen * 0.65);
  drawArrow(ctx, cx + dx, cy + dy, cx + dx + (fx/fLen)*drawFLen, cy + dy + (fy/fLen)*drawFLen, masked ? '#dc2626' : '#059669', 3.2, 9);

  // Right info card
  const ix = w * 0.62;
  const iw = w - ix - 14;
  const bgCol = masked ? '#fef2f2' : (overLimit ? '#fffbeb' : '#ecfdf5');
  const bdCol = masked ? '#fecaca' : (overLimit ? '#fde68a' : '#a7f3d0');
  drawRoundRect(ctx, ix, 26, iw, h - 52, 12, bgCol, bdCol);

  ctx.fillStyle = '#0f172a'; ctx.font = 'bold 14px sans-serif';
  const statusTitle = masked
    ? '🚫 触发屏蔽：w(s_t) = 0'
    : (overLimit ? '✅ 越界但回拉：放行修正！' : '✅ 位于安全区内：正常更新');
  ctx.fillText(statusTitle, ix + 16, 58);

  ctx.font = '12.5px sans-serif'; ctx.fillStyle = '#334155';
  ctx.fillText(`条件 1 · 漂移越界 (m ≥ δ)：${overLimit ? '是 (True)' : '否 (False)'}`, ix + 16, 94);
  ctx.fillText(`条件 2 · 继续外推 ⟨d, G-d⟩ > 0：${outward ? '是 (True)' : '否 (False)'}`, ix + 16, 120);

  ctx.fillStyle = masked ? '#b91c1c' : '#065f46';
  ctx.font = 'bold 12.5px sans-serif';
  const explain1 = masked
    ? '已超 KL 阈值且梯度仍在把 vθ 往外推，'
    : (overLimit ? '虽已超 KL 阈值，但 G(c)-d 指向圈内，' : '策略变化在安全范围内，');
  const explain2 = masked
    ? '立即屏蔽该状态梯度以防策略崩塌。'
    : (overLimit ? '保留该梯度把过冲的状态拉回安全区！' : '以权重 t 正常执行引导与自适应恢复。');
  ctx.fillText(explain1, ix + 16, 162);
  ctx.fillText(explain2, ix + 16, 184);

  ctx.fillStyle = '#64748b'; ctx.font = '11.5px sans-serif';
  ctx.fillText('提示：试试把幅度拉到 1.8、角度拉到 140° 观察“越界回拉”。', ix + 16, h - 42);
}

sliderTrAng.addEventListener('input', renderTrust);
sliderTrRad.addEventListener('input', renderTrust);

// =========================================================================
// VIZ 6: Low-Diversity Rollout Simulator (User's Scenario)
// =========================================================================
const sliderDiv = document.getElementById('slider-div');

function renderDiversity() {
  const sigma = parseFloat(sliderDiv.value);
  const tag = sigma < 0.25 ? '（极低差异·你的场景）' : (sigma < 0.55 ? '（中等差异）' : '（高多样性）');
  document.getElementById('val-div').textContent = sigma.toFixed(2) + tag;

  const canvas = document.getElementById('canvas-diversity');
  const { ctx, w, h } = setupCanvas(canvas, 310);

  // Model effective update power vs sigma
  const nftSignal = sigma * 0.95;
  const nftInterf = 0.52 + 0.34 * (1 - 0.3 * sigma); // consistency error + EMA restoration dominance
  const nftNetPct = Math.round((nftSignal / (nftSignal + nftInterf)) * 100);
  const artSignal = 1.0;

  document.getElementById('d-nft-sig').textContent = nftSignal.toFixed(2);
  document.getElementById('d-nft-noise').textContent = nftInterf.toFixed(2);
  document.getElementById('d-nft-snr').textContent = nftNetPct + '%';
  document.getElementById('d-art-sig').textContent = '1.00（锁定）';

  // Draw curve chart across sigma ∈ [0.05, 1.0]
  const padL = 62, padR = 30, padT = 38, padB = 46;
  const cw = w - padL - padR;
  const ch = h - padT - padB;

  // Highlight user's low-diversity zone [0.05, 0.25]
  const zoneX2 = padL + ((0.25 - 0.05) / 0.95) * cw;
  ctx.fillStyle = 'rgba(124, 58, 237, 0.07)';
  ctx.fillRect(padL, padT, zoneX2 - padL, ch);
  ctx.fillStyle = '#6d28d9'; ctx.font = 'bold 11.5px sans-serif';
  ctx.fillText('你的场景区 (K=4 差异极小)', padL + 8, padT + 18);

  // Grid lines
  ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = padT + (i / 4) * ch;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + cw, y); ctx.stroke();
    ctx.fillStyle = '#64748b'; ctx.font = '11px monospace';
    ctx.fillText(((4 - i) * 0.3).toFixed(1), padL - 30, y + 4);
  }

  // Axes
  ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + ch); ctx.lineTo(padL + cw, padT + ch);
  ctx.stroke();

  const xOf = s => padL + ((s - 0.05) / 0.95) * cw;
  const yOf = v => padT + ch - (v / 1.2) * ch;

  // Curve 1: DiffusionART effective guidance (constant 1.0 via RMS)
  ctx.save();
  ctx.strokeStyle = '#059669'; ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(xOf(0.05), yOf(1.0));
  ctx.lineTo(xOf(1.00), yOf(1.0));
  ctx.stroke();
  ctx.restore();

  // Curve 2: DiffusionNFT interference floor (consistency error + EMA restoration)
  ctx.save();
  ctx.strokeStyle = '#d97706'; ctx.lineWidth = 2.4; ctx.setLineDash([6, 4]);
  ctx.beginPath();
  for (let i = 0; i <= 50; i++) {
    const s = 0.05 + (i / 50) * 0.95;
    const val = 0.52 + 0.34 * (1 - 0.3 * s);
    if (i === 0) ctx.moveTo(xOf(s), yOf(val));
    else ctx.lineTo(xOf(s), yOf(val));
  }
  ctx.stroke();
  ctx.restore();

  // Curve 3: DiffusionNFT pure guidance signal (linearly shrinks with diversity!)
  ctx.save();
  ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 3.2;
  ctx.beginPath();
  for (let i = 0; i <= 50; i++) {
    const s = 0.05 + (i / 50) * 0.95;
    const val = s * 0.95;
    if (i === 0) ctx.moveTo(xOf(s), yOf(val));
    else ctx.lineTo(xOf(s), yOf(val));
  }
  ctx.stroke();
  ctx.restore();

  // Current sigma vertical cursor
  const curX = xOf(sigma);
  ctx.save();
  ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(curX, padT); ctx.lineTo(curX, padT + ch); ctx.stroke();
  ctx.restore();

  // Dots on curves
  const drawDot = (x, y, col) => {
    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fillStyle = col; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  };
  drawDot(curX, yOf(artSignal), '#059669');
  drawDot(curX, yOf(nftInterf), '#d97706');
  drawDot(curX, yOf(nftSignal), '#dc2626');

  // Labels
  ctx.fillStyle = '#059669'; ctx.font = 'bold 12px sans-serif';
  ctx.fillText('DiffusionART 有效推力 G(c)（RMS 归一化恒定 = 1.0）', padL + cw * 0.35, yOf(1.0) - 10);

  ctx.fillStyle = '#b45309'; ctx.font = 'bold 11.5px sans-serif';
  ctx.fillText('NFT 一致性误差 + EMA 恢复阻力门槛', padL + cw * 0.44, yOf(0.81) - 8);

  ctx.fillStyle = '#dc2626'; ctx.font = 'bold 12px sans-serif';
  ctx.fillText('NFT 有效引导信号 g（随差异缩小急剧衰减）', padL + cw * 0.48, yOf(0.45) + 18);

  // X-axis label
  ctx.fillStyle = '#334155'; ctx.font = 'bold 12px sans-serif';
  ctx.fillText('← Rollout 组内视频多样性 σ_rollout（左：4条几乎一样 | 右：差异丰富）→', padL + cw * 0.18, h - 12);
  ctx.save();
  ctx.translate(18, padT + ch * 0.72);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('有效梯度 / 力幅值', 0, 0);
  ctx.restore();
}

sliderDiv.addEventListener('input', renderDiversity);

// Render all visualizations on load & resize
function renderAll() {
  renderCollision();
  renderParadox();
  renderArtAgg();
  renderTrust();
  renderDiversity();
}
window.addEventListener('DOMContentLoaded', renderAll);
window.addEventListener('resize', renderAll);
