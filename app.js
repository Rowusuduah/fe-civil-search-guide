const data = window.FE_CIVIL_SITE_DATA;

if (!data || !data.rankings || !data.memorize40 || !data.masterDataset) {
  document.body.innerHTML = `
    <div style="max-width:480px;margin:80px auto;padding:32px;text-align:center;font-family:sans-serif;">
      <h2 style="color:#c0392b;">Failed to load data</h2>
      <p style="color:#5e6b74;">The data file could not be loaded. Make sure <code>data.js</code> is in the same directory as this page.</p>
    </div>`;
  throw new Error("FE_CIVIL_SITE_DATA missing or malformed");
}

const tabButtons = [...document.querySelectorAll(".tab-button")];
const tabPanels = [...document.querySelectorAll(".tab-panel")];

const tabMeta = {
  overview: { render: renderOverview },
  memorize: { render: renderMemorize },
  keywords: { render: () => renderRanking(
    "tab-keywords",
    "Top 100 Search Terms",
    "Curated exact-word searches to reach the right handbook location quickly.",
    data.rankings.top_keywords
  )},
  formulas: { render: () => renderRanking(
    "tab-formulas",
    "Top 50 Formula Terms",
    "Best formula-style searches when questions hinge on equation names, method names, or model names.",
    data.rankings.top_formulas
  )},
  symbols: { render: renderSymbols },
  tables: { render: () => renderRanking(
    "tab-tables",
    "Top 30 Table / Chart Searches",
    "High-value table, chart, and diagram searches for visual handbook lookup.",
    data.rankings.top_tables
  )},
  structure: { render: renderStructure },
  dataset: { render: renderDataset },
  qa: { render: renderQA },
};

const renderedTabs = new Set();

const curatedJumpItems = [
  ...(data.rankings.top_keywords || []).map((item) => ({ ...item, tab: "keywords", jumpKey: item.keyword })),
  ...(data.rankings.top_formulas || []).map((item) => ({ ...item, tab: "formulas", jumpKey: item.keyword })),
  ...(data.rankings.top_tables || []).map((item) => ({ ...item, tab: "tables", jumpKey: item.keyword })),
  ...(data.rankings.top_symbols || []).map((item) => ({ ...item, tab: "symbols", jumpKey: item.symbol })),
  ...data.memorize40.map((item) => ({
    tab: "memorize",
    jumpKey: item.search_term,
    concept: item.topic,
    subject: item.subject,
    handbook_section: item.page_range,
    page_range: item.page_range,
  })),
];

const toastRoot = document.createElement("div");
toastRoot.className = "toast-stack";
document.body.appendChild(toastRoot);

function debounce(fn, ms) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), ms);
  };
}

tabButtons.forEach((button) => {
  button.addEventListener("click", () => activateTab(button.dataset.tab, { updateHash: true }));
});

document.addEventListener("click", async (event) => {
  const copyButton = event.target.closest("[data-copy-term]");
  if (copyButton) {
    const ok = await copyText(copyButton.dataset.copyTerm);
    showToast(ok ? `Copied "${copyButton.dataset.copyTerm}"` : "Copy failed — try manually");
    return;
  }

  const focusButton = event.target.closest("[data-focus-term]");
  if (focusButton) {
    focusDataset(focusButton.dataset.focusTerm, focusButton.dataset.focusSubject || "");
    return;
  }

  const tabButton = event.target.closest("[data-open-tab]");
  if (tabButton) {
    activateTab(tabButton.dataset.openTab, { updateHash: true });
    return;
  }

  const jumpButton = event.target.closest("[data-jump-term]");
  if (jumpButton) {
    const term = jumpButton.dataset.jumpTerm;
    const subject = jumpButton.dataset.jumpSubject || "";
    const tab = jumpButton.dataset.jumpTab || "dataset";
    closeJumpSearch();
    if (tab === "dataset") {
      focusDataset(term, subject);
    } else {
      activateTab(tab, { updateHash: true });
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }
});

window.addEventListener("hashchange", () => {
  const tab = parseHashTab();
  if (tab) activateTab(tab, { updateHash: false });
});

document.getElementById("open-jump-search").addEventListener("click", openJumpSearch);
document.getElementById("close-jump-search").addEventListener("click", closeJumpSearch);
document.getElementById("close-jump-search-button").addEventListener("click", closeJumpSearch);
document.getElementById("jump-input").addEventListener("input", debounce(renderJumpResults, 120));
document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openJumpSearch();
  }
  if (event.key === "Escape" && !document.getElementById("search-drawer").hidden) {
    closeJumpSearch();
  }
});

function parseHashTab() {
  const hash = window.location.hash.replace(/^#/, "");
  if (!hash) return "overview";
  const [tab] = hash.split(":");
  return tabMeta[tab] ? tab : "overview";
}

function ensureRendered(name) {
  if (renderedTabs.has(name)) return;
  renderedTabs.add(name);
  const meta = tabMeta[name];
  if (meta?.render) meta.render();
}

function activateTab(name, options = { updateHash: true }) {
  if (!tabMeta[name]) return;
  ensureRendered(name);
  tabButtons.forEach((button) => {
    const isActive = button.dataset.tab === name;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });
  tabPanels.forEach((panel) => panel.classList.toggle("active", panel.id === `tab-${name}`));
  if (options.updateHash) {
    window.history.replaceState(null, "", `#${name}`);
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function normalize(value) {
  return String(value ?? "")
    .toLowerCase()
    .replaceAll("\u2019", "'")
    .replaceAll("\u2014", "-")
    .replaceAll("\u2013", "-");
}

function metaChips(parts) {
  return parts
    .filter(Boolean)
    .map((part) => `<span>${escapeHtml(part)}</span>`)
    .join("");
}

function actionRow(term, subject = "") {
  return `
    <div class="rank-actions">
      <button class="mini-action primary" type="button" data-copy-term="${escapeHtml(term)}">Copy Term</button>
      <button
        class="mini-action subtle"
        type="button"
        data-focus-term="${escapeHtml(term)}"
        data-focus-subject="${escapeHtml(subject)}"
      >
        Open In Dataset
      </button>
    </div>
  `;
}

function inlineCode(value) {
  return `<code class="inline-code">${escapeHtml(value)}</code>`;
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}

  try {
    const helper = document.createElement("textarea");
    helper.value = text;
    helper.style.position = "fixed";
    helper.style.opacity = "0";
    document.body.appendChild(helper);
    helper.select();
    const ok = document.execCommand("copy");
    helper.remove();
    return ok;
  } catch {
    return false;
  }
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  toastRoot.appendChild(toast);
  requestAnimationFrame(() => requestAnimationFrame(() => toast.classList.add("visible")));
  setTimeout(() => {
    toast.classList.remove("visible");
    setTimeout(() => toast.remove(), 220);
  }, 1800);
}

function simpleMarkdownToHtml(text) {
  const lines = text.split(/\r?\n/);
  let inList = false;
  const html = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) {
        html.push("</ul>");
        inList = false;
      }
      continue;
    }
    if (line.startsWith("# ")) {
      if (inList) html.push("</ul>");
      inList = false;
      html.push(`<h2>${escapeHtml(line.slice(2))}</h2>`);
      continue;
    }
    if (line.startsWith("## ")) {
      if (inList) html.push("</ul>");
      inList = false;
      html.push(`<h3>${escapeHtml(line.slice(3))}</h3>`);
      continue;
    }
    if (line.startsWith("- ")) {
      if (!inList) {
        html.push("<ul>");
        inList = true;
      }
      html.push(`<li>${escapeHtml(line.slice(2))}</li>`);
      continue;
    }
    if (inList) {
      html.push("</ul>");
      inList = false;
    }
    html.push(`<p>${escapeHtml(line)}</p>`);
  }
  if (inList) html.push("</ul>");
  return html.join("");
}

function renderHero() {
  const summary = data.summary || {};
  const heroStats = document.getElementById("hero-stats");
  heroStats.innerHTML = [
    ["Dataset Entries", (summary.dataset_entries || 0).toLocaleString()],
    ["Mapped Sections", String(summary.structure_sections || 0)],
    ["Memorize-First Terms", String(data.memorize40.length)],
  ]
    .map(
      ([label, value]) => `
        <article class="stat-card">
          <div class="stat-value">${escapeHtml(value)}</div>
          <div class="stat-label">${escapeHtml(label)}</div>
        </article>`
    )
    .join("");

  document.getElementById("hero-badges").innerHTML = [
    "Curated FE Civil rankings",
    "1,894 searchable entries",
    "Top 30 symbol lookups",
    "Mobile-friendly dataset cards",
  ]
    .map((label) => `<span class="pill">${escapeHtml(label)}</span>`)
    .join("");

  const launchCards = [
    {
      tab: "memorize",
      title: "Memorize 40",
      copy: "Start with the exact searches most worth remembering before exam day.",
      meta: "Best first-stop study sheet",
    },
    {
      tab: "keywords",
      title: "Curated Top 100",
      copy: "Balanced across geotech, structural, water, transportation, surveying, and construction.",
      meta: "Fast handbook lookup bank",
    },
    {
      tab: "symbols",
      title: "Symbol Moves",
      copy: "Use notation like Q=CiA, Mc/I, VQ/It, and \u03C3'=\u03C3-u when symbols are faster than names.",
      meta: "Notation-first shortcuts",
    },
    {
      tab: "dataset",
      title: "Master Dataset",
      copy: "Search the full concept library with subject filters and mobile cards.",
      meta: "Deep search mode",
    },
  ];

  document.getElementById("launch-strip").innerHTML = launchCards
    .map(
      (card) => `
        <button class="launch-card" type="button" data-open-tab="${card.tab}">
          <div class="launch-title">${escapeHtml(card.title)}</div>
          <div class="launch-copy">${escapeHtml(card.copy)}</div>
          <div class="launch-meta">${escapeHtml(card.meta)}</div>
        </button>`
    )
    .join("");
}

function renderOverview() {
  const panel = document.getElementById("tab-overview");
  const subjectCounts = countBy(data.masterDataset, "subject");
  const topSubjects = Object.entries(subjectCounts).sort((a, b) => b[1] - a[1]);
  const maxSubjectCount = topSubjects[0]?.[1] || 1;

  panel.innerHTML = `
    <div class="panel-header">
      <div>
        <h2>Mission Control</h2>
        <p>Use the overview to orient fast, jump by priority, and download the underlying assets.</p>
      </div>
      <button class="action-button" type="button" data-open-tab="memorize">Open Memorize 40</button>
    </div>
    <div class="grid three">
      <article class="card soft">
        <h3>Recommended Study Sequence</h3>
        <div class="downloads">
          <button class="download-link" type="button" data-open-tab="memorize">
            <span>1. Memorize 40</span>
            <span class="muted">start</span>
          </button>
          <button class="download-link" type="button" data-open-tab="keywords">
            <span>2. Curated Top 100</span>
            <span class="muted">expand</span>
          </button>
          <button class="download-link" type="button" data-open-tab="symbols">
            <span>3. Symbol Searches</span>
            <span class="muted">speed</span>
          </button>
          <button class="download-link" type="button" data-open-tab="dataset">
            <span>4. Master Dataset</span>
            <span class="muted">search</span>
          </button>
        </div>
      </article>
      <article class="card warm">
        <h3>Subject Atlas</h3>
        <div class="subject-atlas">
          ${topSubjects
            .slice(0, 8)
            .map(
              ([subject, count]) => `
                <div class="subject-row">
                  <div class="subject-meta">
                    <span class="subject-name">${escapeHtml(subject)}</span>
                    <span class="muted">${count}</span>
                  </div>
                  <div class="subject-bar">
                    <div class="subject-bar-fill" style="width:${Math.max(
                      10,
                      (count / maxSubjectCount) * 100
                    )}%"></div>
                  </div>
                </div>`
            )
            .join("")}
        </div>
      </article>
      <article class="card">
        <h3>Fast Rules</h3>
        <div class="downloads">
          <div class="bullet-item">
            <strong>Search exact handbook wording.</strong>
            <span class="muted">The site preserves handbook-native phrasing whenever possible.</span>
          </div>
          <div class="bullet-item">
            <strong>Prefer unique terms over broad subjects.</strong>
            <span class="muted">Search ${inlineCode("vertical curves")}, not ${inlineCode("transportation")}.</span>
          </div>
          <div class="bullet-item">
            <strong>Use symbols when they are shorter and more unique.</strong>
            <span class="muted">Examples: ${inlineCode("Q=CiA")}, ${inlineCode("Mc/I")}, ${inlineCode("\u03C3'=\u03C3-u")}, and ${inlineCode("PHF")}.</span>
          </div>
        </div>
      </article>
    </div>
    <div class="grid two" style="margin-top:16px;">
      <article class="card">
        <h3>Downloads</h3>
        <div class="downloads">
          ${(data.downloads || [])
            .map(
              (file) => `
                <a class="download-link" href="./${encodeURIComponent(file.href)}">
                  <span>${escapeHtml(file.name)}</span>
                  <span class="muted">open</span>
                </a>`
            )
            .join("")}
        </div>
      </article>
      <article class="card">
        <h3>Sources</h3>
        <div class="downloads">
          ${(data.sources || [])
            .filter((source) => /^https?:\/\//.test(source.url) || source.url.startsWith("./") || source.url.startsWith("../"))
            .map(
              (source) => `
                <a class="source-link" href="${escapeHtml(source.url)}">
                  <span>${escapeHtml(source.label)}</span>
                  <span class="muted">link</span>
                </a>`
            )
            .join("")}
        </div>
      </article>
    </div>
  `;
}

function renderMemorize() {
  const panel = document.getElementById("tab-memorize");
  const groups = groupBy(data.memorize40, "subject");
  const orderedSubjects = [
    "Water Resources and Environmental Engineering",
    "Fluid Mechanics",
    "Geotechnical Engineering",
    "Structural Engineering",
    "Transportation Engineering",
    "Surveying",
    "Construction Engineering",
    "Engineering Economics",
    "Statics",
    "Mathematics and Statistics",
  ];

  panel.innerHTML = `
    <div class="panel-header">
      <div>
        <h2>Memorize 40</h2>
        <p>These are the first-search terms worth committing to memory before exam day.</p>
      </div>
    </div>
    <div class="grid two">
      ${orderedSubjects
        .filter((subject) => groups[subject]?.length)
        .map(
          (subject) => `
            <article class="card soft">
              <h3>${escapeHtml(subject)}</h3>
              <div class="rank-list" style="margin-top:12px;">
                ${groups[subject]
                  .map(
                    (item) => `
                      <article class="rank-item">
                        <div class="rank-head">
                          <span class="rank-number">${item.rank}</span>
                          <span class="rank-title">${escapeHtml(item.search_term)}</span>
                        </div>
                        <div class="muted">${escapeHtml(item.topic)}</div>
                        <div class="meta">${metaChips([item.page_range])}</div>
                        ${actionRow(item.search_term, item.subject)}
                      </article>`
                  )
                  .join("")}
              </div>
            </article>`
        )
        .join("")}
    </div>
  `;
}

function renderRanking(panelId, title, description, list, key = "keyword") {
  const panel = document.getElementById(panelId);
  panel.innerHTML = `
    <div class="panel-header">
      <div>
        <h2>${escapeHtml(title)}</h2>
        <p>${escapeHtml(description)}</p>
      </div>
    </div>
    <div class="rank-list">
      ${(list || [])
        .map(
          (item, index) => `
            <article class="rank-item">
              <div class="rank-head">
                <span class="rank-number">${index + 1}</span>
                <span class="rank-title">${escapeHtml(item[key])}</span>
              </div>
              <div class="rank-concept">${escapeHtml(item.concept)}</div>
              <div class="meta">${metaChips([item.subject, item.handbook_section, item.page_range])}</div>
              ${item.notes ? `<div class="muted">${escapeHtml(item.notes)}</div>` : ""}
              ${actionRow(item[key], item.subject)}
            </article>`
        )
        .join("")}
    </div>
  `;
}

function renderSymbols() {
  const panel = document.getElementById("tab-symbols");
  panel.innerHTML = `
    <div class="panel-header">
      <div>
        <h2>Symbol Searches</h2>
        <p>Use notation-first lookups when a symbol is shorter, cleaner, or more unique than the formula name.</p>
      </div>
    </div>
    <div class="symbol-list">
      ${(data.rankings.top_symbols || [])
        .map(
          (item, index) => `
            <article class="symbol-item">
              <div class="symbol-head">
                <span class="symbol-number">${index + 1}</span>
                <span class="symbol-title">${escapeHtml(item.symbol)}</span>
              </div>
              <div class="rank-concept">${escapeHtml(item.concept)}</div>
              <div class="meta">${metaChips([item.subject, item.handbook_section, item.page_range])}</div>
              ${actionRow(item.symbol, item.subject)}
            </article>`
        )
        .join("")}
    </div>
  `;
}

function renderStructure() {
  const panel = document.getElementById("tab-structure");
  panel.innerHTML = `
    <div class="panel-header">
      <div>
        <h2>Structure Map</h2>
        <p>Section-by-section handbook map showing page ranges, major topic clusters, and formula density cues.</p>
      </div>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Section</th>
            <th>Pages</th>
            <th>Major Topics</th>
            <th>Important Formulas Present</th>
          </tr>
        </thead>
        <tbody>
          ${(data.structureMap || [])
            .map(
              (row) => `
                <tr>
                  <td>${escapeHtml(row["Section Name"])}</td>
                  <td class="mono">${escapeHtml(row["Page Range"])}</td>
                  <td>${escapeHtml(row["Major Topics"])}</td>
                  <td>${escapeHtml(row["Important Formulas Present"])}</td>
                </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderDataset() {
  const panel = document.getElementById("tab-dataset");
  panel.innerHTML = `
    <div class="panel-header">
      <div>
        <h2>Master Dataset</h2>
        <p>Search across concepts, alternate terms, symbol terms, subjects, sections, page ranges, and notes.</p>
      </div>
      <button class="action-button subtle" type="button" id="clear-dataset-filters">Clear Filters</button>
    </div>
    <div class="controls">
      <input id="dataset-search" type="search" maxlength="200" placeholder="Search Manning's equation, PHF, effective stress, Q=CiA..." />
      <select id="dataset-subject">
        <option value="">All subjects</option>
        ${[...new Set(data.masterDataset.map((row) => row.subject).filter(Boolean))]
          .sort()
          .map((subject) => `<option value="${escapeHtml(subject)}">${escapeHtml(subject)}</option>`)
          .join("")}
      </select>
    </div>
    <p class="result-count" id="dataset-count"></p>
    <div class="dataset-cards" id="dataset-cards"></div>
    <div class="table-wrap dataset-table">
      <table>
        <thead>
          <tr>
            <th>Primary Search Term</th>
            <th>Concept</th>
            <th>Subject</th>
            <th>Section</th>
            <th>Pages</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody id="dataset-body"></tbody>
      </table>
    </div>
  `;

  const searchInput = document.getElementById("dataset-search");
  const subjectSelect = document.getElementById("dataset-subject");
  const count = document.getElementById("dataset-count");
  const body = document.getElementById("dataset-body");
  const cards = document.getElementById("dataset-cards");
  const clearButton = document.getElementById("clear-dataset-filters");

  const renderRows = () => {
    const query = searchInput.value.trim().toLowerCase();
    const subject = subjectSelect.value;
    let filtered = data.masterDataset.filter((row) => {
      const matchesSubject = !subject || row.subject === subject;
      if (!matchesSubject) return false;
      if (!query) return true;
      const haystack = [
        row.subject || "",
        row.concept || "",
        row.primary_search_term || "",
        (row.alternate_terms || []).join(" "),
        (row.symbol_terms || []).join(" "),
        row.handbook_section || "",
        row.page_range || "",
        row.notes || "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });

    const totalMatches = filtered.length;
    count.textContent = `${totalMatches.toLocaleString()} matching entries${totalMatches > 250 ? " (showing first 250)" : ""}`;
    filtered = filtered.slice(0, 250);

    body.innerHTML = filtered
      .map(
        (row) => `
          <tr>
            <td class="mono">${escapeHtml(row.primary_search_term)}</td>
            <td>${escapeHtml(row.concept)}</td>
            <td>${escapeHtml(row.subject)}</td>
            <td>${escapeHtml(row.handbook_section)}</td>
            <td class="mono">${escapeHtml(row.page_range)}</td>
            <td>${escapeHtml(row.notes)}</td>
          </tr>`
      )
      .join("");

    cards.innerHTML = filtered
      .map(
        (row) => `
          <article class="dataset-card">
            <div class="dataset-card-head">
              <span class="dataset-card-term">${escapeHtml(row.primary_search_term)}</span>
            </div>
            <div class="dataset-card-concept">${escapeHtml(row.concept)}</div>
            <div class="meta">${metaChips([row.subject, row.handbook_section, row.page_range])}</div>
            <div class="dataset-card-notes">${escapeHtml(row.notes)}</div>
            ${actionRow(row.primary_search_term, row.subject)}
          </article>`
      )
      .join("");
  };

  const debouncedRender = debounce(renderRows, 150);
  searchInput.addEventListener("input", debouncedRender);
  subjectSelect.addEventListener("change", renderRows);
  clearButton.addEventListener("click", () => {
    searchInput.value = "";
    subjectSelect.value = "";
    renderRows();
  });

  renderRows();
}

function renderQA() {
  const panel = document.getElementById("tab-qa");
  panel.innerHTML = `
    <div class="panel-header">
      <div>
        <h2>QA + Prompt Improvements</h2>
        <p>Validation notes plus the tightened version of your original prompt for future dataset builds.</p>
      </div>
    </div>
    <div class="grid two">
      <article class="card">
        <h3>QA Report</h3>
        <div class="markdown">${simpleMarkdownToHtml(data.qaReport || "")}</div>
      </article>
      <article class="card warm">
        <h3>Prompt Improvements</h3>
        <div class="markdown">${simpleMarkdownToHtml(data.promptImprovements || "")}</div>
      </article>
    </div>
  `;
}

function focusDataset(term, subject = "") {
  activateTab("dataset", { updateHash: true });
  window.scrollTo({ top: 0, behavior: "smooth" });

  requestAnimationFrame(() => {
    const searchInput = document.getElementById("dataset-search");
    const subjectSelect = document.getElementById("dataset-subject");
    if (!searchInput || !subjectSelect) return;
    searchInput.value = term;
    if ([...subjectSelect.options].some((option) => option.value === subject)) {
      subjectSelect.value = subject;
    }
    searchInput.dispatchEvent(new Event("input", { bubbles: true }));
    searchInput.focus();
    showToast(`Opened "${term}" in Master Dataset`);
  });
}

function openJumpSearch() {
  const drawer = document.getElementById("search-drawer");
  drawer.hidden = false;
  const input = document.getElementById("jump-input");
  input.value = "";
  renderJumpResults();
  setTimeout(() => input.focus(), 0);
}

function closeJumpSearch() {
  document.getElementById("search-drawer").hidden = true;
}

function renderJumpResults() {
  const input = document.getElementById("jump-input");
  const resultsEl = document.getElementById("jump-results");
  const query = normalize(input.value.trim());

  let results = curatedJumpItems;
  if (query) {
    results = curatedJumpItems.filter((item) => {
      const haystack = normalize(
        [item.jumpKey, item.concept, item.subject, item.handbook_section, item.page_range].join(" ")
      );
      return haystack.includes(query);
    });
  }

  results = results.slice(0, 24);

  if (!results.length) {
    resultsEl.innerHTML = `<div class="jump-empty">No curated results match that term yet. Try the Master Dataset tab for a broader search.</div>`;
    return;
  }

  resultsEl.innerHTML = results
    .map(
      (item) => `
        <button
          class="jump-item"
          type="button"
          data-jump-term="${escapeHtml(item.jumpKey)}"
          data-jump-subject="${escapeHtml(item.subject || "")}"
          data-jump-tab="${escapeHtml(item.tab || "dataset")}"
        >
          <div class="jump-title">${escapeHtml(item.jumpKey)}</div>
          <div class="muted">${escapeHtml(item.concept || "")}</div>
          <div class="meta">${metaChips([item.subject, item.handbook_section, item.page_range])}</div>
        </button>`
    )
    .join("");
}

function countBy(rows, key) {
  return rows.reduce((accumulator, row) => {
    const value = row[key];
    accumulator[value] = (accumulator[value] || 0) + 1;
    return accumulator;
  }, {});
}

function groupBy(rows, key) {
  return rows.reduce((accumulator, row) => {
    const value = row[key];
    if (!accumulator[value]) accumulator[value] = [];
    accumulator[value].push(row);
    return accumulator;
  }, {});
}

function init() {
  renderHero();
  const startTab = parseHashTab();
  ensureRendered(startTab);
  activateTab(startTab, { updateHash: false });
}

init();
