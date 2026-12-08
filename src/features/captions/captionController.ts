// @ts-nocheck
import { cuesToText } from "./transcript";
export function mountCaptionTool(root) {
  const $ = (i) => root.querySelector(`#${i}`),
    vid = $("vid"),
    pc = $("pc"),
    pg = pc.getContext("2d");
  const languages = [
    ...new Set(
      "english tagalog spanish french german japanese korean chinese portuguese indonesian hindi arabic russian italian".split(
        " ",
      ),
    ),
  ];
  $("lang").replaceChildren(
    new Option("Auto-detect", ""),
    ...languages.map(
      (language) =>
        new Option(language[0].toUpperCase() + language.slice(1), language),
    ),
  );
  const S0 = {
    font: "Arial",
    size: 5.5,
    bold: 1,
    upper: 0,
    kar: 0,
    col: "#ffffff",
    hi: "#ffd400",
    oc: "#000000",
    ow: 4,
    bg: "#000000",
    ba: 0,
    pos: 88,
    maxc: 32,
    lines: 2,
  };
  const P = {
    Classic: {},
    "Bold yellow": {
      font: "Impact",
      col: "#ffe600",
      upper: 1,
      ow: 6,
      size: 6.5,
    },
    "Dark box": { ow: 0, ba: 0.7 },
    "Word highlight": { kar: 1, ow: 5 },
    Quiet: { font: "Georgia", bold: 0, ow: 0, ba: 0.45, size: 4.5 },
  };
  let S = { ...S0 };
  try {
    Object.assign(S, JSON.parse(localStorage.getItem("capS") || "{}"));
  } catch {}
  const keep = () => {
    try {
      localStorage.setItem("capS", JSON.stringify(S));
    } catch {}
  };
  $("font").replaceChildren();
  [
    "Arial",
    "Verdana",
    "Trebuchet MS",
    "Georgia",
    "Impact",
    "Courier New",
    "Comic Sans MS",
    "Segoe UI",
  ].forEach((f) => $("font").add(new Option(f, f)));
  $("pre").replaceChildren(
    ...Object.keys(P).map((key) => new Option(key, key)),
  );
  const ctl = [...root.querySelectorAll("[data-k]")];
  const sync = () =>
    ctl.forEach((e) => {
      const v = S[e.dataset.k];
      e.type == "checkbox" ? (e.checked = !!v) : (e.value = v);
    });
  ctl.forEach(
    (e) =>
      (e.oninput = () => {
        S[e.dataset.k] =
          e.type == "checkbox"
            ? +e.checked
            : e.type == "text" || e.type == "color" || e.tagName == "SELECT"
              ? e.value
              : +e.value;
        keep();
        redraw();
      }),
  );
  $("pre").onchange = () => {
    S = { ...S0, ...P[$("pre").value], maxc: S.maxc, lines: S.lines };
    sync();
    keep();
    redraw();
  };
  sync();
  root.querySelectorAll(".tab").forEach(
    (t) =>
      (t.onclick = () => {
        root
          .querySelectorAll(".tab")
          .forEach((x) => x.classList.toggle("on", x == t));
        ["p1", "p2"].forEach((p) =>
          $(p).classList.toggle("h", p != t.dataset.p),
        );
      }),
  );

  let file,
    url,
    words = [],
    cues = [],
    asr,
    asrName,
    srcNode;
  const st = (t) => ($("st").textContent = t),
    bar = (v) => {
      $("bar").classList.remove("h");
      v == null ? $("bar").removeAttribute("value") : ($("bar").value = v);
    };
  const hexA = (h, a) =>
    `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;
  const fmt = (x, c) => {
    const p = (n, l = 2) => String(n).padStart(l, "0");
    return `${p(Math.floor(x / 3600))}:${p(Math.floor((x % 3600) / 60))}:${p(Math.floor(x % 60))}${c ? "," : "."}${p(Math.min(Math.round((x % 1) * 1000), 999), 3)}`;
  };

  // ---- load ----
  function load(f) {
    if (!f || !f.type.startsWith("video/")) return;
    file = f;
    url && URL.revokeObjectURL(url);
    vid.src = url = URL.createObjectURL(f);
    $("work").classList.remove("h");
    $("dt").textContent = f.name + " (click to change)";
    words = [];
    cues = [];
    renderCues();
    ["burn", "srt", "vtt", "txt"].forEach((i) => ($(i).disabled = 1));
    st("");
  }
  $("drop").onclick = () => $("file").click();
  $("drop").onkeydown = (e) =>
    (e.key == "Enter" || e.key == " ") && $("file").click();
  $("file").onchange = (e) => load(e.target.files[0]);
  $("drop").ondragover = (e) => {
    e.preventDefault();
    $("drop").classList.add("on");
  };
  $("drop").ondragleave = () => $("drop").classList.remove("on");
  $("drop").ondrop = (e) => {
    e.preventDefault();
    $("drop").classList.remove("on");
    load(e.dataTransfer.files[0]);
  };
  vid.onloadedmetadata = () => {
    const k = Math.min(1, 1280 / vid.videoWidth);
    pc.width = Math.round(vid.videoWidth * k);
    pc.height = Math.round(vid.videoHeight * k);
    $("stage").style.maxWidth =
      Math.round((innerHeight * 0.6 * vid.videoWidth) / vid.videoHeight) + "px";
    est();
    redraw();
  };

  // ---- transcription (runs in a Web Worker so the page never freezes) ----
  let worker = null,
    busy = false,
    tm;
  if (!navigator.gpu) $("gpu").parentElement.classList.add("h");
  async function getAudio() {
    const d = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(
      await file.arrayBuffer(),
    );
    const n = d.length,
      a = new Float32Array(n),
      ch = d.numberOfChannels;
    for (let c = 0; c < ch; c++) {
      const x = d.getChannelData(c);
      for (let i = 0; i < n; i++) a[i] += x[i] / ch;
    }
    if ($("norm").checked) {
      let m = 0;
      for (let i = 0; i < n; i++) {
        const v = Math.abs(a[i]);
        if (v > m) m = v;
      }
      if (m > 0.001) {
        const g = Math.min(0.9 / m, 8);
        for (let i = 0; i < n; i++) a[i] *= g;
      }
    }
    return a;
  }
  function idle(msg) {
    busy = false;
    clearInterval(tm);
    $("bar").classList.add("h");
    $("go").textContent = "1. Generate captions";
    st(msg);
  }
  function finish(ch) {
    let prev = 0;
    words = (ch || [])
      .map((c) => {
        const s = c.timestamp[0] ?? prev,
          e = c.timestamp[1] ?? s + 0.4;
        prev = e;
        return { t: c.text.trim(), s, e: Math.max(e, s + 0.05) };
      })
      .filter((w) => w.t);
    build();
    renderCues();
    redraw();
    idle(
      cues.length
        ? cues.length +
            " captions ready. Review them, adjust the style, then export."
        : "No speech found.",
    );
    ["burn", "srt", "vtt", "txt"].forEach(
      (i) => ($(i).disabled = !cues.length),
    );
  }
  function onWM({ data }) {
    if (!data) return;
    if (data.t === "load") {
      bar(null);
      st("Loading the transcription model…");
    } else if (data.t === "dl") {
      const progress = Number(data.p);
      if (Number.isFinite(progress)) {
        bar(Math.max(0, Math.min(1, progress / 100)));
        st(`Downloading the model… ${Math.round(progress)}%`);
      }
    } else if (data.t === "run") {
      bar(null);
      st(`Transcribing on ${data.dev === "gpu" ? "GPU" : "CPU"}…`);
    } else if (data.t === "done") {
      finish(data.chunks);
    } else if (data.t === "err") {
      idle(`Transcription failed: ${data.m || "unknown worker error"}`);
    }
  }
  let lastJob;
  $("go").onclick = async () => {
    if (busy) {
      worker && worker.terminate();
      worker = null;
      return idle("Cancelled.");
    }
    busy = true;
    $("go").textContent = "Cancel";
    bar(null);
    st("Reading audio…");
    try {
      const audio = await getAudio();
      if (!busy) return;
      const opts = {
        return_timestamps: "word",
        chunk_length_s: 30,
        stride_length_s: 5,
        task: "transcribe",
      };
      if ($("lang").value) opts.language = $("lang").value;
      lastJob = { model: $("model").value, gpu: $("gpu").checked, audio, opts };
      if (!worker) {
        try {
          worker = new Worker(new URL("./asr.worker.js", import.meta.url), {
            type: "module",
          });
          worker.onmessage = onWM;
          worker.onerror = (e) => {
            e.preventDefault();
            worker?.terminate();
            worker = null;
            idle("The transcription worker stopped unexpectedly. Try again.");
          };
        } catch (error) {
          worker?.terminate();
          worker = null;
          console.error(
            "Auto Caption could not create its transcription worker.",
            error,
          );
          const reason = error instanceof Error ? error.message : String(error);
          idle(`Could not start the transcription worker: ${reason}`);
          return;
        }
      }
      worker.postMessage(lastJob);
    } catch (e) {
      idle(
        "Couldn't read the audio (" +
          (e.message || e) +
          "). Try an MP4 (H.264) or WebM file.",
      );
    }
  };

  // ---- cues ----
  function build() {
    cues = [];
    let c = null;
    const lim = S.maxc * S.lines;
    for (const w of words) {
      const l = c ? c.w[c.w.length - 1] : 0;
      if (
        c &&
        (c.t.length + 1 + w.t.length > lim ||
          w.s - l.e > 0.8 ||
          c.e - c.s > 6 ||
          (/[.!?。？！]$/.test(l.t) && c.w.length >= 3))
      ) {
        cues.push(c);
        c = null;
      }
      if (!c) c = { s: w.s, e: w.e, t: w.t, w: [w] };
      else {
        c.t += " " + w.t;
        c.e = w.e;
        c.w.push(w);
      }
    }
    c && cues.push(c);
    cues.forEach((c, i) => {
      c.e = Math.max(c.e + 0.25, c.s + 0.8);
      if (cues[i + 1]) c.e = Math.min(c.e, cues[i + 1].s);
    });
  }
  function spread(c) {
    const ws = c.t.split(/\s+/).filter(Boolean),
      n = ws.join("").length || 1;
    let a = c.s;
    c.w = ws.map((x) => {
      const d = ((c.e - c.s) * x.length) / n,
        o = { t: x, s: a, e: a + d };
      a += d;
      return o;
    });
  }
  function retext(c) {
    const ws = c.t.split(/\s+/).filter(Boolean);
    ws.length == c.w.length ? ws.forEach((x, i) => (c.w[i].t = x)) : spread(c);
  }
  function renderCues() {
    const box = $("cues");
    box.textContent = "";
    rows = [];
    hi = -1;
    if (!cues.length) {
      box.innerHTML =
        '<div class="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-5 py-10 text-center text-sm font-medium text-slate-500   ">No captions to show. Generate captions to get started.</div>';
      return;
    }
    cues.forEach((c, i) => {
      const r = document.createElement("div");
      r.className =
        "cue rounded-2xl border border-slate-200 bg-white p-3 transition  ";
      r.innerHTML =
        '<input class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm leading-5 text-slate-800 outline-none transition focus:border-teal-400 focus:bg-white focus:ring-4 focus:ring-teal-100    " type="text" aria-label="Caption text"><div class="cr mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[76px_76px_repeat(3,minmax(0,1fr))]"><input class="min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-600 outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100   " type="number" step=".05" aria-label="Start time"><input class="min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-600 outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100   " type="number" step=".05" aria-label="End time"><button class="rounded-lg border border-slate-200 px-2 py-2 text-xs font-semibold text-slate-600 transition hover:bg-teal-50 hover:text-teal-700   " data-a="s">Split</button><button class="rounded-lg border border-slate-200 px-2 py-2 text-xs font-semibold text-slate-600 transition hover:bg-teal-50 hover:text-teal-700   " data-a="m">Merge next</button><button class="rounded-lg border border-rose-200 px-2 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50   " data-a="d">Delete</button></div>';
      const [t, s, e] = r.querySelectorAll("input");
      t.value = c.t;
      s.value = c.s.toFixed(2);
      e.value = c.e.toFixed(2);
      t.onfocus = () => {
        vid.currentTime = c.s + 0.01;
      };
      t.oninput = () => {
        c.t = t.value;
        retext(c);
        redraw();
      };
      s.onchange = () => {
        c.s = +s.value;
        spread(c);
        redraw();
      };
      e.onchange = () => {
        c.e = +e.value;
        spread(c);
        redraw();
      };
      r.querySelector(".cr").onclick = (ev) => {
        const a = ev.target.dataset.a;
        if (!a) return;
        if (a == "d") cues.splice(i, 1);
        if (a == "m" && cues[i + 1]) {
          const b = cues[i + 1];
          c.e = b.e;
          c.t += " " + b.t;
          c.w = c.w.concat(b.w);
          cues.splice(i + 1, 1);
        }
        if (a == "s" && c.w.length > 1) {
          const k = Math.ceil(c.w.length / 2),
            A = { s: c.s, w: c.w.slice(0, k) },
            B = { e: c.e, w: c.w.slice(k) };
          B.s = B.w[0].s;
          A.e = Math.min(c.w[k - 1].e, B.s);
          [A, B].forEach((x) => (x.t = x.w.map((w) => w.t).join(" ")));
          cues.splice(i, 1, A, B);
        }
        renderCues();
        redraw();
      };
      box.append(r);
    });
    rows = [...box.querySelectorAll(".cue")];
  }
  $("resp").onclick = () => {
    if (words.length) {
      build();
      renderCues();
      redraw();
      st("Captions rebuilt from the original transcript.");
    }
  };
  $("rep").onclick = () => {
    const f = $("find").value;
    if (!f) return;
    const re = new RegExp(f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    let n = 0;
    cues.forEach((c) => {
      if (re.test(c.t)) {
        n++;
        c.t = c.t.replace(new RegExp(re.source, "gi"), $("with").value);
        retext(c);
      }
      re.lastIndex = 0;
    });
    renderCues();
    redraw();
    st(n + " captions changed.");
  };

  // ---- drawing (shared by preview and export) ----
  function drawCap(g, W, H, t) {
    const c = cues.find((c) => t >= c.s && t < c.e);
    if (!c || !c.w.length) return;
    const fs = (S.size * H) / 100,
      lh = fs * 1.28;
    g.font = `${S.bold ? 700 : 400} ${fs}px "${S.font}",sans-serif`;
    g.textBaseline = "middle";
    g.textAlign = "left";
    g.lineJoin = "round";
    const ws = c.w.map((w) => {
        const x = S.upper ? w.t.toUpperCase() : w.t;
        return { x, s: w.s, e: w.e, w: g.measureText(x).width };
      }),
      sp = g.measureText(" ").width,
      lines = [];
    let cur = [],
      cw = 0;
    for (const w of ws) {
      const n = cw + (cur.length ? sp : 0) + w.w;
      if (cur.length && n > W * 0.9) {
        lines.push({ a: cur, w: cw });
        cur = [w];
        cw = w.w;
      } else {
        cur.push(w);
        cw = n;
      }
    }
    lines.push({ a: cur, w: cw });
    const bh = lines.length * lh;
    let y = Math.min(
      Math.max((H * S.pos) / 100 - bh / 2, H * 0.02),
      H * 0.98 - bh,
    );
    for (const L of lines) {
      const cy = y + lh / 2,
        x0 = (W - L.w) / 2;
      if (S.ba > 0) {
        const p = fs * 0.3;
        g.fillStyle = hexA(S.bg, S.ba);
        g.beginPath();
        g.roundRect
          ? g.roundRect(x0 - p, y + lh * 0.06, L.w + 2 * p, lh * 0.88, fs * 0.2)
          : g.rect(x0 - p, y + lh * 0.06, L.w + 2 * p, lh * 0.88);
        g.fill();
      }
      if (S.ow > 0) {
        g.lineWidth = (S.ow * fs) / 25;
        g.strokeStyle = S.oc;
        let x = x0;
        for (const w of L.a) {
          g.strokeText(w.x, x, cy);
          x += w.w + sp;
        }
      }
      let x = x0;
      for (const w of L.a) {
        g.fillStyle = S.kar && t >= w.s && t < w.e ? S.hi : S.col;
        g.fillText(w.x, x, cy);
        x += w.w + sp;
      }
      y += lh;
    }
  }
  let rows = [],
    hi = -1,
    exporting = false,
    lastI = -2;
  const idx = (t) => cues.findIndex((c) => t >= c.s && t < c.e);
  function hl(i, sc) {
    if (i == hi) return;
    rows[hi] && rows[hi].classList.remove("now");
    hi = i;
    const r = rows[i];
    if (r) {
      r.classList.add("now");
      sc && r.scrollIntoView({ block: "nearest" });
    }
  }
  function redraw() {
    if (exporting) return;
    pg.clearRect(0, 0, pc.width, pc.height);
    const t = vid.currentTime;
    drawCap(pg, pc.width, pc.height, t);
    hl(idx(t), !vid.paused);
  }
  const loop = () => {
    if (vid.paused || vid.ended || exporting) return;
    const i = idx(vid.currentTime);
    if (S.kar || i != lastI) {
      lastI = i;
      redraw();
    }
    requestAnimationFrame(loop);
  };
  vid.onplay = () => {
    lastI = -2;
    loop();
  };
  vid.onseeked = vid.onpause = vid.ontimeupdate = redraw;

  // ---- downloads ----
  const save = (b, n) => {
      const a = $("dl");
      a.href = URL.createObjectURL(b);
      a.download = n;
      a.click();
    },
    base = () => file.name.replace(/\.[^.]+$/, "");
  $("srt").onclick = () =>
    save(
      new Blob([
        cues
          .map(
            (c, i) => `${i + 1}\n${fmt(c.s, 1)} --> ${fmt(c.e, 1)}\n${c.t}\n`,
          )
          .join("\n"),
      ]),
      base() + ".srt",
    );
  $("vtt").onclick = () =>
    save(
      new Blob([
        "WEBVTT\n\n" +
          cues.map((c) => `${fmt(c.s)} --> ${fmt(c.e)}\n${c.t}\n`).join("\n"),
      ]),
      base() + ".vtt",
    );

  $("txt").onclick = () =>
    save(
      new Blob([cuesToText(cues)], { type: "text/plain;charset=utf-8" }),
      base() + ".txt",
    );

  // ---- burn-in export ----
  function plan() {
    const v = vid,
      cap = +$("res").value,
      oh = v.videoHeight,
      h = (cap && oh > cap ? cap : oh) & ~1,
      w = Math.round((v.videoWidth * h) / oh) & ~1;
    const ratio = (w * h) / (v.videoWidth * oh),
      orig = (file.size * 8) / (v.duration || 1);
    return {
      w,
      h,
      vb: Math.max(
        6e5,
        orig * +$("qual").value * Math.pow(ratio, 0.75) - 128e3,
      ),
    };
  }
  function est() {
    if (!file || !vid.duration) return;
    const p = plan();
    $("est").textContent =
      `Estimated export size: about ${Math.round(((p.vb + 128e3) * vid.duration) / 8 / 1e6)} MB (original: ${Math.round(file.size / 1e6)} MB)`;
  }
  $("res").onchange = $("qual").onchange = est;
  let stopReq = false;
  $("burn").onclick = async () => {
    if (exporting) {
      stopReq = true;
      vid.pause();
      return;
    }
    const v = vid,
      p = plan(),
      op = v.onpause;
    exporting = true;
    stopReq = false;
    $("go").disabled = 1;
    $("burn").textContent = "Cancel export";
    pc.classList.add("h");
    v.controls = false;
    const c = document.createElement("canvas");
    c.width = p.w;
    c.height = p.h;
    const g = c.getContext("2d", { alpha: false });
    const AC = new AudioContext();
    await AC.resume();
    srcNode = srcNode || AC.createMediaElementSource(v);
    const d = AC.createMediaStreamDestination();
    srcNode.connect(d);
    const stream = c.captureStream(30);
    d.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    const mime = [
      "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      "video/mp4",
      "video/webm;codecs=vp9,opus",
      "video/webm",
    ].find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(stream, {
        mimeType: mime,
        videoBitsPerSecond: p.vb,
        audioBitsPerSecond: 128e3,
      }),
      parts = [];
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const done = new Promise((r) => (rec.onstop = r));
    let lastS = 0;
    const draw = () => {
      if (v.paused || v.ended) return;
      g.drawImage(v, 0, 0, p.w, p.h);
      drawCap(g, p.w, p.h, v.currentTime);
      const n = Date.now();
      if (n - lastS > 1000) {
        lastS = n;
        bar(v.currentTime / v.duration);
        const l = Math.max(0, Math.round(v.duration - v.currentTime));
        st(
          `Exporting… ${Math.floor(l / 60)}:${String(l % 60).padStart(2, "0")} left. Keep this tab visible.`,
        );
      }
      v.requestVideoFrameCallback
        ? v.requestVideoFrameCallback(draw)
        : requestAnimationFrame(draw);
    };
    v.pause();
    v.currentTime = 0;
    await new Promise((r) => v.addEventListener("seeked", r, { once: true }));
    v.onpause = () => {
      if (stopReq) rec.stop();
    };
    v.onended = () => setTimeout(() => rec.stop(), 300);
    rec.start(1000);
    await v.play();
    draw();
    await done;
    v.onpause = op;
    v.onended = null;
    srcNode.disconnect();
    AC.close();
    $("bar").classList.add("h");
    v.controls = true;
    exporting = false;
    pc.classList.remove("h");
    $("go").disabled = 0;
    $("burn").textContent = "3. Export video";
    redraw();
    if (stopReq) return st("Export cancelled.");
    const ext = mime.includes("mp4") ? "mp4" : "webm",
      b = new Blob(parts, { type: mime });
    save(b, base() + "-captioned." + ext);
    st(`Done. Saved as .${ext} (${Math.round(b.size / 1e6)} MB).`);
  };

  return () => {
    busy = false;
    clearInterval(tm);
    worker?.terminate();
    worker = null;
    if (url) URL.revokeObjectURL(url);
    vid.pause();
    try {
      srcNode?.disconnect();
    } catch {}
  };
}
