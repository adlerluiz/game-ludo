/* ==========================================================================
   LUDO — Efeitos Sonoros Sintetizados (Web Audio API, zero assets externos)
   ========================================================================== */
(function (global) {
  "use strict";

  const Ludo = (global.Ludo = global.Ludo || {});
  const STORAGE_KEY = "ludo.soundMuted";

  let ctx = null;
  let muted = false;

  try {
    muted = localStorage.getItem(STORAGE_KEY) === "1";
  } catch (_) {
    muted = false;
  }

  function getContext() {
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
      }
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type, volume, delay) {
    if (muted) return;
    const ac = getContext();
    if (!ac) return;

    const start = ac.currentTime + (delay || 0);
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume || 0.08, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function noiseBurst(duration, startFreq, endFreq, volume, delay) {
    if (muted) return;
    const ac = getContext();
    if (!ac) return;

    const start = ac.currentTime + (delay || 0);
    const bufferSize = Math.max(1, Math.floor(ac.sampleRate * duration));
    const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ac.createBufferSource();
    src.buffer = buffer;

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(startFreq, start);
    if (endFreq && endFreq !== startFreq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + duration);
    }

    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume || 0.14, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(start);
    src.stop(start + duration + 0.04);
  }

  function sweepTone(startFreq, endFreq, duration, type, volume, delay) {
    if (muted) return;
    const ac = getContext();
    if (!ac) return;

    const start = ac.currentTime + (delay || 0);
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || "sawtooth";
    osc.frequency.setValueAtTime(startFreq, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume || 0.1, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  function getActiveThemeId(explicitThemeId) {
    if (explicitThemeId) return explicitThemeId;
    if (Ludo.Themes && typeof Ludo.Themes.getCurrent === "function") {
      const t = Ludo.Themes.getCurrent();
      if (t && t.id) return t.id;
    }
    return "default";
  }

  const Sound = {
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      try {
        localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
      } catch (_) {}
      return muted;
    },
    roll() {
      [260, 320, 290, 370, 410].forEach((f, i) => {
        tone(f, 0.055, "triangle", 0.06, i * 0.055);
      });
    },
    step() {
      tone(520, 0.06, "sine", 0.06, 0);
    },
    exitYard() {
      tone(440, 0.08, "triangle", 0.07, 0);
      tone(660, 0.12, "triangle", 0.08, 0.07);
    },
    capture(themeId) {
      const theme = getActiveThemeId(themeId);
      if (theme === "ww2") {
        // Tiro de canhão de tanque: impacto grave + explosão filtrada
        sweepTone(145, 32, 0.34, "sine", 0.22, 0);
        noiseBurst(0.14, 1800, 320, 0.2, 0);
        noiseBurst(0.55, 680, 95, 0.18, 0.04);
        sweepTone(90, 28, 0.42, "triangle", 0.12, 0.05);
        return;
      }
      if (theme === "alien") {
        // Tiro a laser de OVNI: "pew" agudo descendente + impacto de plasma
        sweepTone(2100, 260, 0.16, "sawtooth", 0.11, 0);
        sweepTone(1500, 180, 0.18, "square", 0.06, 0.02);
        noiseBurst(0.18, 2600, 420, 0.11, 0.11);
        sweepTone(420, 110, 0.24, "sine", 0.09, 0.14);
        return;
      }
      // Clássico
      tone(300, 0.09, "sawtooth", 0.055, 0);
      tone(220, 0.11, "sawtooth", 0.05, 0.07);
      tone(580, 0.14, "triangle", 0.08, 0.15);
    },
    finishPiece() {
      tone(523.25, 0.1, "triangle", 0.08, 0);
      tone(659.25, 0.1, "triangle", 0.08, 0.09);
      tone(783.99, 0.16, "triangle", 0.09, 0.18);
    },
    victory() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => tone(f, 0.22, "triangle", 0.09, i * 0.11));
    },
    skip() {
      tone(240, 0.12, "sine", 0.05, 0);
      tone(190, 0.16, "sine", 0.045, 0.09);
    },
  };

  Ludo.Sound = Sound;
})(window);
