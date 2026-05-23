// Logan Delays — data story visualizations + audio
// Real data: BTS On-Time Performance (Jan/Apr/Jul 2025) + NOAA LCD (BOS station).
// All numbers loaded from data.json, produced by process_data.py.

const palette = {
  bg: '#1a2238', ink: '#e8e8ec', inkDim: '#a8b0c4', inkFaint: '#5a6680',
  accent: '#f4d160', accent2: '#f4a261', warn: '#e76f51', rule: '#2a3550'
};

const baseLayout = {
  paper_bgcolor: 'rgba(0,0,0,0)',
  plot_bgcolor: 'rgba(0,0,0,0)',
  font: { family: 'Inter, sans-serif', color: palette.ink, size: 13 },
  margin: { l: 60, r: 30, t: 20, b: 60 },
  hoverlabel: {
    bgcolor: palette.bg, bordercolor: palette.rule,
    font: { family: 'JetBrains Mono, monospace', color: palette.ink, size: 12 }
  }
};
const baseConfig = { displayModeBar: false, responsive: true };

const MONTH_NAMES = {1:'Jan',2:'Feb',3:'Mar',4:'Apr',5:'May',6:'Jun',7:'Jul',8:'Aug',9:'Sep',10:'Oct',11:'Nov',12:'Dec'};
const colorForRate = r => r >= 82 ? '#3a7d44' : r >= 78 ? '#7d9a3a' : r >= 73 ? '#c89838' : '#c84838';

// Fill in the live stat spans in the prose from the data
function fillStats(s) {
  const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  set('stat-flights', s.totalFlights.toLocaleString());
  set('stat-avg', s.avgDelay);
  set('stat-pct', s.pctDelayed);
  set('stat-cancel', s.pctCancelled);
}

function renderHeatmap(h) {
  Plotly.newPlot('heatmap', [{
    z: h.z, x: h.hours, y: h.days, type: 'heatmap',
    colorscale: [[0,'#3a7d44'],[0.25,'#a8c878'],[0.5,'#f4d160'],[0.75,'#e89858'],[1,'#c84838']],
    hovertemplate: '<b>%{y} · %{x}</b><br>Avg delay: %{z} min<extra></extra>',
    colorbar: { title: { text: 'avg delay<br>(min)', font: { size: 11, color: palette.inkDim } },
      tickfont: { color: palette.inkDim, size: 11 }, outlinewidth: 0, thickness: 12, len: 0.8 }
  }], { ...baseLayout, height: 440,
    xaxis: { side: 'bottom', tickfont: { color: palette.inkDim, size: 11 }, showgrid: false, zeroline: false,
      title: { text: 'scheduled departure hour', font: { color: palette.inkFaint, size: 11 }, standoff: 16 } },
    yaxis: { tickfont: { color: palette.inkDim, size: 12 }, showgrid: false, zeroline: false, autorange: 'reversed' }
  }, baseConfig);
}

function airlineLayout(extra = {}) {
  return { ...baseLayout, height: extra.height || 400, margin: { l: 100, r: 70, t: 20, b: 60 },
    xaxis: { range: [0, 100], ticksuffix: '%', tickfont: { color: palette.inkDim, size: 11 },
      gridcolor: palette.rule, zeroline: false,
      title: { text: 'on-time departure rate (within 15 min)', font: { color: palette.inkFaint, size: 11 }, standoff: 16 } },
    yaxis: { tickfont: { color: palette.ink, size: 13 }, showgrid: false, autorange: 'reversed' },
    ...extra };
}

function renderAirlines(rows) {
  const names = rows.map(r => r.name);
  Plotly.newPlot('airlines-domestic', [{
    type: 'bar', orientation: 'h', x: rows.map(r => r.onTime), y: names,
    marker: { color: rows.map(r => colorForRate(r.onTime)) },
    text: rows.map(r => r.onTime + '%'), textposition: 'outside',
    textfont: { color: palette.ink, size: 13, family: 'JetBrains Mono, monospace' },
    hovertemplate: '<b>%{y}</b><br>On-time: %{x}%<br>%{customdata} flights<extra></extra>',
    customdata: rows.map(r => r.flights.toLocaleString())
  }], airlineLayout({
    annotations: rows.map(r => ({ x: 100, y: r.name, xref: 'x', yref: 'y',
      text: r.flights.toLocaleString() + ' flights · ' + r.avgDelay + ' min avg when late',
      showarrow: false, xanchor: 'right',
      font: { color: palette.inkFaint, size: 9.5, family: 'JetBrains Mono, monospace' }, xshift: -6 }))
  }), baseConfig);
}

function renderHaul(haul) {
  // Grouped bar: short-haul vs long-haul on-time by airline (only airlines present in both)
  const shortMap = Object.fromEntries(haul.shortHaul.map(r => [r.name, r.onTime]));
  const longMap = Object.fromEntries(haul.longHaul.map(r => [r.name, r.onTime]));
  const common = haul.shortHaul.map(r => r.name).filter(n => n in longMap);
  Plotly.newPlot('airlines-haul', [
    { type: 'bar', name: 'Short-haul (NE/East)', y: common, x: common.map(n => shortMap[n]),
      orientation: 'h', marker: { color: palette.accent2 },
      hovertemplate: '<b>%{y}</b><br>Short-haul on-time: %{x}%<extra></extra>' },
    { type: 'bar', name: 'Long-haul (transcon/west)', y: common, x: common.map(n => longMap[n]),
      orientation: 'h', marker: { color: '#7da8d4' },
      hovertemplate: '<b>%{y}</b><br>Long-haul on-time: %{x}%<extra></extra>' }
  ], { ...baseLayout, height: 360, barmode: 'group', margin: { l: 100, r: 40, t: 20, b: 60 },
    legend: { orientation: 'h', x: 0.5, xanchor: 'center', y: -0.15, font: { color: palette.inkDim, size: 12 } },
    xaxis: { range: [0, 100], ticksuffix: '%', tickfont: { color: palette.inkDim, size: 11 },
      gridcolor: palette.rule, zeroline: false,
      title: { text: 'on-time departure rate', font: { color: palette.inkFaint, size: 11 }, standoff: 16 } },
    yaxis: { tickfont: { color: palette.ink, size: 13 }, showgrid: false, autorange: 'reversed' }
  }, baseConfig);
}

function renderCauses(c) {
  const months = c.months.map(m => MONTH_NAMES[m]);
  const traces = [
    { name: 'Late aircraft', y: c.lateAircraft, color: '#7d9a3a' },
    { name: 'NAS (air-traffic system)', y: c.nas, color: '#7da8d4' },
    { name: 'Carrier', y: c.carrier, color: palette.accent },
    { name: 'Weather', y: c.weather, color: palette.warn },
    { name: 'Security', y: c.security, color: '#5a8fc8' }
  ].map(t => ({ x: months, y: t.y, name: t.name, type: 'bar', marker: { color: t.color },
    hovertemplate: '<b>' + t.name + '</b><br>%{x}: %{y} min/flight<extra></extra>' }));
  Plotly.newPlot('causes', traces, { ...baseLayout, height: 420, barmode: 'stack',
    legend: { orientation: 'h', x: 0.5, xanchor: 'center', y: -0.15, font: { color: palette.inkDim, size: 12 } },
    xaxis: { tickfont: { color: palette.inkDim, size: 12 }, showgrid: false, zeroline: false },
    yaxis: { title: { text: 'avg delay minutes per flight', font: { color: palette.inkFaint, size: 11 } },
      tickfont: { color: palette.inkDim, size: 11 }, gridcolor: palette.rule, zeroline: false }
  }, baseConfig);
}

function renderWeather(w) {
  const months = w.months.map(m => MONTH_NAMES[m]);
  Plotly.newPlot('weather', [
    { x: months, y: w.precip, type: 'bar', name: 'Precipitation (in)', marker: { color: palette.accent2 },
      hovertemplate: '<b>%{x}</b><br>Precip: %{y} in<extra></extra>' },
    { x: months, y: w.wetDays, type: 'scatter', mode: 'lines+markers', name: 'Wet days', yaxis: 'y2',
      line: { color: palette.inkDim, width: 2 }, marker: { color: palette.inkDim, size: 6 },
      hovertemplate: '<b>%{x}</b><br>%{y} wet days<extra></extra>' }
  ], { ...baseLayout, height: 360,
    legend: { orientation: 'h', x: 0.5, xanchor: 'center', y: -0.15, font: { color: palette.inkDim, size: 12 } },
    xaxis: { tickfont: { color: palette.inkDim, size: 12 }, showgrid: false, zeroline: false },
    yaxis: { title: { text: 'precipitation (in)', font: { color: palette.accent2, size: 11 } },
      tickfont: { color: palette.accent2, size: 11 }, gridcolor: palette.rule, zeroline: false },
    yaxis2: { title: { text: 'wet days', font: { color: palette.inkDim, size: 11 } },
      tickfont: { color: palette.inkDim, size: 11 }, overlaying: 'y', side: 'right', showgrid: false, zeroline: false }
  }, baseConfig);
}

// Load data and render everything
fetch('data.json')
  .then(r => r.json())
  .then(data => {
    fillStats(data.stats);
    renderHeatmap(data.heatmap);
    renderAirlines(data.airlinesDomestic);
    renderHaul(data.haul);
    renderCauses(data.causes);
    renderWeather(data.weather);
  })
  .catch(err => {
    console.error('Failed to load data.json', err);
    document.querySelectorAll('.chart').forEach(c => {
      c.innerHTML = '<p style="color:#a8b0c4;font-family:monospace;padding:24px">Could not load data.json — make sure it sits next to index.html.</p>';
    });
  });

// ===== Immersive sound system =====

const audioState = {
  enabled: false, played: new Set(), ambientPlaying: false,
  sounds: {
    ambient: { el: document.getElementById('snd-ambient'), volume: 0.18 },
    atc:     { el: document.getElementById('snd-atc'),     volume: 0.35 },
    ding:    { el: document.getElementById('snd-ding'),    volume: 0.50 },
    wind:    { el: document.getElementById('snd-wind'),    volume: 0.30 },
    takeoff: { el: document.getElementById('snd-takeoff'), volume: 0.45 }
  }
};
Object.values(audioState.sounds).forEach(s => { if (s.el) s.el.volume = s.volume; });

const toggle = document.getElementById('audio-toggle');
const toggleLabel = toggle.querySelector('.audio-label');

function setAudio(enabled) {
  audioState.enabled = enabled;
  toggle.classList.toggle('active', enabled);
  toggleLabel.textContent = enabled ? 'SOUND ON' : 'SOUND OFF';
  if (enabled) {
    const hero = document.querySelector('.hero').getBoundingClientRect();
    if (hero.bottom > 0 && hero.top < window.innerHeight) playAmbient();
  } else {
    Object.values(audioState.sounds).forEach(s => { if (s.el) { s.el.pause(); s.el.currentTime = 0; } });
    audioState.ambientPlaying = false;
  }
}
function playAmbient() {
  if (!audioState.enabled) return;
  const s = audioState.sounds.ambient;
  if (s.el && !audioState.ambientPlaying) { s.el.play().catch(()=>{}); audioState.ambientPlaying = true; }
}
function stopAmbient() {
  const s = audioState.sounds.ambient;
  if (s.el && audioState.ambientPlaying) { s.el.pause(); s.el.currentTime = 0; audioState.ambientPlaying = false; }
}
function playOneShot(key) {
  if (!audioState.enabled || audioState.played.has(key)) return;
  const s = audioState.sounds[key];
  if (s && s.el) { s.el.currentTime = 0; s.el.play().catch(()=>{}); audioState.played.add(key); }
}
toggle.addEventListener('click', () => setAudio(!audioState.enabled));

const soundObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    const key = entry.target.dataset.sound;
    if (!key) return;
    if (entry.isIntersecting) { key === 'ambient' ? playAmbient() : playOneShot(key); }
    else if (key === 'ambient') { stopAmbient(); }
  });
}, { threshold: 0.3 });
document.querySelectorAll('[data-sound]').forEach(el => soundObserver.observe(el));
