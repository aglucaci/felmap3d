const state = {
  scores: [],
  structureText: "",
  viewer: null,
  model: null,
  selectedChain: "",
  mode: "omega",
  threshold: 0.1,
  showUnmapped: true,
};

const defaultStructure = `./data/${window.FELMAP3D_DEFAULT_STRUCTURE || "structure.pdb"}`;

const els = {
  scoresFile: document.querySelector("#scores-file"),
  structureFile: document.querySelector("#structure-file"),
  chainSelect: document.querySelector("#chain-select"),
  modeSelect: document.querySelector("#mode-select"),
  threshold: document.querySelector("#threshold"),
  showUnmapped: document.querySelector("#show-unmapped"),
  legend: document.querySelector("#legend"),
  table: document.querySelector("#site-table"),
  tooltip: document.querySelector("#tooltip"),
};

async function init() {
  state.viewer = $3Dmol.createViewer("viewer", { backgroundColor: "#101828" });
  state.scores = await fetchJson("./data/scores.json");
  state.structureText = await fetchText(defaultStructure);
  bindControls();
  renderAll();
}

function bindControls() {
  els.scoresFile.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    state.scores = JSON.parse(await file.text());
    renderAll();
  });

  els.structureFile.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    state.structureText = await file.text();
    renderStructure();
  });

  els.chainSelect.addEventListener("change", () => {
    state.selectedChain = els.chainSelect.value;
    renderAll();
  });

  els.modeSelect.addEventListener("change", () => {
    state.mode = els.modeSelect.value;
    renderAll();
  });

  els.threshold.addEventListener("input", () => {
    state.threshold = Number(els.threshold.value);
    renderAll();
  });

  els.showUnmapped.addEventListener("change", () => {
    state.showUnmapped = els.showUnmapped.checked;
    renderStructure();
  });

  document.querySelectorAll("[data-sort]").forEach((button) => {
    button.addEventListener("click", () => {
      renderTable(button.dataset.sort);
    });
  });
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}`);
  return response.json();
}

async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}`);
  return response.text();
}

function renderAll() {
  const chains = [...new Set(state.scores.map((score) => score.chain))].sort();
  if (!state.selectedChain || !chains.includes(state.selectedChain)) {
    state.selectedChain = chains[0] || "";
  }
  els.chainSelect.replaceChildren(...chains.map((chain) => new Option(chain, chain, chain === state.selectedChain)));
  renderLegend();
  renderStructure();
  renderTable("omega");
}

function renderStructure() {
  const format = defaultStructure.endsWith(".cif") ? "cif" : "pdb";
  const scores = scoresForChain();

  state.viewer.clear();
  state.model = state.viewer.addModel(state.structureText, format);
  state.viewer.setStyle({}, {});
  if (state.showUnmapped) {
    state.viewer.setStyle({}, { cartoon: { color: "#9aa4b2", opacity: 0.35 } });
  }
  state.viewer.setStyle({ chain: state.selectedChain }, { cartoon: { color: "#d0d5dd", opacity: 0.55 } });

  for (const score of scores) {
    state.viewer.setStyle(
      { chain: score.chain, resi: normalizeResidue(score.pdb_residue) },
      {
        cartoon: { color: colorFor(score), opacity: 1 },
        stick: { color: colorFor(score), radius: 0.16 },
      },
    );
  }

  state.viewer.setHoverable(
    {},
    true,
    (atom) => {
      const score = scoreForAtom(atom);
      els.tooltip.value = score ? tooltipFor(score) : `${atom.chain || ""}:${atom.resi || ""}`;
    },
    () => {
      els.tooltip.value = "";
    },
  );

  state.viewer.zoomTo({ chain: state.selectedChain });
  state.viewer.render();
}

function scoresForChain() {
  return state.scores.filter((score) => score.chain === state.selectedChain);
}

function scoreForAtom(atom) {
  return state.scores.find((score) => score.chain === atom.chain && String(score.pdb_residue) === String(atom.resi));
}

function normalizeResidue(residue) {
  const parsed = Number.parseInt(String(residue), 10);
  return Number.isFinite(parsed) ? parsed : residue;
}

function colorFor(score) {
  if (state.mode === "selection_class") {
    const metric = score.q_value ?? score.p_value ?? 1;
    if (metric <= state.threshold && score.selection_class === "diversifying") return "#d9a441";
    if (metric <= state.threshold && score.selection_class === "purifying") return "#7c3fa1";
    if (score.selection_class === "diversifying") return "#c7362f";
    if (score.selection_class === "purifying") return "#2f65b0";
    return "#f8fafc";
  }

  if (state.mode === "p_value" || state.mode === "q_value") {
    const value = score[state.mode];
    if (value == null) return "#9aa4b2";
    if (value <= state.threshold) return "#d9a441";
    return interpolate("#f8fafc", "#667085", clamp(value, 0, 1));
  }

  const omega = Math.max(score.omega || 0, 0.000001);
  const value = state.mode === "logomega" ? Math.log2(omega) : Math.log2(omega);
  if (value < 0) return interpolate("#f8fafc", "#2f65b0", clamp(Math.abs(value) / 4, 0, 1));
  return interpolate("#f8fafc", "#c7362f", clamp(value / 4, 0, 1));
}

function interpolate(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const rgb = ca.map((channel, i) => Math.round(channel + (cb[i] - channel) * t));
  return `#${rgb.map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

function hexToRgb(hex) {
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function renderLegend() {
  const rows =
    state.mode === "selection_class"
      ? [
          ["#d9a441", "significant diversifying"],
          ["#7c3fa1", "significant purifying"],
          ["#c7362f", "diversifying"],
          ["#2f65b0", "purifying"],
          ["#9aa4b2", "unmapped"],
        ]
      : [
          ["#2f65b0", "omega < 1"],
          ["#f8fafc", "omega near 1"],
          ["#c7362f", "omega > 1"],
          ["#d9a441", "significant p/q"],
          ["#9aa4b2", "unmapped"],
        ];

  els.legend.replaceChildren(
    ...rows.map(([color, label]) => {
      const row = document.createElement("div");
      row.className = "legend-row";
      row.innerHTML = `<span class="swatch" style="background:${color}"></span><span>${label}</span>`;
      return row;
    }),
  );
}

function renderTable(sortKey) {
  const rows = scoresForChain()
    .slice()
    .sort((a, b) => (numericValue(b[sortKey]) - numericValue(a[sortKey])));

  els.table.replaceChildren(
    ...rows.map((score) => {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${score.fel_site}</td>
        <td>${score.chain}:${score.pdb_residue}</td>
        <td>${fmt(score.omega)}</td>
        <td>${fmt(score.p_value)}</td>
        <td>${fmt(score.q_value)}</td>
      `;
      row.addEventListener("click", () => zoomToScore(score));
      return row;
    }),
  );
}

function numericValue(value) {
  return value == null || Number.isNaN(Number(value)) ? Number.NEGATIVE_INFINITY : Number(value);
}

function fmt(value) {
  if (value == null) return "";
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  if (n >= 100) return n.toFixed(1);
  if (n >= 10) return n.toFixed(2);
  if (n >= 1) return n.toFixed(3);
  return n.toPrecision(3);
}

function tooltipFor(score) {
  return `Chain ${score.chain} residue ${score.pdb_residue} | FEL ${score.fel_site} | alpha ${fmt(score.alpha)} | beta ${fmt(score.beta)} | omega ${fmt(score.omega)} | p ${fmt(score.p_value)} | q ${fmt(score.q_value)}`;
}

function zoomToScore(score) {
  state.viewer.zoomTo({ chain: score.chain, resi: normalizeResidue(score.pdb_residue) });
  els.tooltip.value = tooltipFor(score);
  state.viewer.render();
}

init().catch((error) => {
  els.tooltip.value = error.message;
  console.error(error);
});
