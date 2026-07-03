const state = {
  felJson: null,
  pdbText: "",
  selectedFelFile: null,
  selectedPdbFile: null,
  scores: [],
  viewer: null,
  selectedChain: "A",
  residueOffset: 0,
  mode: "omega",
  threshold: 0.1,
  significanceFilter: "all",
  showUnmapped: true,
};

const defaultStructure = `./data/${window.FELMAP3D_DEFAULT_STRUCTURE || "structure.pdb"}`;
const defaultFel = `./data/${window.FELMAP3D_DEFAULT_FEL || "example.fel.json"}`;
const defaultLabel = window.FELMAP3D_DEFAULT_LABEL || "default spike dataset";

const els = {
  felFile: document.querySelector("#fel-file"),
  structureFile: document.querySelector("#structure-file"),
  loadButton: document.querySelector("#load-button"),
  clearButton: document.querySelector("#clear-button"),
  chainId: document.querySelector("#chain-id"),
  residueOffset: document.querySelector("#residue-offset"),
  modeSelect: document.querySelector("#mode-select"),
  threshold: document.querySelector("#threshold"),
  significanceFilter: document.querySelector("#significance-filter"),
  showUnmapped: document.querySelector("#show-unmapped"),
  renderButton: document.querySelector("#render-button"),
  legend: document.querySelector("#legend"),
  table: document.querySelector("#site-table"),
  tooltip: document.querySelector("#tooltip"),
  download: document.querySelector(".download"),
};

async function init() {
  state.viewer = $3Dmol.createViewer("viewer", { backgroundColor: "#101828" });
  bindControls();
  renderLegend();

  try {
    state.felJson = await fetchJson(defaultFel);
    state.pdbText = await fetchText(defaultStructure);
    renderFromInputs();
    els.tooltip.value = `Showing ${defaultLabel}`;
  } catch (error) {
    els.tooltip.value = "Upload a HyPhy FEL JSON file and PDB structure to begin.";
  }
}

function bindControls() {
  els.felFile.addEventListener("change", async (event) => {
    state.selectedFelFile = event.target.files[0] || null;
    updateLoadButton();
  });

  els.structureFile.addEventListener("change", async (event) => {
    state.selectedPdbFile = event.target.files[0] || null;
    updateLoadButton();
  });

  els.loadButton.addEventListener("click", async () => {
    try {
      await loadUploadedFiles();
    } catch (error) {
      els.tooltip.value = error.message;
    }
  });

  els.clearButton.addEventListener("click", () => {
    clearPage();
  });

  els.renderButton.addEventListener("click", () => {
    try {
      renderFromInputs();
    } catch (error) {
      els.tooltip.value = error.message;
    }
  });

  els.chainId.addEventListener("input", () => {
    state.selectedChain = els.chainId.value.trim() || "A";
  });

  els.residueOffset.addEventListener("input", () => {
    state.residueOffset = Number.parseInt(els.residueOffset.value || "0", 10) || 0;
  });

  els.modeSelect.addEventListener("change", () => {
    state.mode = els.modeSelect.value;
    renderAll();
  });

  els.threshold.addEventListener("input", () => {
    state.threshold = Number(els.threshold.value || "0.1");
    if (state.felJson) {
      state.scores = parseHyPhyFEL(state.felJson, state.selectedChain, state.residueOffset, state.threshold);
    }
    renderAll();
  });

  els.significanceFilter.addEventListener("change", () => {
    state.significanceFilter = els.significanceFilter.value;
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

function updateLoadButton() {
  const ready = Boolean(state.selectedFelFile && state.selectedPdbFile);
  els.loadButton.disabled = !ready;
  if (ready) {
    els.tooltip.value = `Ready to load ${state.selectedFelFile.name} and ${state.selectedPdbFile.name}`;
  } else if (state.selectedFelFile || state.selectedPdbFile) {
    els.tooltip.value = "Choose both a HyPhy FEL JSON file and a PDB structure.";
  }
}

async function loadUploadedFiles() {
  if (!state.selectedFelFile || !state.selectedPdbFile) {
    throw new Error("Choose both a HyPhy FEL JSON file and a PDB structure before loading.");
  }

  state.felJson = JSON.parse(await state.selectedFelFile.text());
  state.pdbText = await state.selectedPdbFile.text();
  renderFromInputs();
  els.tooltip.value = `Loaded ${state.selectedFelFile.name} and ${state.selectedPdbFile.name}`;
}

function clearPage() {
  state.felJson = null;
  state.pdbText = "";
  state.selectedFelFile = null;
  state.selectedPdbFile = null;
  state.scores = [];
  els.felFile.value = "";
  els.structureFile.value = "";
  els.tooltip.value = "Cleared. Choose a FEL JSON file and PDB structure to load.";
  els.table.replaceChildren();
  updateLoadButton();
  if (state.viewer) {
    state.viewer.clear();
    state.viewer.render();
  }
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

function renderFromInputs() {
  state.selectedChain = els.chainId.value.trim() || "A";
  state.residueOffset = Number.parseInt(els.residueOffset.value || "0", 10) || 0;
  state.threshold = Number(els.threshold.value || "0.1");
  state.significanceFilter = els.significanceFilter.value;

  if (!state.felJson || !state.pdbText) {
    throw new Error("Please upload both a HyPhy FEL JSON file and a PDB file.");
  }

  state.scores = parseHyPhyFEL(state.felJson, state.selectedChain, state.residueOffset, state.threshold);
  renderAll();
}

function parseHyPhyFEL(felJson, chain, residueOffset, pThreshold) {
  if (!felJson.MLE || !felJson.MLE.headers || !felJson.MLE.content) {
    throw new Error("Could not find MLE.headers or MLE.content in the FEL JSON.");
  }

  const headers = felJson.MLE.headers.map(normalizeHeader);
  const alphaIndex = findColumn(headers, [["alpha"], ["synonymous", "rate"]]);
  const betaIndex = findColumn(headers, [["beta"], ["non-synonymous"], ["nonsynonymous"]]);
  const pIndex = findColumn(headers, [["p-value"], ["p value"], [" p "]]);
  const qIndex = findColumn(headers, [["q-value"], ["q value"]]);

  if (alphaIndex < 0 || betaIndex < 0) {
    throw new Error("Could not identify alpha and beta columns in the FEL JSON.");
  }

  const partitions = Object.keys(felJson.MLE.content);
  if (partitions.length === 0) {
    throw new Error("No FEL sitewise content found.");
  }

  const rows = felJson.MLE.content[partitions[0]];
  const pValues = rows.map((row) => numberOrNull(row[pIndex]));
  const qValues = qIndex >= 0 ? rows.map((row) => numberOrNull(row[qIndex])) : benjaminiHochberg(pValues);

  return rows.map((row, index) => {
    const felSite = index + 1;
    const alpha = numberOrNull(row[alphaIndex]) ?? 0;
    const beta = numberOrNull(row[betaIndex]) ?? 0;
    const omega = alpha > 0 ? beta / alpha : beta > 0 ? Number.POSITIVE_INFINITY : null;
    const pValue = pValues[index];
    const qValue = qValues[index];
    const pdbResidue = String(felSite + residueOffset);
    const selectionClass = classifySite(alpha, beta, pValue, pThreshold);

    return {
      fel_site: felSite,
      chain,
      pdb_residue: pdbResidue,
      alpha,
      beta,
      omega: Number.isFinite(omega) ? omega : 999,
      p_value: pValue,
      q_value: qValue,
      selection_class: selectionClass,
    };
  });
}

function normalizeHeader(header) {
  if (Array.isArray(header)) {
    return header.join(" ").toLowerCase();
  }
  if (typeof header === "object" && header !== null) {
    return Object.values(header).join(" ").toLowerCase();
  }
  return ` ${String(header).toLowerCase()} `;
}

function findColumn(headers, termSets) {
  return headers.findIndex((header) =>
    termSets.some((terms) => terms.every((term) => header.includes(term.toLowerCase()))),
  );
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function benjaminiHochberg(pValues) {
  const indexed = pValues.map((p, index) => ({ p, index })).filter((item) => item.p !== null);
  const out = Array(pValues.length).fill(null);
  let running = 1;

  indexed
    .sort((a, b) => a.p - b.p)
    .map((item, rank) => ({ ...item, rank: rank + 1 }))
    .reverse()
    .forEach((item) => {
      running = Math.min(running, (item.p * indexed.length) / item.rank);
      out[item.index] = Math.min(running, 1);
    });

  return out;
}

function classifySite(alpha, beta, pValue, threshold) {
  if (pValue === null || pValue > threshold) return "neutral";
  if (beta > alpha) return "diversifying";
  if (alpha > beta) return "purifying";
  return "neutral";
}

function renderAll() {
  renderLegend();
  renderStructure();
  renderTable("omega");
  updateDownload();
}

function renderStructure() {
  if (!state.viewer || !state.pdbText) return;
  const scores = visibleScores();

  state.viewer.clear();
  state.viewer.addModel(state.pdbText, "pdb");
  state.viewer.setStyle({}, {});

  if (state.showUnmapped) {
    state.viewer.setStyle({}, { cartoon: { color: "#9aa4b2", opacity: 0.35 } });
  }

  state.viewer.setStyle({ chain: state.selectedChain }, { cartoon: { color: "#d0d5dd", opacity: 0.6 } });

  for (const score of scores) {
    const color = colorFor(score);
    state.viewer.setStyle(
      { chain: score.chain, resi: normalizeResidue(score.pdb_residue) },
      {
        cartoon: { color, opacity: 1 },
        stick: { color, radius: 0.15 },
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

function visibleScores() {
  return scoresForChain().filter((score) => isVisibleBySignificance(score));
}

function isVisibleBySignificance(score) {
  if (state.significanceFilter === "all") return true;
  const value = score[state.significanceFilter];
  return value !== null && value !== undefined && value <= state.threshold;
}

function scoreForAtom(atom) {
  return visibleScores().find((score) => score.chain === atom.chain && String(score.pdb_residue) === String(atom.resi));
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
  const value = Math.log2(omega);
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
  const rows = [
    ["#2f65b0", "omega < 1"],
    ["#f8fafc", "omega near 1"],
    ["#c7362f", "omega > 1"],
    ["#d9a441", "significant diversifying"],
    ["#7c3fa1", "significant purifying"],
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
  const rows = visibleScores()
    .slice()
    .sort((a, b) => numericValue(b[sortKey]) - numericValue(a[sortKey]));

  if (!rows.length) {
    const empty = document.createElement("tr");
    empty.className = "empty-row";
    empty.innerHTML = `<td colspan="5">No sites match the current significance filter.</td>`;
    els.table.replaceChildren(empty);
    return;
  }

  els.table.replaceChildren(
    ...rows.map((score) => {
      const row = document.createElement("tr");
      row.title = tooltipFor(score);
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

function updateDownload() {
  if (!els.download || !state.scores.length) return;
  const fields = ["fel_site", "chain", "pdb_residue", "alpha", "beta", "omega", "p_value", "q_value", "selection_class"];
  const lines = [
    fields.join(","),
    ...state.scores.map((score) => fields.map((field) => csvCell(score[field])).join(",")),
  ];
  const blob = new Blob([`${lines.join("\n")}\n`], { type: "text/csv" });
  if (els.download.dataset.url) {
    URL.revokeObjectURL(els.download.dataset.url);
  }
  const url = URL.createObjectURL(blob);
  els.download.dataset.url = url;
  els.download.href = url;
}

function csvCell(value) {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

init().catch((error) => {
  els.tooltip.value = error.message;
  console.error(error);
});
