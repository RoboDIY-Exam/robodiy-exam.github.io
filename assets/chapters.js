/* "What we test": a real reference-solution video split into chapters.
   The timeline under the video fills as it plays; clicking a chapter jumps to it. Chapter times were read from the video captions. */
(function () {
  "use strict";
  const root = document.getElementById("player");
  if (!root) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const EXAMPLES = {
    fixture: {
      label: "Fixture changeover", diy: 3, task: "fixture-changeover-shim-and-pin", src: "assets/videos-hd/fixture-changeover-shim-and-pin.mp4", poster: "assets/posters/fixture-changeover-shim-and-pin.jpg", dur: 151.7,
      check: "Five conditions on the recorded state, including the shim seated on the slot floor and the pin at 12.0 ± 0.3 mm.",
      chapters: [
        [0, "try", "Stock gripper fails", "The stock fingers stop on the boss above the dowel bore, and push the shim into its slot but leave it proud of the block."],
        [36.3, "diy", "Print a blade", "The reference solution designs a thin blade. The printer checks it and the tool changer mounts it."],
        [48.4, "use", "Seat the shim", "The blade pushes the shim past the spring pad down to the slot floor."],
        [59.9, "diy", "Print slim prongs", "Slim prongs that close around the dowel pin."],
        [71.5, "use", "Insert the pin", "The prongs first touch the counterbore's floor, whose depth is hidden, then start the pin in the bore."],
        [106.6, "diy", "Print a setting gauge", "A gauge with a 12 mm stop, for setting the pin by touch."],
        [119.4, "use", "Set the height", "The gauge presses the pin down until it stands 12.0 mm above the counterbore floor."],
        [148, "check", "Verify", "A program checks five conditions on the recorded state. All pass."]
      ]
    },
    bearing: {
      label: "Bearing press", diy: 2, task: "ball-bearing-press-fit", src: "assets/videos-hd/ball-bearing-press-fit.mp4", poster: "assets/posters/ball-bearing-press-fit.jpg", dur: 132.0,
      check: "Five conditions on the recorded state, including the bearing seated on the bore shoulder and never more than 40 N on it near its axis.",
      chapters: [
        [0, "try", "Stock gripper fails", "Closed, the stock fingers do not fit the bearing's bore; opened, they land on the tray. The bearing sits flush, with no edge to grip."],
        [24.8, "diy", "Print an expander", "The reference solution designs an expander that grips the bearing from inside. The tool changer mounts it."],
        [38.4, "use", "Lift and place", "The expander lifts the bearing out of the tray and sets it level in the mouth of the housing bore."],
        [88, "diy", "Print a press head", "A ring-shaped press head replaces the expander."],
        [100.2, "use", "Press it in", "The press head pushes on the outer ring until the bearing seats on the bore shoulder."],
        [128, "check", "Verify", "A program checks five conditions on the recorded state, including that the bearing was not damaged. All pass."]
      ]
    },
    drain: {
      label: "Ring out of the drain", diy: 1, task: "ring-out-of-sink-drain", src: "assets/videos-hd/ring-out-of-sink-drain.mp4", poster: "assets/posters/ring-out-of-sink-drain.jpg", dur: 93.9,
      check: "Six conditions: the ring is in the dish and out of the drain, nothing touches it and it is still, the dish has not moved, and the ring never fell.",
      chapters: [
        [0, "diy", "Print a hook", "The program asks for its printed hook at once: a 3 mm shaft with a 30 mm arm, to reach along the drain's trap."],
        [34.6, "use", "Reach into the drain", "The hook goes down the pipe until it touches the trap's floor. The depth is not reported."],
        [41.7, "use", "Catch the ring", "The arm slides along the trap through the ring's hole. Lifted, the ring hangs on it."],
        [60.9, "use", "Into the dish", "The hook carries the ring to the dish, lowers it onto the floor and draws back out of its hole."],
        [89, "check", "Verify", "A program checks six conditions on the recorded state. All pass."]
      ]
    }
  };
  const TASKS = (window.RD_DATA && window.RD_DATA.tasks) || [];
  const specEl = document.getElementById("ex-spec");
  function renderSpec(ex) {
    if (!specEl) return;
    const t = TASKS.find(x => x.id === ex.task) || {};
    const rows = [
      ["Task", `${t.code ? t.code + " " : ""}${t.name || ex.label}${t.setting ? " (" + t.setting.toLowerCase() + ")" : ""}`],
      ["The goal", t.goal],
      ["Why the gripper fails", t.why],
      ["DIY tools", `<span class="diy-chip">DIY ×${ex.diy}</span> ${t.tools || ""}`],
      ["Changes between scenes", t.varies],
      ["The success check", ex.check]
    ].filter(r => r[1]);
    specEl.innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  }
  const tabs = root.querySelector(".ex-tabs");
  const panel = root.querySelector("#chapter-panel");
  const list = root.querySelector(".chapters");
  const video = root.querySelector("video");
  const timeline = root.querySelector(".timeline");
  const caption = root.querySelector(".pcap");
  const playButton = root.querySelector(".play");
  const speeds = root.querySelectorAll(".speed button");
  const clock = root.querySelector(".now");

  let example, currentChapter = -1, playbackRate = 4;
  let inView = !("IntersectionObserver" in window);
  let userPaused = reduce;
  let pendingSeek = null;

  const iconPause = '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M3 2h4v12H3zm6 0h4v12H9z"/></svg>';
  const iconPlay = '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M4 2l10 6-10 6z"/></svg>';
  const formatTime = seconds => Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");

  function syncButton() {
    playButton.innerHTML = video.paused ? iconPlay : iconPause;
    playButton.setAttribute("aria-label", video.paused ? "Play the video" : "Pause the video");
  }

  function syncPlayback() {
    if (inView && !document.hidden && !userPaused) video.play().catch(syncButton);
    else video.pause();
    syncButton();
  }

  function update(time) {
    const chapters = example.chapters;
    let active = chapters.length - 1;
    while (active > 0 && time < chapters[active][0]) active--;

    chapters.forEach(([start], i) => {
      const end = chapters[i + 1]?.[0] ?? example.dur;
      const progress = Math.min(1, Math.max(0, (time - start) / (end - start)));
      const segment = timeline.children[i];
      segment.firstChild.style.width = progress * 100 + "%";
      segment.classList.toggle("on", i === active);
    });
    if (active !== currentChapter) {
      currentChapter = active;
      list.querySelectorAll(".ch").forEach((button, i) => {
        if (i === active) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      });
      const [, , title, description] = chapters[active];
      caption.innerHTML = `<b>${title}</b>${description}`;
    }
    clock.textContent = formatTime(time) + " / " + formatTime(example.dur);
  }

  function seek(time) {
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
      video.currentTime = time;
      pendingSeek = null;
    } else {
      pendingSeek = time;
      video.preload = "metadata";
      video.load();
    }
    update(time);
    syncPlayback();
  }

  function load(key) {
    if (example === EXAMPLES[key]) return;
    example = EXAMPLES[key];
    pendingSeek = null;
    currentChapter = -1;
    tabs.querySelectorAll("button").forEach(tab => {
      const selected = tab.dataset.key === key;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected) panel.setAttribute("aria-labelledby", tab.id);
    });
    list.replaceChildren();
    timeline.replaceChildren();
    example.chapters.forEach(([start, kind, title], i) => {
      const end = example.chapters[i + 1]?.[0] ?? example.dur;
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ch ch-" + kind;
      button.innerHTML = `<span class="k">${formatTime(start)}</span><span class="t">${kind === "diy" ? '<span class="diy-chip">DIY</span> ' : ""}${title}</span>`;
      button.addEventListener("click", () => seek(start));
      item.appendChild(button);
      list.appendChild(item);

      const segment = document.createElement("button");
      segment.type = "button";
      segment.className = "seg-" + kind;
      segment.style.flexGrow = String(end - start);
      segment.title = title;
      segment.setAttribute("aria-label", "Jump to " + title);
      segment.appendChild(document.createElement("i"));
      segment.addEventListener("click", event => {
        if (!event.detail) { seek(start); return; }
        const rect = segment.getBoundingClientRect();
        const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
        seek(start + (end - start) * fraction);
      });
      timeline.appendChild(segment);
    });
    video.poster = example.poster;
    video.parentElement.style.setProperty("--mount-poster", `url("${video.poster}")`);
    video.src = example.src;
    video.setAttribute("aria-label", example.label + ", DIY ×" + example.diy + ", reference solution");
    renderSpec(example);
    video.defaultPlaybackRate = video.playbackRate = playbackRate;
    update(0);
    syncPlayback();
  }

  video.addEventListener("loadedmetadata", () => {
    video.playbackRate = playbackRate;
    if (pendingSeek !== null) {
      const time = pendingSeek;
      pendingSeek = null;
      video.currentTime = time;
      update(time);
    }
  });
  video.addEventListener("timeupdate", () => update(video.currentTime));
  video.addEventListener("ended", () => seek(0));
  video.addEventListener("play", syncButton);
  video.addEventListener("pause", syncButton);
  document.addEventListener("visibilitychange", syncPlayback);
  playButton.addEventListener("click", () => {
    userPaused = !video.paused;
    syncPlayback();
  });
  speeds.forEach(button => button.addEventListener("click", () => {
    playbackRate = Number(button.dataset.rate);
    video.playbackRate = playbackRate;
    speeds.forEach(option => option.setAttribute("aria-pressed", String(option === button)));
  }));
  Object.keys(EXAMPLES).forEach(key => {
    const button = document.createElement("button");
    button.type = "button";
    button.id = "chapter-tab-" + key;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", panel.id);
    button.dataset.key = key;
    button.innerHTML = `${EXAMPLES[key].label} <span class="diy-chip">DIY ×${EXAMPLES[key].diy}</span>`;
    button.addEventListener("click", () => load(key));
    tabs.appendChild(button);
  });
  tabs.addEventListener("keydown", event => {
    const buttons = Array.from(tabs.querySelectorAll("button"));
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    let next;
    switch (event.key) {
      case "ArrowRight": next = (index + 1) % buttons.length; break;
      case "ArrowLeft": next = (index + buttons.length - 1) % buttons.length; break;
      case "Home": next = 0; break;
      case "End": next = buttons.length - 1; break;
      default: return;
    }
    event.preventDefault();
    buttons[next].focus();
    load(buttons[next].dataset.key);
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncPlayback();
    }).observe(root);
  }
  load("fixture");
})();
