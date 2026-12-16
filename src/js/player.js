// ── <tess-player>: play/pause + seek + time for any media ──
// <video id="v" src="…"></video>
// <tess-player for="v"></tess-player>                          ← bind an <audio>/<video> by id
// player.media = controller                                     ← or anything with the same shape:
//   { paused, play(), pause(), currentTime (get/set), duration }   (a scene engine, a Web Audio clock, a game loop…)
// player.update({ time, duration, playing })                    ← or drive it by hand (no media) and listen to events
// Events (bubbling): "tess-toggle" detail { playing } · "tess-seek" detail { time } — fired for user actions in every mode.
// Attributes: precision="1" (decimals of seconds shown, default 0) · disabled.
// Anything you put inside <tess-player> (a volume button, a speed select…) is kept and shown at the end of the bar.
// Keys while focus is in the bar: Space/K play-pause, J/L −/+ 5 s; the slider has the usual arrow keys.
class TessPlayer extends HTMLElement {
  connectedCallback() {
    if (!this._ready) {
      this._ready = true;
      const extra = [...this.childNodes];
      this.innerHTML = `<div class="tess-player">
        <button class="tess-icon-btn tess-player__play" type="button"><tess-icon name="play"></tess-icon></button>
        <span class="tess-player__time tess-player__cur">0:00</span>
        <input class="tess-range tess-range--sm tess-player__seek" type="range" min="0" max="0" step="any" value="0">
        <span class="tess-player__time tess-player__dur">0:00</span>
        <span class="tess-player__extra"></span></div>`;
      const $ = (s) => this.querySelector(s);
      this._b = $(".tess-player__play"); this._r = $(".tess-player__seek"); this._c = $(".tess-player__cur"); this._d = $(".tess-player__dur");
      const ex = $(".tess-player__extra");
      ex.append(...extra);
      ex.hidden = !ex.childNodes.length || ![...ex.childNodes].some((n) => n.nodeType === 1 || n.textContent.trim());
      this._r.setAttribute("aria-label", t("seek"));
      this._state = { time: 0, duration: 0, playing: false };
      this._b.addEventListener("click", () => this.toggle());
      this._r.addEventListener("pointerdown", () => { this._scrub = true; this._resume = this.playing; if (this.playing) this.#pause(); });
      const endScrub = () => { if (!this._scrub) return; this._scrub = false; if (this._resume) this.#play(); };
      this._r.addEventListener("pointerup", endScrub);
      this._r.addEventListener("pointercancel", endScrub);
      this._r.addEventListener("change", endScrub);
      this._r.addEventListener("input", () => this.seek(Number(this._r.value), { user: true }));
      this.addEventListener("keydown", (e) => {
        if (e.target === this._r && !["k", "K", " "].includes(e.key)) return;
        if (e.key === " " || e.key === "k" || e.key === "K") { if (e.target.closest("button") && e.target !== this._b && e.key === " ") return; e.preventDefault(); this.toggle(); }
        else if (e.key === "j" || e.key === "J") this.seek(this.time - 5, { user: true });
        else if (e.key === "l" || e.key === "L") this.seek(this.time + 5, { user: true });
      });
    }
    const id = this.getAttribute("for");
    if (id && !this._media) { const m = document.getElementById(id); if (m) this.media = m; else onReady(() => { const m2 = document.getElementById(id); if (m2 && !this._media) this.media = m2; }); }
    this.#render();
    this.#loop();
  }
  disconnectedCallback() { cancelAnimationFrame(this._raf); this._raf = 0; }
  static get observedAttributes() { return ["disabled", "precision"]; }
  attributeChangedCallback() { if (this._ready) this.#render(true); }

  get media() { return this._media || null; }
  set media(m) { this._media = m || null; this.#render(true); if (this.isConnected) this.#loop(); }
  get playing() { return this._media ? !this._media.paused : this._state.playing; }
  get time() { return this._media ? Number(this._media.currentTime) || 0 : this._state.time; }
  get duration() { const d = this._media ? Number(this._media.duration) : this._state.duration; return Number.isFinite(d) && d > 0 ? d : 0; }

  // Manual mode: the app owns the clock and tells the bar what to show
  update({ time, duration, playing } = {}) {
    if (time != null) this._state.time = Number(time) || 0;
    if (duration != null) this._state.duration = Number(duration) || 0;
    if (playing != null) this._state.playing = !!playing;
    this.#render();
  }
  toggle() { this.playing ? this.#pause(true) : this.#play(true); }
  seek(time, { user = false } = {}) {
    const d = this.duration;
    const v = Math.max(0, d ? Math.min(d, time) : time);
    if (this._media) { try { this._media.currentTime = v; } catch { /* not seekable yet */ } }
    else this._state.time = v;
    if (user) this.dispatchEvent(new CustomEvent("tess-seek", { bubbles: true, detail: { time: v } }));
    this.#render(true);
  }
  #play(user) {
    if (this._media) { const r = this._media.play?.(); r?.catch?.(() => {}); } else this._state.playing = true;
    if (user) this.dispatchEvent(new CustomEvent("tess-toggle", { bubbles: true, detail: { playing: true } }));
    this.#render(true);
  }
  #pause(user) {
    if (this._media) this._media.pause?.(); else this._state.playing = false;
    if (user) this.dispatchEvent(new CustomEvent("tess-toggle", { bubbles: true, detail: { playing: false } }));
    this.#render(true);
  }
  #fmt(s) {
    const p = Math.max(0, Math.min(3, Number(this.getAttribute("precision")) || 0));
    s = Math.max(0, s || 0);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    const ss = p ? sec.toFixed(p).padStart(3 + p, "0") : String(Math.floor(sec)).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
  }
  #render(force) {
    if (!this._b) return;
    const d = this.duration, tm = this.time, on = this.playing;
    const dis = this.hasAttribute("disabled") || !d;   // nothing to play until a duration is known
    const key = `${on}|${this.#fmt(tm)}|${this.#fmt(d)}|${dis}|${this._scrub ? "" : tm.toFixed(2)}`;
    if (!force && key === this._key) return;
    this._key = key;
    this._b.disabled = this._r.disabled = dis;
    this._b.setAttribute("aria-label", on ? t("pause") : t("play"));
    const ic = this._b.firstElementChild;
    if (ic.getAttribute("name") !== (on ? "pause" : "play")) ic.setAttribute("name", on ? "pause" : "play");
    if (this._r.max !== String(d)) this._r.max = String(d);
    if (!this._scrub && document.activeElement !== this._r) this._r.value = String(tm);
    syncRange(this._r);
    this._c.textContent = this.#fmt(tm);
    this._d.textContent = this.#fmt(d);
    this._r.setAttribute("aria-valuetext", `${this.#fmt(tm)} / ${this.#fmt(d)}`);
  }
  // One cheap frame loop while a media/controller is bound: works for <video> and for clocks that fire no events.
  #loop() {
    if (this._raf || !this._media) return;
    const tick = () => { this._raf = 0; if (!this.isConnected || !this._media) return; this.#render(); this._raf = requestAnimationFrame(tick); };
    this._raf = requestAnimationFrame(tick);
  }
}
