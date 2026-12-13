/* =========================================================================
   MONSTER BATTLES: TCG (NATIVE WEB PORT v2.5.1)
   MÓDULO DE ÁUDIO HÍBRIDO: 14 SFX MP3 DO APK + 621 VOZES MP3 + BGM SYNTH
   ========================================================================= */
window.AudioEngine = {
  ctx: null,
  enabled: true,
  voicesEnabled: true,
  bgmEnabled: true,
  bgmInterval: null,
  bgmStep: 0,
  sfxCache: {},
  currentVoiceAudio: null,

  SFX_FILES: {
    tap: 'midia/sfx/click.mp3',
    click: 'midia/sfx/click.mp3',
    draw: 'midia/sfx/card_slide.mp3',
    slide: 'midia/sfx/card_slide.mp3',
    summon: 'midia/sfx/card_to_bf.mp3',
    utility: 'midia/sfx/card_to_action_deck.mp3',
    zoom: 'midia/sfx/card_zoom_in.mp3',
    cash: 'midia/sfx/cash.mp3',
    chat: 'midia/sfx/chat.mp3',
    help: 'midia/sfx/help.mp3',
    error: 'midia/sfx/help_error.mp3',
    pvpFound: 'midia/sfx/pvpfound.mp3',
    unfoldCard: 'midia/sfx/unfold_card.mp3',
    packOpen: 'midia/sfx/unfold_pack.mp3',
    rareCard: 'midia/sfx/unfold_rare.mp3',
    epicCard: 'midia/sfx/unfold_epic.mp3'
  },

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.bgmEnabled && this.enabled && !this.bgmInterval) {
      this.startBGM();
    }
  },

  vibrate(ms = 12) {
    try {
      if (navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    } catch (e) {}
  },

  playMp3(src, volume = 0.65) {
    if (!this.enabled || !src) return;
    try {
      const a = new Audio(src);
      a.volume = Math.max(0, Math.min(1, volume));
      a.play().catch(() => {});
    } catch (e) {}
  },

  playVoice(voicePath) {
    if (!this.enabled || !this.voicesEnabled || !voicePath) return;
    try {
      if (this.currentVoiceAudio) {
        this.currentVoiceAudio.pause();
      }
      const v = new Audio(voicePath);
      v.volume = 0.82;
      this.currentVoiceAudio = v;
      v.play().catch(() => {});
    } catch (e) {}
  },

  tone(freq, type, dur, delay = 0, vol = 0.12, slideTo = null) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  },

  play(kind) {
    if (!this.enabled) return;
    if (this.SFX_FILES[kind]) {
      this.playMp3(this.SFX_FILES[kind], kind === 'tap' ? 0.45 : 0.72);
      return;
    }
    switch (kind) {
      case 'evolve':
        this.playMp3(this.SFX_FILES.rareCard, 0.65);
        [330, 440, 554, 659, 880].forEach((f, i) => this.tone(f, 'triangle', 0.16, i * 0.05, 0.1));
        break;
      case 'fusion':
        this.playMp3(this.SFX_FILES.epicCard, 0.75);
        break;
      case 'attack':
        this.vibrate(18);
        this.tone(165, 'sawtooth', 0.14, 0, 0.18, 52);
        this.tone(95, 'square', 0.12, 0.03, 0.14, 38);
        break;
      case 'superEffective':
        this.vibrate(28);
        this.tone(523, 'triangle', 0.1, 0, 0.16);
        this.tone(784, 'triangle', 0.18, 0.06, 0.18, 1046);
        break;
      case 'sharpshoot':
        this.tone(980, 'sawtooth', 0.11, 0, 0.13, 320);
        this.tone(1320, 'sine', 0.09, 0.04, 0.11, 660);
        break;
      case 'poison':
        this.tone(210, 'sawtooth', 0.14, 0, 0.12, 140);
        this.tone(260, 'sine', 0.14, 0.08, 0.11, 165);
        break;
      case 'heal':
        this.tone(440, 'sine', 0.18, 0, 0.12, 587);
        this.tone(659, 'sine', 0.24, 0.09, 0.12, 880);
        break;
      case 'destroy':
        this.vibrate(30);
        this.tone(130, 'sawtooth', 0.24, 0, 0.18, 36);
        break;
      case 'victory':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 'triangle', 0.26, i * 0.11, 0.16));
        break;
      case 'defeat':
        [392, 349, 311, 261].forEach((f, i) => this.tone(f, 'sawtooth', 0.26, i * 0.13, 0.12));
        break;
    }
  },

  startBGM() {
    if (this.bgmInterval) clearInterval(this.bgmInterval);
    const notes = [261.6, 329.6, 392.0, 523.3, 392.0, 329.6, 293.7, 349.2, 440.0, 523.3, 440.0, 349.2, 246.9, 329.6, 392.0, 493.9];
    this.bgmInterval = setInterval(() => {
      if (!this.enabled || !this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
      if (document.hidden) return;
      const n = notes[this.bgmStep % notes.length];
      this.bgmStep++;
      this.tone(n, 'sine', 0.36, 0, 0.025);
      if (this.bgmStep % 4 === 1) {
        this.tone(n * 0.5, 'triangle', 0.55, 0, 0.022);
      }
    }, 440);
  },

  stopBGM() {
    if (this.bgmInterval) {
      clearInterval(this.bgmInterval);
      this.bgmInterval = null;
    }
  },

  syncFromSettings(settings) {
    if (!settings) return;
    this.enabled = settings.master !== false;
    this.voicesEnabled = settings.voices !== false;
    this.bgmEnabled = settings.bgm !== false;
    if (!this.enabled || !this.bgmEnabled) this.stopBGM();
    else if (this.ctx) this.startBGM();
  }
};

window.SFX = window.AudioEngine;
window.addEventListener('pointerdown', () => window.AudioEngine.init(), { once: true, passive: true });
