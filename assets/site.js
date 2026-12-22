// Evaluation charts, task catalogue and task dialog.
(function () {
  "use strict";
  const D = window.RD_DATA;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r) => (r || document).querySelector(s);
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const fmt = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
  const video = t => "assets/videos/" + t.id + ".mp4";
  const poster = t => "assets/posters/" + t.id + ".jpg";
  const diyLabel = n => "DIY ×" + n;
  const diyChip = n => `<span class="diy-chip">${diyLabel(n)}</span>`;
  // the main evaluation (pilot): each task run several times per agent
  const main = D.tasks.filter(t => t.astra !== null && !t.long);
  // ---------- evaluation: grouped bars ----------
  function groups(kind) {
    const out = [];
    if (kind === "diy") {
      [1, 2, 3].forEach(n => {
        const ts = main.filter(t => (n === 3 ? t.diy >= 3 : t.diy === n));
        out.push({ n, label: diyLabel(n), sub: ts.length + (ts.length === 1 ? " task" : " tasks"), ts });
      });
    } else {
      D.settings.forEach(s => {
        const ts = main.filter(t => t.setting === s);
        if (ts.length) out.push({ label: s, sub: ts.length + (ts.length === 1 ? " task" : " tasks"), ts });
      });
    }
    out.forEach(g => {
      g.runs = g.ts.reduce((a, t) => a + t.runs, 0);
      D.agents.forEach(a => { g[a.id] = g.ts.reduce((s, t) => s + t[a.id], 0); });
    });
    return out;
  }
  function drawBars(host, kind) {
    if (!host) return;
    groups(kind).forEach(g => {
      const grp = h("div", "grp");
      grp.appendChild(h("div", "lab", `<b>${kind === "diy" ? diyChip(g.n) : g.label}</b><span>${g.sub}, ${g.runs} runs</span>`));
      const rows = h("div", "rows");
      D.agents.forEach(a => {
        const rate = 100 * g[a.id] / g.runs;
        const row = h("div", "row", `<div class="track"><div class="fill ${a.id}"></div></div><span>${Math.round(rate)}%</span>`);
        const fill = row.querySelector(".fill");
        fill.dataset.w = rate;
        if (reduce) fill.style.width = rate + "%";
        const result = `${a.name}: ${g[a.id]} of ${g.runs} runs (${Math.round(rate)}%)`;
        row.title = result;
        row.setAttribute("role", "img");
        row.setAttribute("aria-label", result);
        rows.appendChild(row);
      });
      grp.appendChild(rows);
      host.appendChild(grp);
    });
  }
  drawBars($("#bars-diy"), "diy");
  drawBars($("#bars-setting"), "setting");
  // run a callback once, the first time an element is well inside the viewport
  function onView(node, fn, threshold) {
    if (!node) return;
    if (reduce || !("IntersectionObserver" in window)) { fn(); return; }
    const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { io.disconnect(); fn(); } }, { threshold: threshold || 0.3 });
    io.observe(node);
  }
  document.querySelectorAll("#eval .bars").forEach(host => onView(host, () => {
    host.querySelectorAll(".fill").forEach((f, i) => setTimeout(() => { f.style.width = f.dataset.w + "%"; }, reduce ? 0 : 120 + i * 90));
    host.classList.add("shown");
  }, 0.35));
  // the headline rates count up once
  document.querySelectorAll("#eval .model-result strong").forEach(strong => {
    const num = strong.firstChild, target = parseInt(num.textContent, 10);
    if (!Number.isFinite(target) || reduce) return;
    num.textContent = "0";
    onView(strong, () => {
      const t0 = performance.now(), dur = 1200;
      const step = now => {
        const q = Math.min(1, (now - t0) / dur);
        num.textContent = String(Math.round(target * (1 - Math.pow(1 - q, 3))));
        if (q < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, 0.6);
  });

  const pageSize = 6;
  let gridSeen = false;
  const state = { setting: "All", tools: "Any", expanded: false };
  const grid = $("#grid"), filterGroup = $("#filters"), toolFilter = $("#tool-filter");
  const counter = $("#catalog-count"), toggle = $("#catalog-toggle");
  const dlg = $("#modal"), mv = $("#m-video"), switches = $("#m-switch"), videoNote = $("#m-vnote");
  const canPreview = !reduce && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  }
  function button(className, label) {
    const b = el("button", className, label);
    b.type = "button";
    return b;
  }
  function amount(n, noun) { return n + " " + noun + (n === 1 ? "" : "s"); }

  // Lead with one example per setting, then keep the source order for the full collection.
  const examples = ["service-the-control-panel", "make-the-breakfast-tray", "strip-the-pulley-shaft", "mount-the-slide-for-viewing", "get-the-ring-from-storage", "prepare-the-injection-tray"];
  const lead = examples.map(id => D.tasks.find(task => task.id === id)).filter(Boolean);
  const catalogue = lead.concat(D.tasks.filter(task => !examples.includes(task.id) && task.catalog !== false));  // catalog: false = an old card a ported task replaces (kept for the pilot charts)

  const PREVIEW_RATE = 4;   // hover previews and the task dialog run at 4x: the recordings are minutes long
  function attachPreview(card, media, t) {
    let clip;
    card.addEventListener("mouseenter", () => {
      if (dlg.open) return;
      if (!clip) {
        clip = el("video");
        clip.muted = true;
        clip.loop = true;
        clip.playsInline = true;
        clip.preload = "none";
        clip.defaultPlaybackRate = clip.playbackRate = PREVIEW_RATE;
        clip.setAttribute("aria-hidden", "true");
        clip.addEventListener("loadedmetadata", () => {
          clip.playbackRate = PREVIEW_RATE;
          if (Number.isFinite(clip.duration)) clip.currentTime = clip.duration / 4;
        });
        clip.addEventListener("playing", () => {
          if (!card.isConnected || !card.matches(":hover") || dlg.open) clip.pause();
          else media.classList.add("playing");
        });
        clip.addEventListener("pause", () => media.classList.remove("playing"));
        clip.addEventListener("error", () => media.classList.remove("playing"));
        clip.src = video(t);
        media.prepend(clip);
      }
      clip.play().catch(() => {});
    });
    card.addEventListener("mouseleave", () => {
      if (clip) clip.pause();
      media.classList.remove("playing");
    });
  }

  function card(t) {
    const b = button("task-card");
    b.setAttribute("aria-haspopup", "dialog");
    b.setAttribute("aria-label", "Watch " + t.name + ", " + t.setting + ", " + diyLabel(t.diy));
    const media = el("span", "card-media");
    const mount = el("span", "media-mount");
    const img = el("img");
    img.src = poster(t); img.alt = ""; img.loading = "lazy"; img.decoding = "async";
    mount.style.setProperty("--mount-poster", `url("${img.src}")`);
    const details = el("span", "card-text");
    const meta = el("span", "card-meta");
    const chip = el("span", "diy-chip", diyLabel(t.diy));
    meta.append(chip, el("span", null, t.long ? t.setting + ", long horizon" : t.setting));
    details.append(el("span", "card-name", t.name), meta);
    media.append(img);
    mount.append(media, el("span", "media-duration", fmt(t.dur)));
    b.append(mount, details);
    b.addEventListener("click", () => openTask(t.id));
    if (canPreview) attachPreview(b, media, t);
    return b;
  }

  function render() {
    const filtered = state.setting !== "All" || state.tools !== "Any";
    const matches = catalogue.filter(t =>
      (state.setting === "All" || t.setting === state.setting) &&
      (state.tools === "Any" || (state.tools === "5" ? t.diy >= 5 : t.diy === Number(state.tools))));
    const shown = filtered || state.expanded ? matches : matches.slice(0, pageSize);
    grid.querySelectorAll("video").forEach(v => v.pause());
    const cards = shown.map(card);
    cards.forEach((c, i) => { c.style.setProperty("--i", i % 12); });
    grid.replaceChildren(...cards);
    if (gridSeen && !reduce) { grid.classList.remove("cards-in"); void grid.offsetWidth; grid.classList.add("cards-in"); }
    if (!matches.length) grid.append(el("p", "catalog-empty", "No tasks match these filters. Try another setting or DIY count."));
    counter.textContent = shown.length < matches.length ? shown.length + " of " + amount(matches.length, "task") : amount(matches.length, "task");
    toggle.hidden = filtered || matches.length <= pageSize;
    toggle.textContent = state.expanded ? "Show fewer tasks" : "Show all " + amount(matches.length, "task");
    toggle.setAttribute("aria-expanded", String(state.expanded));
  }
  ["All", ...D.settings].forEach(setting => {
    const b = button("catalog-filter", setting === "All" ? "All settings" : setting);
    b.setAttribute("aria-pressed", String(setting === state.setting));
    b.addEventListener("click", () => {
      state.setting = setting; state.expanded = false;
      filterGroup.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      render();
    });
    filterGroup.append(b);
  });
  toolFilter.addEventListener("change", () => { state.tools = toolFilter.value; state.expanded = false; render(); });
  toggle.addEventListener("click", () => {
    state.expanded = !state.expanded;
    render();
    if (state.expanded) grid.children[pageSize]?.focus();
    else $("#t-cat").focus();
  });
  render();
  // the first time the grid comes into view, the cards rise in one after another
  if (reduce) gridSeen = true;
  else {
    grid.classList.add("cards-wait");
    onView(grid, () => { gridSeen = true; grid.classList.remove("cards-wait"); grid.classList.add("cards-in"); }, 0.12);
  }

  mv.addEventListener("loadedmetadata", () => { mv.playbackRate = PREVIEW_RATE; });
  function setVideo(src, posterSrc, note) {
    mv.pause();
    mv.poster = posterSrc;
    mv.parentElement.style.setProperty("--mount-poster", `url("${mv.poster}")`);
    mv.src = src;
    mv.defaultPlaybackRate = mv.playbackRate = PREVIEW_RATE;
    videoNote.textContent = note;
    mv.play().catch(() => {});
  }

  function showResults(t) {
    const result = $("#m-res");
    result.replaceChildren();
    if (t.astra == null) {
      result.append(el("p", "pending", "Evaluation in progress."));
      return;
    }
    const table = el("table"), rows = el("tbody");
    table.append(el("caption", null, "Success rate"), rows);
    D.agents.forEach(agent => {
      const wins = t[agent.id], percent = Math.round(100 * wins / t.runs);
      const row = el("tr", agent.id);
      const name = el("th", null, agent.name);
      name.scope = "row";
      row.append(name, el("td", "pct", percent + "%"));
      rows.append(row);
    });
    const protocol = t.seedNote || D.agents.map(a => a.name + ": " + a.setup).join(". ") + ".";
    result.append(table, el("p", "pending", protocol));
  }

  function openTask(id, initialRun = "reference") {
    const t = D.tasks.find(task => task.id === id);
    if (!t) return;
    grid.querySelectorAll("video").forEach(v => v.pause());
    const meta = [t.code, t.setting, t.body];
    if (t.long) meta.push("Long horizon");
    $("#m-meta").textContent = meta.filter(Boolean).join(" · ");
    $("#m-title").textContent = t.name;
    const facts = $("#m-facts");
    const rows = [
      ["Goal", t.goal], ["Why the gripper fails", t.why], ["Tools in the reference solution", t.tools],
      ["DIY", [el("span", "diy-chip", diyLabel(t.diy)), document.createTextNode(" " + amount(t.changes, "tool change") + " in the reference solution")]]
    ];
    if (t.varies) rows.push(["Changes between scenes", t.varies]);
    facts.replaceChildren(...rows.flatMap(([key, value]) => {
      const dd = Array.isArray(value) ? el("dd") : el("dd", null, value);
      if (Array.isArray(value)) dd.append(...value);
      return [el("dt", null, key), dd];
    }));
    showResults(t);

    const runs = [{ label: "Reference solution", src: video(t), poster: poster(t),
      note: "The reference solution, recorded in simulation at real speed. The agents never see it." }];
    if (t.agentVideo) runs.push(t.agentVideo);
    switches.replaceChildren();
    switches.hidden = runs.length === 1;
    function select(index) {
      const run = runs[index];
      switches.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String(i === index)));
      mv.setAttribute("aria-label", t.name + " — " + run.label);
      setVideo(run.src, run.poster, run.note);
    }
    if (runs.length > 1) runs.forEach((run, i) => {
      const b = button(null, run.label);
      b.addEventListener("click", () => select(i));
      switches.append(b);
    });
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
    select(initialRun === "agent" && t.agentVideo ? 1 : 0);
  }
  dlg.querySelector(".task-close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("close", () => { mv.pause(); mv.removeAttribute("src"); mv.load(); });
  window.RD_openTask = openTask;
})();
