/* ==========================================================================
   LiveAuction – Lightweight HTML5 Canvas Analytics Charts
   ========================================================================== */

function getChartThemeColors() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    text: isDark ? '#E2E8F0' : '#334155',
    muted: isDark ? '#94A3B8' : '#64748B',
    grid: isDark ? '#1E293B' : '#E2E8F0',
    bg: isDark ? '#111827' : '#FFFFFF',
    palette: ['#DC2626', '#EF4444', '#F87171', '#991B1B', '#FB7185', '#B91C1C', '#FCA5A5']
  };
}

function renderVolumeBarChart(canvas, auctions) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.parentElement.getBoundingClientRect();
  const width = Math.max(rect.width, 300);
  const height = 260;

  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.scale(dpr, dpr);

  const colors = getChartThemeColors();
  ctx.clearRect(0, 0, width, height);

  if (!auctions.length) return;

  const leftPad = 62;
  const rightPad = 20;
  const plotWAdj = width - leftPad - rightPad;
  const barSlot = plotWAdj / auctions.length;
  const rotateLabels = barSlot < 48;
  const pad = { top: 24, right: rightPad, bottom: rotateLabels ? 58 : 44, left: leftPad };
  const plotHAdj = height - pad.top - pad.bottom;

  const maxVal = Math.max(...auctions.map(a => a.currentBid), 1000);
  const steps = 4;

  // Grid & Y-axis labels
  ctx.font = '11px Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  for (let i = 0; i <= steps; i++) {
    const val = Math.round((maxVal / steps) * i);
    const y = pad.top + plotHAdj - (plotHAdj * i) / steps;

    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(width - pad.right, y);
    ctx.stroke();

    ctx.fillStyle = colors.muted;
    ctx.fillText(`$${val >= 1000 ? (val / 1000).toFixed(1) + 'k' : val}`, pad.left - 8, y);
  }

  // Bars
  const slot = plotWAdj / auctions.length;
  const bW = Math.min(44, slot * 0.56);

  auctions.forEach((auction, idx) => {
    const barH = (auction.currentBid / maxVal) * plotHAdj;
    const x = pad.left + idx * slot + (slot - bW) / 2;
    const y = pad.top + plotHAdj - barH;

    const grad = ctx.createLinearGradient(0, y, 0, pad.top + plotHAdj);
    grad.addColorStop(0, '#DC2626');
    grad.addColorStop(1, '#F87171');

    ctx.fillStyle = grad;
    ctx.beginPath();
    const r = Math.min(6, bW / 2);
    ctx.roundRect ? ctx.roundRect(x, y, bW, barH, [r, r, 0, 0]) : ctx.rect(x, y, bW, barH);
    ctx.fill();

    // Label below
    ctx.fillStyle = colors.text;
    ctx.font = rotateLabels ? '600 10px Inter, sans-serif' : '600 11px Inter, sans-serif';
    const labelText = auctions.length > 10 ? auction.id.replace('LOT-', '#') : auction.id;
    const cx = x + bW / 2;
    const cy = pad.top + plotHAdj + 12;

    if (rotateLabels) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-Math.PI / 4);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, 0, 0);
      ctx.restore();
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(labelText, cx, cy);
    }
  });
}

function renderCategoryDonutChart(canvas, auctions, bids) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.parentElement.getBoundingClientRect();
  const width = Math.max(rect.width, 280);
  const height = 260;

  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.scale(dpr, dpr);

  const colors = getChartThemeColors();
  ctx.clearRect(0, 0, width, height);

  const categoryCounts = {};
  bids.forEach(bid => {
    const lot = auctions.find(a => a.id === bid.auctionId);
    const cat = lot ? lot.category : 'Other';
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
  });

  const entries = Object.entries(categoryCounts);
  const total = entries.reduce((sum, [, c]) => sum + c, 0);

  if (!total) {
    ctx.fillStyle = colors.muted;
    ctx.font = '13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('No bid data yet', width / 2, height / 2);
    return;
  }

  const cx = Math.min(width * 0.34, 125);
  const cy = height / 2;
  const radius = Math.min(cx - 18, 86);
  const innerRadius = radius * 0.56;

  let startAngle = -Math.PI / 2;
  entries.forEach(([, count], idx) => {
    const sliceAngle = (count / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, startAngle + sliceAngle);
    ctx.arc(cx, cy, innerRadius, startAngle + sliceAngle, startAngle, true);
    ctx.closePath();
    ctx.fillStyle = colors.palette[idx % colors.palette.length];
    ctx.fill();
    startAngle += sliceAngle;
  });

  // Center text
  ctx.fillStyle = colors.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 20px Plus Jakarta Sans, sans-serif';
  ctx.fillText(String(total), cx, cy - 8);
  ctx.fillStyle = colors.muted;
  ctx.font = '500 11px Inter, sans-serif';
  ctx.fillText('Total Bids', cx, cy + 12);

  // Legend
  const legendX = cx + radius + 28;
  let legendY = cy - (entries.length * 24) / 2 + 8;

  entries.forEach(([cat, count], idx) => {
    ctx.fillStyle = colors.palette[idx % colors.palette.length];
    ctx.fillRect(legendX, legendY - 6, 12, 12);

    ctx.fillStyle = colors.text;
    ctx.textAlign = 'left';
    ctx.font = '600 12px Inter, sans-serif';
    ctx.fillText(`${cat} (${count})`, legendX + 20, legendY);
    legendY += 26;
  });
}
