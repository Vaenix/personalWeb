const REVISION_KEY = "crypto-factor-lab-revisions";

const FACTORS = [
  {
    key: "momentum20",
    name: "20d Momentum",
    description: "Rewards assets with stronger medium-term trend persistence.",
    defaultWeight: 0.7,
  },
  {
    key: "breakout20",
    name: "20d Breakout",
    description: "Scores assets trading close to recent highs.",
    defaultWeight: 0.45,
  },
  {
    key: "meanReversion5",
    name: "5d Reversion",
    description: "Looks for short-term pullbacks inside broader strength.",
    defaultWeight: 0.2,
  },
  {
    key: "volatility20",
    name: "Volatility Penalty",
    description: "Penalizes unstable assets to reduce ranking noise.",
    defaultWeight: -0.35,
  },
  {
    key: "volumeImpulse",
    name: "Volume Impulse",
    description: "Rewards rising activity relative to the recent baseline.",
    defaultWeight: 0.3,
  },
  {
    key: "liquidity",
    name: "Liquidity",
    description: "Rewards deeper turnover and avoids thin instruments.",
    defaultWeight: 0.25,
  },
];

const PRESETS = {
  trend: {
    momentum20: 0.9,
    breakout20: 0.6,
    meanReversion5: 0.05,
    volatility20: -0.45,
    volumeImpulse: 0.3,
    liquidity: 0.2,
  },
  balanced: {
    momentum20: 0.7,
    breakout20: 0.45,
    meanReversion5: 0.2,
    volatility20: -0.35,
    volumeImpulse: 0.3,
    liquidity: 0.25,
  },
  reversion: {
    momentum20: 0.3,
    breakout20: 0.15,
    meanReversion5: 0.75,
    volatility20: -0.2,
    volumeImpulse: 0.2,
    liquidity: 0.2,
  },
};

const universe = buildUniverse();

const elements = {
  factorStack: document.querySelector("#factor-stack"),
  factorTemplate: document.querySelector("#factor-template"),
  rebalanceWindow: document.querySelector("#rebalance-window"),
  topN: document.querySelector("#top-n"),
  runBacktest: document.querySelector("#run-backtest"),
  saveRevision: document.querySelector("#save-revision"),
  rankingBody: document.querySelector("#ranking-body"),
  equityChart: document.querySelector("#equity-chart"),
  revisionList: document.querySelector("#revision-list"),
  assetCount: document.querySelector("#asset-count"),
  totalReturn: document.querySelector("#total-return"),
  maxDrawdown: document.querySelector("#max-drawdown"),
  bestFactor: document.querySelector("#best-factor"),
  latestRebalance: document.querySelector("#latest-rebalance"),
};

const factorInputs = new Map();
let currentResults = null;

renderFactorControls();
bindEvents();
loadInitialRevisions();
runModel();

function buildUniverse() {
  const specs = [
    { symbol: "BTC", base: 69000, drift: 0.0014, vol: 0.022, volumeBase: 18000000000 },
    { symbol: "ETH", base: 3400, drift: 0.0016, vol: 0.026, volumeBase: 9200000000 },
    { symbol: "SOL", base: 158, drift: 0.0022, vol: 0.04, volumeBase: 2400000000 },
    { symbol: "BNB", base: 515, drift: 0.001, vol: 0.021, volumeBase: 1700000000 },
    { symbol: "AVAX", base: 38, drift: 0.0018, vol: 0.038, volumeBase: 1100000000 },
    { symbol: "DOGE", base: 0.18, drift: 0.0014, vol: 0.055, volumeBase: 950000000 },
  ];

  return specs.map((spec, index) => generateAssetSeries(spec, index));
}

function generateAssetSeries(spec, seed) {
  const series = [];
  let price = spec.base;
  let volume = spec.volumeBase;
  const start = new Date("2025-01-01T00:00:00Z");

  for (let day = 0; day < 220; day += 1) {
    const noise = Math.sin((day + 1) * (seed + 1) * 0.17) * spec.vol;
    const cycle = Math.cos((day + 5) * 0.09 + seed) * (spec.vol * 0.4);
    const shock = Math.sin((day + seed * 11) * 0.047) * (spec.vol * 0.6);
    const dailyReturn = spec.drift + noise * 0.08 + cycle * 0.05 + shock * 0.04;
    price = Math.max(spec.base * 0.35, price * (1 + dailyReturn));
    volume = Math.max(
      spec.volumeBase * 0.25,
      volume * (1 + Math.sin(day * 0.19 + seed) * 0.04 + cycle * 0.03) + spec.volumeBase * 0.01
    );

    series.push({
      date: new Date(start.getTime() + day * 86400000).toISOString().slice(0, 10),
      close: price,
      volume,
    });
  }

  return {
    symbol: spec.symbol,
    series,
  };
}

function renderFactorControls() {
  FACTORS.forEach((factor) => {
    const node = elements.factorTemplate.content.cloneNode(true);
    const root = node.querySelector(".factor-control");
    const name = node.querySelector(".factor-name");
    const description = node.querySelector(".factor-desc");
    const slider = node.querySelector(".factor-slider");
    const output = node.querySelector(".factor-value");

    name.textContent = factor.name;
    description.textContent = factor.description;
    slider.value = String(factor.defaultWeight);
    output.textContent = Number(factor.defaultWeight).toFixed(2);
    slider.addEventListener("input", () => {
      output.textContent = Number(slider.value).toFixed(2);
    });

    root.dataset.factor = factor.key;
    factorInputs.set(factor.key, slider);
    elements.factorStack.appendChild(node);
  });

  elements.assetCount.textContent = `${universe.length} assets`;
}

function bindEvents() {
  document.querySelectorAll(".preset-button").forEach((button) => {
    button.addEventListener("click", () => applyPreset(button.dataset.preset));
  });

  elements.runBacktest.addEventListener("click", runModel);
  elements.saveRevision.addEventListener("click", saveRevision);
}

function applyPreset(name) {
  const preset = PRESETS[name];
  if (!preset) {
    return;
  }

  Object.entries(preset).forEach(([factorKey, value]) => {
    const input = factorInputs.get(factorKey);
    if (!input) {
      return;
    }

    input.value = String(value);
    input.dispatchEvent(new Event("input"));
  });

  runModel();
}

function getWeights() {
  return FACTORS.reduce((accumulator, factor) => {
    accumulator[factor.key] = Number(factorInputs.get(factor.key).value);
    return accumulator;
  }, {});
}

function computeMetrics(asset, index) {
  const point = asset.series[index];
  const close = point.close;
  const getPrice = (offset) => asset.series[Math.max(0, index - offset)].close;
  const getVolume = (offset) => asset.series[Math.max(0, index - offset)].volume;

  const momentum20 = close / getPrice(20) - 1;
  const breakoutWindow = asset.series.slice(Math.max(0, index - 20), index + 1);
  const breakout20 = close / Math.max(...breakoutWindow.map((item) => item.close)) - 1;
  const meanReversion5 = -(close / getPrice(5) - 1);

  const returns = [];
  for (let step = Math.max(1, index - 20); step <= index; step += 1) {
    returns.push(asset.series[step].close / asset.series[step - 1].close - 1);
  }
  const avgReturn = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  const variance =
    returns.reduce((sum, value) => sum + (value - avgReturn) ** 2, 0) / returns.length;
  const volatility20 = Math.sqrt(variance);

  const avgVolume =
    Array.from({ length: 20 }, (_, offset) => getVolume(offset)).reduce((sum, value) => sum + value, 0) /
    20;
  const volumeImpulse = point.volume / avgVolume - 1;
  const liquidity = point.volume * point.close;

  return {
    symbol: asset.symbol,
    momentum20,
    breakout20,
    meanReversion5,
    volatility20,
    volumeImpulse,
    liquidity,
  };
}

function zScore(metrics, key) {
  const values = metrics.map((item) => item[key]);
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance =
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length || 1;
  const deviation = Math.sqrt(variance) || 1;

  return metrics.map((item) => ({
    symbol: item.symbol,
    value: (item[key] - mean) / deviation,
  }));
}

function buildScores(metrics, weights) {
  const scoreMap = new Map(metrics.map((item) => [item.symbol, { ...item, total: 0 }]));

  FACTORS.forEach((factor) => {
    zScore(metrics, factor.key).forEach((entry) => {
      const scored = scoreMap.get(entry.symbol);
      scored.total += entry.value * weights[factor.key];
    });
  });

  return [...scoreMap.values()].sort((left, right) => right.total - left.total);
}

function runBacktest(weights = getWeights()) {
  const rebalanceWindow = Number(elements.rebalanceWindow.value);
  const topN = Number(elements.topN.value);
  const lookbackStart = 25;
  const equity = [{ date: universe[0].series[lookbackStart].date, value: 1 }];
  let currentValue = 1;
  let latestScores = [];
  let latestDate = "";

  for (let index = lookbackStart; index < universe[0].series.length - rebalanceWindow; index += rebalanceWindow) {
    const metrics = universe.map((asset) => computeMetrics(asset, index));
    const scores = buildScores(metrics, weights);
    const winners = scores.slice(0, topN).map((item) => item.symbol);
    let periodReturn = 0;

    winners.forEach((symbol) => {
      const asset = universe.find((item) => item.symbol === symbol);
      const startPrice = asset.series[index].close;
      const endPrice = asset.series[index + rebalanceWindow].close;
      periodReturn += endPrice / startPrice - 1;
    });

    currentValue *= 1 + periodReturn / winners.length;
    latestScores = scores;
    latestDate = universe[0].series[index].date;
    equity.push({
      date: universe[0].series[index + rebalanceWindow].date,
      value: currentValue,
    });
  }

  const peakSeries = [];
  let runningPeak = -Infinity;
  equity.forEach((point) => {
    runningPeak = Math.max(runningPeak, point.value);
    peakSeries.push({
      date: point.date,
      drawdown: point.value / runningPeak - 1,
    });
  });

  currentResults = {
    weights,
    equity,
    ranking: latestScores,
    totalReturn: currentValue - 1,
    maxDrawdown: Math.min(...peakSeries.map((point) => point.drawdown)),
    latestDate,
  };

  renderResults();
}

function renderResults() {
  const { equity, ranking, totalReturn, maxDrawdown, latestDate, weights } = currentResults;

  elements.totalReturn.textContent = formatPercent(totalReturn);
  elements.maxDrawdown.textContent = formatPercent(maxDrawdown);
  elements.latestRebalance.textContent = latestDate || "Pending";
  elements.bestFactor.textContent = getDominantFactor(weights);

  renderChart(equity);
  renderRanking(ranking);
}

function renderChart(series) {
  const width = 800;
  const height = 280;
  const padding = 18;
  const values = series.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const points = series.map((point, index) => {
    const x = padding + (index / Math.max(1, series.length - 1)) * (width - padding * 2);
    const y = height - padding - ((point.value - min) / range) * (height - padding * 2);
    return `${x},${y}`;
  });

  const polyline = `
    <defs>
      <linearGradient id="curve-fill" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0%" stop-color="rgba(112,230,209,0.32)"/>
        <stop offset="100%" stop-color="rgba(112,230,209,0)"/>
      </linearGradient>
      <linearGradient id="curve-stroke" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0%" stop-color="#70e6d1"/>
        <stop offset="100%" stop-color="#83a6ff"/>
      </linearGradient>
    </defs>
    <polygon points="${padding},${height - padding} ${points.join(" ")} ${width - padding},${height - padding}"
      fill="url(#curve-fill)"></polygon>
    <polyline points="${points.join(" ")}"
      fill="none"
      stroke="url(#curve-stroke)"
      stroke-width="4"
      stroke-linecap="round"
      stroke-linejoin="round"></polyline>
  `;

  elements.equityChart.innerHTML = polyline;
}

function renderRanking(ranking) {
  elements.rankingBody.innerHTML = "";

  ranking.forEach((row) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${row.symbol}</td>
      <td>${row.total.toFixed(2)}</td>
      <td>${formatPercent(row.momentum20)}</td>
      <td>${formatPercent(row.breakout20)}</td>
      <td>${formatPercent(row.volatility20)}</td>
      <td>${formatPercent(row.volumeImpulse)}</td>
    `;
    elements.rankingBody.appendChild(tr);
  });
}

function getDominantFactor(weights) {
  return FACTORS
    .map((factor) => ({
      name: factor.name,
      weight: Math.abs(weights[factor.key]),
    }))
    .sort((left, right) => right.weight - left.weight)[0].name;
}

function formatPercent(value) {
  return `${(value * 100).toFixed(1)}%`;
}

function loadInitialRevisions() {
  const revisions = JSON.parse(window.localStorage.getItem(REVISION_KEY) || "null") || [
    {
      title: "Initial balanced model",
      timestamp: "Saved locally",
      note: "Baseline model combining momentum, breakout, and liquidity with a volatility penalty.",
    },
  ];

  window.localStorage.setItem(REVISION_KEY, JSON.stringify(revisions));
  renderRevisions(revisions);
}

function saveRevision() {
  const revisions = JSON.parse(window.localStorage.getItem(REVISION_KEY) || "[]");
  const weights = getWeights();
  const dominant = getDominantFactor(weights);
  const note = `Rebalance ${elements.rebalanceWindow.value}d, top ${elements.topN.value}, strongest factor: ${dominant}.`;

  revisions.unshift({
    title: `Strategy revision ${revisions.length + 1}`,
    timestamp: new Date().toLocaleString(),
    note,
  });

  window.localStorage.setItem(REVISION_KEY, JSON.stringify(revisions));
  renderRevisions(revisions);
}

function renderRevisions(revisions) {
  elements.revisionList.innerHTML = "";

  revisions.slice(0, 6).forEach((revision) => {
    const item = document.createElement("article");
    item.className = "revision-item";
    item.innerHTML = `
      <strong>${revision.title}</strong>
      <span>${revision.timestamp}</span>
      <p>${revision.note}</p>
    `;
    elements.revisionList.appendChild(item);
  });
}
