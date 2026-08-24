(function () {
  "use strict";

  // ---------------------------------------------------------------
  // 時刻データ
  //  時間・分の読み（音声用）と、表示用の文字列を作る。
  //  30分は「はん」で統一（ふつう・むずかしい共通）。
  // ---------------------------------------------------------------
  var HOUR_YOMI = {
    1: "いちじ", 2: "にじ", 3: "さんじ", 4: "よじ", 5: "ごじ", 6: "ろくじ",
    7: "しちじ", 8: "はちじ", 9: "くじ", 10: "じゅうじ", 11: "じゅういちじ", 12: "じゅうにじ"
  };
  var MIN_YOMI = {
    5: "ごふん", 10: "じゅっぷん", 15: "じゅうごふん", 20: "にじゅっぷん",
    25: "にじゅうごふん", 30: "はん", 35: "さんじゅうごふん", 40: "よんじゅっぷん",
    45: "よんじゅうごふん", 50: "ごじゅっぷん", 55: "ごじゅうごふん"
  };

  function makeTime(h, m) {
    return { id: h + ":" + m, h: h, m: m };
  }

  // 音声用（ひらがなの読み）
  function timeYomi(t) {
    var s = HOUR_YOMI[t.h];
    if (t.m === 0) return s;
    if (t.m === 30) return s + "はん";
    return s + " " + MIN_YOMI[t.m];
  }

  // 表示用（数字＋ひらがな）。時間の数字を青にして、短い針と色を揃える
  function timeMarkup(t) {
    var s = '<span class="time-hour">' + t.h + '</span><span class="time-unit">じ</span>';
    if (t.m === 30) {
      s += '<span class="time-unit time-min">はん</span>';
    } else if (t.m !== 0) {
      s += '<span class="time-min">' + t.m + '</span><span class="time-unit">ふん</span>';
    }
    return s;
  }

  // ---------------------------------------------------------------
  // むずかしさ
  //  easy  : ◯時（長い針は12で固定）
  //  normal: ◯時 と ◯時半
  //  hard  : 5分きざみ（長い針が数字の真上にくる）
  // ---------------------------------------------------------------
  var LEVELS = {
    easy:   { minutes: [0],  minuteLabels: false },
    normal: { minutes: [0, 30], minuteLabels: false },
    hard:   { minutes: [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55], minuteLabels: true }
  };

  var CHOICES_PER_ROUND = 3;
  var PROGRESS_GOAL = 5;

  // ---------------------------------------------------------------
  // 時計SVG
  //  viewBox 200x200。短い針は青く太く、長い針は細くグレー。
  //  短い針の角度は本物と同じ（30°×時 + 0.5°×分）。
  //  hard のときは外側に 5,10,15… の小さな分の数字を出す。
  // ---------------------------------------------------------------
  function polar(cx, cy, r, deg) {
    var rad = (deg - 90) * Math.PI / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function makeClockMarkup(t, opts) {
    opts = opts || {};
    var C = 100;
    // 外側の分の数字を出すときだけ、はみ出さないよう描画範囲を少し広げる
    var vb = opts.minuteLabels ? "-16 -16 232 232" : "0 0 200 200";
    var s = '<svg class="clock" viewBox="' + vb + '" xmlns="http://www.w3.org/2000/svg">';
    s += '<circle class="face" cx="100" cy="100" r="93"/>';

    var i, p, q;
    // 目盛り（12か所）
    for (i = 0; i < 12; i++) {
      p = polar(C, C, 88, i * 30);
      q = polar(C, C, 82, i * 30);
      s += '<line class="tick" x1="' + p.x.toFixed(1) + '" y1="' + p.y.toFixed(1) +
           '" x2="' + q.x.toFixed(1) + '" y2="' + q.y.toFixed(1) + '"/>';
    }
    // 時間の数字（1〜12）
    for (i = 1; i <= 12; i++) {
      p = polar(C, C, 66, i * 30);
      s += '<text class="num" x="' + p.x.toFixed(1) + '" y="' + p.y.toFixed(1) +
           '" text-anchor="middle" dy="0.36em">' + i + '</text>';
    }
    // 分の数字（hardのみ、文字盤の外側）
    if (opts.minuteLabels) {
      for (i = 1; i <= 12; i++) {
        p = polar(C, C, 104, i * 30);
        s += '<text class="mnum" x="' + p.x.toFixed(1) + '" y="' + p.y.toFixed(1) +
             '" text-anchor="middle" dy="0.36em">' + (i * 5 === 60 ? 60 : i * 5) + '</text>';
      }
    }

    var minDeg = t.m * 6;
    var hourDeg = (t.h % 12) * 30 + t.m * 0.5;
    // 長い針（先に描いて短い針を上に）
    p = polar(C, C, 74, minDeg);
    s += '<line class="hand-min" x1="100" y1="100" x2="' + p.x.toFixed(1) + '" y2="' + p.y.toFixed(1) + '"/>';
    // 短い針
    p = polar(C, C, 50, hourDeg);
    s += '<line class="hand-hour" x1="100" y1="100" x2="' + p.x.toFixed(1) + '" y2="' + p.y.toFixed(1) + '"/>';
    s += '<circle class="pin" cx="100" cy="100" r="8"/>';
    s += '<circle class="pin-in" cx="100" cy="100" r="3"/>';
    s += '</svg>';
    return s;
  }

  // ---------------------------------------------------------------
  // 出題
  //  正解1つ＋まぎらわしい選択肢2つ。
  //  ・同じ時で分だけ違う（4じ ↔ 4じはん）
  //  ・同じ分で時だけ違う（4じ ↔ 7じ）
  //  を優先して混ぜ、足りなければランダムで埋める。
  // ---------------------------------------------------------------
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function otherHours(h) {
    var out = [];
    for (var i = 1; i <= 12; i++) if (i !== h) out.push(i);
    return out;
  }

  function buildRound(level) {
    var mins = LEVELS[level].minutes;
    var target = makeTime(pick([1,2,3,4,5,6,7,8,9,10,11,12]), pick(mins));
    var pool = [];
    var used = {};
    used[target.id] = true;

    function add(t) {
      if (used[t.id]) return;
      used[t.id] = true;
      pool.push(t);
    }

    // 同じ時・違う分（分が1種類しかない easy では出ない）
    var sameHour = mins.filter(function (m) { return m !== target.m; });
    if (sameHour.length) add(makeTime(target.h, pick(sameHour)));
    // 同じ分・違う時
    add(makeTime(pick(otherHours(target.h)), target.m));
    // 念のため埋める
    var guard = 0;
    while (pool.length < CHOICES_PER_ROUND - 1 && guard++ < 50) {
      add(makeTime(pick(otherHours(target.h)), pick(mins)));
    }

    return { target: target, choices: shuffle([target].concat(pool.slice(0, CHOICES_PER_ROUND - 1))) };
  }

  // ---------------------------------------------------------------
  // DOM
  // ---------------------------------------------------------------
  var startOverlay = document.getElementById("start-overlay");
  var screenHome = document.getElementById("screen-home");
  var screenPlay = document.getElementById("screen-play");
  var topbar = screenPlay.querySelector(".play-topbar");
  var stageEl = document.getElementById("stage");
  var promptLabel = document.getElementById("prompt-label");
  var promptGlyph = document.getElementById("prompt-glyph");
  var choicesEl = document.getElementById("choices");
  var btnBack = document.getElementById("btn-back");
  var btnReplay = document.getElementById("btn-replay");
  var trainTrack = document.getElementById("train-track");
  var celebrateTrainEl = document.getElementById("celebrate-train");
  var progressTrainEl = document.getElementById("progress-train");
  var goalCelebrateEl = document.getElementById("goal-celebrate");
  var levelButtons = document.querySelectorAll(".level-btn");

  var currentMode = null;     // "read" | "find"
  var currentLevel = "easy";  // "easy" | "normal" | "hard"
  var currentTarget = null;
  var locked = false;
  var progress = 0;

  // ---------------------------------------------------------------
  // むずかしさの選択（localStorageに保存）
  // ---------------------------------------------------------------
  function setLevel(level, save) {
    if (!LEVELS[level]) level = "easy";
    currentLevel = level;
    for (var i = 0; i < levelButtons.length; i++) {
      var b = levelButtons[i];
      if (b.getAttribute("data-level") === level) b.classList.add("is-active");
      else b.classList.remove("is-active");
    }
    if (save) {
      try { localStorage.setItem("kids-clock-level", level); } catch (e) {}
    }
  }
  (function restoreLevel() {
    var saved = null;
    try { saved = localStorage.getItem("kids-clock-level"); } catch (e) {}
    setLevel(saved || "easy", false);
  })();
  for (var li = 0; li < levelButtons.length; li++) {
    levelButtons[li].addEventListener("click", function (e) {
      setLevel(e.currentTarget.getAttribute("data-level"), true);
    });
  }

  // ---------------------------------------------------------------
  // サイズの実測（min()に頼らずJSで決める）
  // ---------------------------------------------------------------
  var FIND_GAP = 26;
  var READ_GAP = 14;

  function updateLayoutSizes() {
    if (screenPlay.hidden) return;
    stageEl.style.top = topbar.offsetHeight + "px";

    var root = document.documentElement.style;

    if (currentMode === "find") {
      var rect = choicesEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var cs = window.getComputedStyle(choicesEl);
      var availW = rect.width - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) - FIND_GAP * (CHOICES_PER_ROUND - 1);
      var availH = rect.height - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
      var size = Math.floor(Math.min(availW / CHOICES_PER_ROUND, availH, 340));
      if (size < 90) size = 90;
      root.setProperty("--choice-size", size + "px");
      root.setProperty("--clock-size", Math.floor(size * 0.88) + "px");
    } else {
      var srect = stageEl.getBoundingClientRect();
      if (!srect.width || !srect.height) return;
      // 右側の時刻カード：高さの1/3ずつ、幅は画面の約30%
      var colH = srect.height - 2 * 12 - READ_GAP * (CHOICES_PER_ROUND - 1);
      var cardH = Math.floor(Math.min(colH / CHOICES_PER_ROUND, 110));
      if (cardH < 56) cardH = 56;
      var cardW = Math.floor(Math.min(srect.width * 0.32, 300));
      root.setProperty("--choice-w", cardW + "px");
      root.setProperty("--choice-h", cardH + "px");
      root.setProperty("--choice-font", Math.floor(cardH * 0.48) + "px");
      // 左側の時計：残りの幅と高さの小さい方
      var labelH = promptLabel.offsetHeight + 20;
      var clockAvailW = srect.width - cardW - 34 - 40;
      var clockAvailH = srect.height - labelH - 30;
      var clock = Math.floor(Math.min(clockAvailW, clockAvailH, 520));
      if (clock < 140) clock = 140;
      root.setProperty("--prompt-size", clock + "px");
    }
  }

  // ---------------------------------------------------------------
  // 進捗すごろく
  // ---------------------------------------------------------------
  function updateProgressVisual() {
    progressTrainEl.style.left = (progress / PROGRESS_GOAL) * 100 + "%";
  }
  function resetProgress() { progress = 0; updateProgressVisual(); }
  function showGoalCelebrate() {
    goalCelebrateEl.hidden = false;
    restartAnimation(goalCelebrateEl.querySelector(".goal-celebrate-card"));
    SFX.correct();
    setTimeout(function () { goalCelebrateEl.hidden = true; }, 1100);
  }
  function advanceProgress() {
    progress++;
    updateProgressVisual();
    if (progress >= PROGRESS_GOAL) {
      setTimeout(function () { showGoalCelebrate(); resetProgress(); }, 700);
    }
  }

  function restartAnimation(el) {
    el.style.animation = "none";
    // eslint-disable-next-line no-unused-expressions
    el.offsetHeight;
    el.style.animation = "";
  }

  // ---------------------------------------------------------------
  // 1問
  // ---------------------------------------------------------------
  function nextRound() {
    if (!currentMode) return;
    locked = false;
    var round = buildRound(currentLevel);
    currentTarget = round.target;
    var opts = { minuteLabels: LEVELS[currentLevel].minuteLabels };

    stageEl.className = "stage " + (currentMode === "read" ? "layout-read" : "layout-find");

    if (currentMode === "read") {
      promptLabel.textContent = "なんじ かな？";
      promptGlyph.innerHTML = makeClockMarkup(round.target, opts);
    } else {
      promptLabel.textContent = "この じかんは どれ？";
      promptGlyph.innerHTML = timeMarkup(round.target);
    }

    choicesEl.innerHTML = "";
    round.choices.forEach(function (t) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-card";
      btn.innerHTML = currentMode === "read" ? timeMarkup(t) : makeClockMarkup(t, opts);
      btn.setAttribute("data-correct", t.id === round.target.id ? "1" : "0");
      btn.setAttribute("data-yomi", timeYomi(t));
      btn.addEventListener("click", onChoiceTap);
      choicesEl.appendChild(btn);
    });

    updateLayoutSizes();
    speakPrompt();
  }

  // よむ：答えを言ってしまわないよう「なんじかな」だけ。
  // さがす：お題の時刻を読む。
  function speakPrompt() {
    if (!currentTarget) return;
    if (currentMode === "read") Speech.speak("なんじかな？");
    else Speech.speak(timeYomi(currentTarget));
  }

  function onChoiceTap(e) {
    if (locked) return;
    var btn = e.currentTarget;
    if (btn.getAttribute("data-correct") === "1") {
      locked = true;
      btn.classList.add("is-correct");
      SFX.correct();
      Speech.speak(timeYomi(currentTarget));
      celebrate();
      advanceProgress();
      setTimeout(nextRound, 1500);
    } else {
      restartAnimation(btn);
      btn.classList.add("is-wrong");
      SFX.wrong();
      // 押した時刻を読むだけ（減点・×なし）
      Speech.speak(btn.getAttribute("data-yomi"));
      setTimeout(function () { btn.classList.remove("is-wrong"); }, 400);
    }
  }

  function celebrate() {
    trainTrack.hidden = false;
    restartAnimation(celebrateTrainEl);
    setTimeout(function () { trainTrack.hidden = true; }, 1300);
  }

  // ---------------------------------------------------------------
  // 画面遷移
  // ---------------------------------------------------------------
  var modeButtons = document.querySelectorAll(".mode-btn");
  for (var mi = 0; mi < modeButtons.length; mi++) {
    modeButtons[mi].addEventListener("click", function (e) {
      currentMode = e.currentTarget.getAttribute("data-mode");
      screenHome.hidden = true;
      screenPlay.hidden = false;
      resetProgress();
      nextRound();
    });
  }

  btnBack.addEventListener("click", function () {
    locked = true;
    if (Speech.supported) window.speechSynthesis.cancel();
    screenPlay.hidden = true;
    screenHome.hidden = false;
    resetProgress();
  });

  btnReplay.addEventListener("click", speakPrompt);

  var resizeTimer = null;
  function onViewportChange() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(updateLayoutSizes, 100);
  }
  window.addEventListener("resize", onViewportChange);
  window.addEventListener("orientationchange", onViewportChange);

  // ---------------------------------------------------------------
  // 読み上げ（対応端末のみ）
  // ---------------------------------------------------------------
  var Speech = (function () {
    var supported = "speechSynthesis" in window;
    var voice = null;
    function pickVoice() {
      if (!supported) return;
      var voices = window.speechSynthesis.getVoices();
      for (var i = 0; i < voices.length; i++) {
        if (voices[i].lang && voices[i].lang.indexOf("ja") === 0) { voice = voices[i]; break; }
      }
    }
    if (supported) { pickVoice(); window.speechSynthesis.onvoiceschanged = pickVoice; }
    function warmUp() {
      if (!supported) return;
      try { var u = new SpeechSynthesisUtterance(" "); u.lang = "ja-JP"; window.speechSynthesis.speak(u); } catch (e) {}
    }
    function speak(text) {
      if (!supported) return;
      try {
        window.speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(text);
        u.lang = "ja-JP";
        if (voice) u.voice = voice;
        u.rate = 0.85;
        window.speechSynthesis.speak(u);
      } catch (e) {}
    }
    return { speak: speak, warmUp: warmUp, supported: supported };
  })();

  // ---------------------------------------------------------------
  // 効果音（合成音）
  // ---------------------------------------------------------------
  var SFX = (function () {
    var ac = null, master = null;
    function ensureContext() {
      if (ac) return;
      var AC = window.AudioContext || window.webkitAudioContext;
      ac = new AC({ latencyHint: "interactive" });
      master = ac.createGain();
      master.gain.value = 0.4;
      master.connect(ac.destination);
    }
    function primeSilently() {
      try {
        var buffer = ac.createBuffer(1, 1, ac.sampleRate);
        var src = ac.createBufferSource();
        src.buffer = buffer; src.connect(ac.destination); src.start(0);
      } catch (e) {}
    }
    function unlock() {
      ensureContext();
      if (ac.state === "suspended") ac.resume().then(primeSilently);
    }
    function correct() {
      if (!ac) return;
      var now = ac.currentTime;
      [784, 988, 1175].forEach(function (freq, idx) {
        var t = now + idx * 0.09;
        var osc = ac.createOscillator(); var gain = ac.createGain();
        osc.type = "triangle"; osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.4, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
        osc.connect(gain); gain.connect(master);
        osc.start(t); osc.stop(t + 0.42);
      });
    }
    function wrong() {
      if (!ac) return;
      var now = ac.currentTime;
      var osc = ac.createOscillator(); var gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.15);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain); gain.connect(master);
      osc.start(now); osc.stop(now + 0.17);
    }
    return { unlock: unlock, correct: correct, wrong: wrong };
  })();

  function tryLockLandscape() {
    try {
      if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(function () {});
    } catch (e) {}
  }

  function dismissStart() {
    startOverlay.removeEventListener("touchstart", onStartTap);
    startOverlay.removeEventListener("mousedown", onStartTap);
    SFX.unlock();
    Speech.warmUp();
    tryLockLandscape();
    startOverlay.classList.add("is-hidden");
  }
  function onStartTap(e) { if (e.cancelable) e.preventDefault(); dismissStart(); }
  startOverlay.addEventListener("touchstart", onStartTap, { passive: false });
  startOverlay.addEventListener("mousedown", onStartTap);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("service-worker.js").catch(function () {});
    });
  }
})();
