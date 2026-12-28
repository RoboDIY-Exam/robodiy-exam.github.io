/* "What we test": a real reference-solution video split into chapters.
   The timeline under the video fills as it plays; clicking a chapter jumps to it. Chapter times were read from the video captions. */
(function () {
  "use strict";
  const root = document.getElementById("player");
  if (!root) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const EXAMPLES = {
    panel: {
      label: "Control panel service", diy: 7, task: "service-the-control-panel", src: "assets/videos-hd/service-the-control-panel.mp4", poster: "assets/posters/service-the-control-panel.jpg", dur: 710.4,
      check: "Twenty-three conditions on the recorded state, including the right spare fuse, the address on the label, the controller started, both screws tight again and nothing cracked, bent or snapped.",
      chapters: [
        [0, "try", "Stock gripper fails", "The lid lies flush in its rim. The stock fingers find nothing to grip."],
        [9.1, "diy", "Print a driver bit", "A test stroke shows which way each of the two screws loosens: one is right-hand, the other left-hand."],
        [189.7, "diy", "Print a vacuum cup", "On the paper label the cup does not seal. It tries the next spot, lifts the lid off and parks it."],
        [225.9, "diy", "Print a fuse puller", "Thin blades go down the gaps at the ends of the scorched fuse and pull it out. The spare of the same rating goes in."],
        [287.7, "diy", "Print a cell pick", "It pushes the old coin cell out of its holder and slides the new one in under the spring clip."],
        [391.2, "diy", "Print a stylus", "It sets the address switches to the label on the lid."],
        [436.1, "diy", "Print slim fingers", "They lower the connector into a narrow slot. It stops on a hidden key rib, so the robot turns it round and tries again."],
        [488.3, "diy", "Print a long pin", "Light touches show which of three deep wells hides the reset button. The pin holds it in for three seconds, and the controller starts."],
        [589.1, "use", "Close the unit", "Back to the vacuum cup and the driver bit: the lid goes on, and both screws are turned back to their seats."],
        [706.9, "check", "Verify", "A program checks twenty-three conditions on the recorded state. All pass."]
      ]
    },
    fixture: {
      label: "Fixture changeover", diy: 4, task: "fixture-changeover-with-clamp-bolt", src: "assets/videos-hd/fixture-changeover-with-clamp-bolt.mp4", poster: "assets/posters/fixture-changeover-with-clamp-bolt.jpg", dur: 311.1,
      check: "Thirteen conditions on the recorded state, including the shim seated and clamped, the pin at 12.0 ± 0.3 mm, and no part crushed, folded or scored.",
      chapters: [
        [0, "try", "Stock gripper fails", "The stock fingers do not reach the clamp bolt at the bottom of its pocket. They feel where the brass key in the slot stands, but the shim stops on the locked pressure pad."],
        [46.2, "diy", "Print a socket", "A test turn shows which way the hidden thread loosens. One full turn of the bolt frees the pad."],
        [111.2, "diy", "Print a blade", "The blade pushes the shim past the spring pad down to the slot floor, with its notch right over the thin brass key."],
        [151.4, "use", "Close the clamp", "Back to the socket: the bolt returns to its seat, and the pad locks the shim."],
        [195.4, "diy", "Print slim prongs", "The prongs first touch the counterbore's floor, whose depth is hidden, then start the pin in the bore."],
        [243.4, "diy", "Print a setting gauge", "A gauge with a 12 mm stop presses the pin down until it stands 12.0 mm above the counterbore floor."],
        [309.1, "check", "Verify", "A program checks thirteen conditions on the recorded state. All pass."]
      ]
    },
    oven: {
      label: "Muffin tray from the oven", diy: 1, task: "muffin-tray-from-the-oven", src: "assets/videos-hd/muffin-tray-from-the-oven.mp4", poster: "assets/posters/muffin-tray-from-the-oven.jpg", dur: 134.2,
      check: "Six conditions: the tray lies on the open door, the robot's own hand never touched it, its rim is not bent, it is released and still, and nothing fell.",
      chapters: [
        [0, "diy", "Print a hook", "The oven is too low for the hand, and the tray is too hot to touch. The program asks for a long hook at once."],
        [19.3, "use", "Reach into the oven", "The hook's arm goes in over the tray until its prong is above the slot in the tray's front margin."],
        [36, "use", "Into the slot", "The prong goes down through the slot. How deep the tray sits is not reported."],
        [40, "use", "Pull it out", "Baked-on grease holds the tray, and too hard a pull bends its rim. The hook pulls a little at a time and watches the force."],
        [119.3, "use", "Let go", "The tray lies on the open door. The prong comes up out of the slot and the hook draws back."],
        [129.5, "check", "Verify", "A program checks six conditions on the recorded state. All pass."]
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
  load("panel");
})();
