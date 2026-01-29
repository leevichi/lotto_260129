/* Lotto draw machine - zero dependencies */

const STORAGE_KEY = "lotto_history_v2";
const MAX_HISTORY = 50;
const $ = (id) => document.getElementById(id);

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatTime(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(
    d.getHours(),
  )}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function getBallTier(n) {
  if (n <= 10) return "t1";
  if (n <= 20) return "t2";
  if (n <= 30) return "t3";
  if (n <= 40) return "t4";
  return "t5";
}

function normalizeSetCount(value) {
  const n = Number.parseInt(String(value).replace(/[^\d]/g, ""), 10);
  if (Number.isNaN(n)) return 1;
  return clamp(n, 1, 20);
}

function loadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.at === "number" && Array.isArray(x.sets))
      .slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}

function saveHistory(history) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(0, MAX_HISTORY)));
  } catch {
    // ignore
  }
}

function buildRecentWeights(history) {
  const recent = history.slice(0, 10);
  const counts = new Map();
  for (const entry of recent) {
    for (const set of entry.sets || []) {
      for (const n of set || []) counts.set(n, (counts.get(n) || 0) + 1);
    }
  }
  return counts;
}

function weightedPick(pool, weights) {
  const w = pool.map((n) => {
    const c = weights?.get(n) || 0;
    return 1 / (1 + 0.35 * c);
  });
  const total = w.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= w[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

function generateSet({ sortNumbers, avoidRecent, recentWeights }) {
  const picked = new Set();
  const pool = Array.from({ length: 45 }, (_, i) => i + 1);

  while (picked.size < 6) {
    const candidates = pool.filter((n) => !picked.has(n));
    const next = avoidRecent
      ? weightedPick(candidates, recentWeights)
      : candidates[Math.floor(Math.random() * candidates.length)];
    picked.add(next);
  }

  const arr = Array.from(picked);
  if (sortNumbers) arr.sort((a, b) => a - b);
  return arr;
}

function setsToText(sets) {
  return sets.map((s, idx) => `${idx + 1}세트: ${s.join(", ")}`).join("\n");
}

function showToast(msg) {
  const toast = $("toast");
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add("show");
  window.clearTimeout(showToast._t);
  showToast._t = window.setTimeout(() => toast.classList.remove("show"), 1700);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      return true;
    } catch {
      return false;
    }
  }
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("lotto_theme_v2", theme);
  } catch {
    // ignore
  }
}

function initTheme() {
  const saved = (() => {
    try {
      return localStorage.getItem("lotto_theme_v2");
    } catch {
      return null;
    }
  })();
  if (saved === "light" || saved === "dark") {
    applyTheme(saved);
    return;
  }
  const prefersLight = window.matchMedia?.("(prefers-color-scheme: light)")?.matches;
  applyTheme(prefersLight ? "light" : "dark");
}

function setGeneratedAt(d) {
  const el = $("generatedAt");
  if (el) el.textContent = d ? formatTime(d) : "-";
}

function setAnnounce(text) {
  const el = $("announceText");
  if (el) el.textContent = text;
}

function renderHistory(history) {
  const el = $("history");
  const count = $("historyCount");
  if (count) count.textContent = String(history.length);
  if (!el) return;

  el.innerHTML = "";
  if (!history.length) {
    const empty = document.createElement("div");
    empty.style.color = "var(--muted)";
    empty.style.fontSize = "12px";
    empty.textContent = "히스토리가 비어 있어요.";
    el.appendChild(empty);
    return;
  }

  for (const item of history) {
    const wrap = document.createElement("div");
    wrap.className = "history-item";

    const top = document.createElement("div");
    top.className = "history-top";

    const time = document.createElement("span");
    time.textContent = formatTime(new Date(item.at));

    const meta = document.createElement("span");
    meta.textContent = `${(item.sets?.length || 0)}세트`;

    top.appendChild(time);
    top.appendChild(meta);

    const nums = document.createElement("div");
    nums.className = "history-numbers";
    nums.textContent = setsToText(item.sets || []);

    wrap.appendChild(top);
    wrap.appendChild(nums);
    el.appendChild(wrap);
  }
}

function createSetRow(idx) {
  const row = document.createElement("div");
  row.className = "set-row";

  const left = document.createElement("div");
  left.style.minWidth = "0";
  left.style.flex = "1";

  const title = document.createElement("div");
  title.className = "set-title";
  title.textContent = `${idx + 1}세트`;

  const balls = document.createElement("div");
  balls.className = "balls";

  left.appendChild(title);
  left.appendChild(balls);

  const btn = document.createElement("button");
  btn.className = "icon-btn";
  btn.type = "button";
  btn.title = "이 세트만 복사";
  btn.setAttribute("aria-label", "이 세트만 복사");
  btn.textContent = "⎘";
  btn.disabled = true;

  row.appendChild(left);
  row.appendChild(btn);

  return { row, balls, btn };
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function startMachineSim() {
  const cage = $("cage");
  const cloud = $("ballCloud");
  if (!cage || !cloud) return () => {};

  const nodes = Array.from(cloud.querySelectorAll(".m-ball"));
  const balls = nodes.map((el) => {
    const sizePx = Number.parseFloat(getComputedStyle(el).width) || 30;
    const r = sizePx / 2;
    return { el, x: 0, y: 0, vx: 0, vy: 0, r };
  });

  let spin = false;
  let raf = 0;
  let last = performance.now();

  const computeBounds = () => {
    const rect = cage.getBoundingClientRect();
    // usable radius inside cage border
    const R = Math.max(40, rect.width / 2 - 18);
    return { R };
  };

  let { R } = computeBounds();
  const onResize = () => {
    ({ R } = computeBounds());
  };
  window.addEventListener("resize", onResize);

  // init random positions/velocities
  for (const b of balls) {
    const a = rand(0, Math.PI * 2);
    const rr = rand(0, R - b.r - 6);
    b.x = Math.cos(a) * rr;
    b.y = Math.sin(a) * rr;
    b.vx = rand(-30, 30);
    b.vy = rand(-30, 30);
    b.el.style.setProperty("--x", b.x.toFixed(2));
    b.el.style.setProperty("--y", b.y.toFixed(2));
  }

  const step = (t) => {
    const dt = Math.min(0.04, (t - last) / 1000);
    last = t;

    const accel = spin ? 520 : 60; // spinning => strong chaos
    const damping = spin ? 0.985 : 0.96;
    const maxV = spin ? 520 : 120;

    for (const b of balls) {
      // random push (big & continuous when spinning)
      b.vx += rand(-accel, accel) * dt;
      b.vy += rand(-accel, accel) * dt;

      // clamp
      b.vx = clamp(b.vx, -maxV, maxV);
      b.vy = clamp(b.vy, -maxV, maxV);

      // integrate
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // damping
      b.vx *= damping;
      b.vy *= damping;

      // collide with circular boundary
      const limit = R - b.r - 6;
      const d = Math.hypot(b.x, b.y);
      if (d > limit) {
        // push back to boundary and reflect velocity
        const nx = b.x / (d || 1);
        const ny = b.y / (d || 1);
        b.x = nx * limit;
        b.y = ny * limit;

        const dot = b.vx * nx + b.vy * ny;
        b.vx = b.vx - 2 * dot * nx;
        b.vy = b.vy - 2 * dot * ny;

        // little boost to avoid sticking
        b.vx += rand(-80, 80) * dt;
        b.vy += rand(-80, 80) * dt;
      }

      b.el.style.setProperty("--x", b.x.toFixed(2));
      b.el.style.setProperty("--y", b.y.toFixed(2));
    }

    raf = window.requestAnimationFrame(step);
  };

  raf = window.requestAnimationFrame(step);

  return {
    setSpinning: (on) => {
      spin = Boolean(on);
    },
    stop: () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    },
  };
}

function makeMachineBalls() {
  const cloud = $("ballCloud");
  if (!cloud) return;
  cloud.innerHTML = "";

  // 머신 내부: 1~45 공 45개 (번호 표기)
  const count = 45;
  for (let i = 0; i < count; i++) {
    const n = i + 1;
    const b = document.createElement("div");
    b.className = `m-ball ${getBallTier(n)}`;
    b.textContent = String(n);

    const size = 26 + Math.floor(Math.random() * 10); // 26~35
    b.style.setProperty("--size", `${size}px`);
    cloud.appendChild(b);
  }
}

function showOutputBall(n) {
  const el = $("outputBall");
  if (!el) return;
  el.className = `output-ball ${getBallTier(n)}`;
  el.textContent = String(n);
  // retrigger
  void el.offsetWidth; // eslint-disable-line no-unused-expressions
  el.classList.add("show");
}

function clearOutputBall() {
  const el = $("outputBall");
  if (!el) return;
  el.className = "output-ball";
  el.textContent = "";
}

async function animateDrawAll(sets, { onPick }) {
  const machine = $("machine");

  // “모션 줄이기”가 켜져 있어도, 번호는 반드시 1개씩 순서대로 등장해야 함
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const preSpin = reduceMotion ? 250 : 900;
  const preOut = reduceMotion ? 120 : 380;
  const afterOut = reduceMotion ? 160 : 420;
  const afterPick = reduceMotion ? 80 : 260;

  machine?.classList.add("spinning");
  setAnnounce("공들이 통 안에서 빙글빙글 섞이는 중…");
  clearOutputBall();
  await sleep(preSpin);

  for (let si = 0; si < sets.length; si++) {
    for (let i = 0; i < sets[si].length; i++) {
      const n = sets[si][i];
      setAnnounce(`${si + 1}세트 ${i + 1}번째 공 추첨 중…`);
      await sleep(preOut);
      showOutputBall(n);
      await sleep(afterOut);
      onPick(si, i, n);
      await sleep(afterPick);
    }
  }

  machine?.classList.remove("spinning");
  clearOutputBall();
  setAnnounce("추첨 완료! (다시 [추첨] 가능)");
  await sleep(900);
  setAnnounce("[추첨] 버튼을 눌러 시작하세요.");
}

function main() {
  initTheme();
  makeMachineBalls();
  const sim = startMachineSim();

  const drawBtn = $("drawBtn");
  const copyBtn = $("copyBtn");
  const clearHistoryBtn = $("clearHistoryBtn");
  const themeToggle = $("themeToggle");
  const setCount = $("setCount");
  const sortNumbers = $("sortNumbers");
  const avoidRecent = $("avoidRecent");
  const results = $("results");

  let history = loadHistory();
  let currentSets = [];
  renderHistory(history);
  setGeneratedAt(null);
  setAnnounce("[추첨] 버튼을 눌러 시작하세요.");
  if (setCount) setCount.value = String(normalizeSetCount(setCount.value));

  let isDrawing = false;
  const setUIBusy = (busy) => {
    isDrawing = busy;
    if (drawBtn) drawBtn.disabled = busy;
    if (copyBtn) copyBtn.disabled = busy;
    if (clearHistoryBtn) clearHistoryBtn.disabled = busy;
    if (themeToggle) themeToggle.disabled = busy;
    if (setCount) setCount.disabled = busy;
    if (sortNumbers) sortNumbers.disabled = busy;
    if (avoidRecent) avoidRecent.disabled = busy;
  };

  themeToggle?.addEventListener("click", () => {
    const cur = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    applyTheme(cur === "light" ? "dark" : "light");
  });

  setCount?.addEventListener("input", () => {
    setCount.value = String(normalizeSetCount(setCount.value));
  });

  drawBtn?.addEventListener("click", async () => {
    if (isDrawing) return;
    setUIBusy(true);

    const cnt = normalizeSetCount(setCount?.value ?? 1);
    const opts = {
      sortNumbers: Boolean(sortNumbers?.checked ?? true),
      avoidRecent: Boolean(avoidRecent?.checked ?? false),
      recentWeights: buildRecentWeights(history),
    };

    currentSets = Array.from({ length: cnt }, () => generateSet(opts));

    const now = new Date();
    setGeneratedAt(now);
    history = [{ at: now.getTime(), sets: currentSets }, ...history].slice(0, MAX_HISTORY);
    saveHistory(history);
    renderHistory(history);

    // prepare results UI shells
    if (results) results.innerHTML = "";
    const shells = currentSets.map((_, idx) => {
      const s = createSetRow(idx);
      results?.appendChild(s.row);
      return s;
    });

    sim?.setSpinning(true);
    await animateDrawAll(currentSets, {
      onPick: (si, _i, n) => {
        const b = document.createElement("div");
        b.className = `ball ${getBallTier(n)}`;
        b.textContent = String(n);
        shells[si].balls.appendChild(b);
      },
    });
    sim?.setSpinning(false);

    // enable copy per set after draw done
    shells.forEach((s, idx) => {
      s.btn.disabled = false;
      s.btn.addEventListener("click", async () => {
        const ok = await copyText(currentSets[idx].join(", "));
        showToast(ok ? "세트가 복사됐어요." : "복사에 실패했어요.");
      });
    });

    showToast(`${cnt}세트 추첨 완료!`);
    setUIBusy(false);
  });

  copyBtn?.addEventListener("click", async () => {
    if (!currentSets.length) {
      showToast("먼저 [추첨]을 눌러주세요.");
      return;
    }
    const ok = await copyText(setsToText(currentSets));
    showToast(ok ? "전체 결과가 복사됐어요." : "복사에 실패했어요.");
  });

  clearHistoryBtn?.addEventListener("click", () => {
    history = [];
    currentSets = [];
    saveHistory(history);
    renderHistory(history);
    if (results) results.innerHTML = "";
    setGeneratedAt(null);
    showToast("히스토리를 초기화했어요.");
  });
}

document.addEventListener("DOMContentLoaded", main);
