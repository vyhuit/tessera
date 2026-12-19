// ── Dialog: replaces window.alert / confirm / prompt (styled, non-blocking, animated) ──
//   if (await Tessera.confirm({ title: "Cancel plan?", text: "…", confirmLabel: "Cancel plan", tone: "danger" })) …
//   const v = await Tessera.prompt({ title: "Quota", label: "Tokens / day", inputmode: "numeric", validate: (v) => … });
//   await Tessera.alert("Saved");
// Esc or a click outside cancels (confirm → false, prompt → null).
// Async confirm (opt-in): onConfirm(value) runs when the user confirms (prompt: after validation, with the text).
//   While it runs the buttons are disabled and the confirm button shows a spinner; Esc/outside do nothing.
//   Resolved → the dialog closes with its usual value (true / the text), unless it resolved to false or { keepOpen: true }.
//   Rejected/thrown → the dialog stays open and shows the error's message (prompt: under the field).
//   if (await Tessera.confirm({ title: "Delete?", tone: "danger", onConfirm: () => api.delete(id) })) toast("Deleted");
const TONE_ICON = { danger: ["bad", "alert"], warn: ["warn", "alert-circle"], ok: ["ok", "check-circle"], info: ["info", "info"] };

function dialog({ title = "", text = "", icon = null, tone = "", input = null, actions = [], stack = false, onConfirm = null }) {
  return new Promise((resolve) => {
    const d = document.createElement("dialog");
    const tid = nextId("tess-dlg");
    d.className = "tess-dialog";
    d.setAttribute("aria-labelledby", tid);
    d.setAttribute("role", tone === "danger" ? "alertdialog" : "dialog");
    const [toneVar, toneIcon] = TONE_ICON[tone] || [];
    const ic = icon === false ? "" : icon || toneIcon;
    d.innerHTML = `<form class="tess-dialog__panel" method="dialog" novalidate ${toneVar ? `style="--tone:var(--tess-color-${toneVar})"` : ""}>
      ${ic ? `<div class="tess-dialog__icon">${icon_(ic)}</div>` : ""}
      <h2 class="tess-dialog__title" id="${tid}" tabindex="-1">${esc(title)}</h2>
      ${text ? `<p class="tess-dialog__text">${esc(text)}</p>` : ""}
      ${input ? `<label class="tess-field tess-dialog__field">${input.label ? `<span class="tess-field__label">${esc(input.label)}</span>` : ""}
        <input class="tess-input" name="v" autocomplete="off" type="${esc(input.type || "text")}" ${input.inputmode ? `inputmode="${esc(input.inputmode)}"` : ""}
          placeholder="${esc(input.placeholder || "")}" value="${esc(input.value ?? "")}">
        <span class="tess-field__error" hidden></span>${input.hint ? `<span class="tess-field__hint">${esc(input.hint)}</span>` : ""}</label>` : ""}
      ${onConfirm && !input ? `<p class="tess-dialog__error" role="alert" hidden></p>` : ""}
      <div class="tess-dialog__actions${stack ? " tess-dialog__actions--stack" : ""}"></div></form>`;
    const form = d.querySelector("form");
    const inp = d.querySelector("input");
    const err = d.querySelector(".tess-field__error");
    const box = d.querySelector(".tess-dialog__actions");
    let settled = false, busy = false;
    const finish = async (value) => {
      if (settled || busy) return;
      settled = true;
      d.classList.remove("is-open");
      await wait(160);
      d.close(); d.remove(); scrollLock.off();
      resolve(value);
    };
    const showError = (msg) => {
      const box_ = inp ? err : d.querySelector(".tess-dialog__error");
      box_.textContent = msg; box_.hidden = false;
      if (inp) { inp.setAttribute("aria-invalid", "true"); inp.focus(); }
    };
    let subBtn = null;
    for (const a of actions) {
      const b = document.createElement("button");
      b.type = a.submit ? "submit" : "button";
      b.className = `tess-btn ${a.className || "tess-btn--secondary"}`;
      b.textContent = a.label;
      if (!a.submit) b.addEventListener("click", () => finish(a.value));
      else subBtn = b;
      box.append(b);
    }
    // confirmed: run onConfirm (busy) when given, then close with `value`
    const confirmWith = async (value) => {
      if (!onConfirm) return finish(value);
      busy = true;
      const errEl = inp ? err : d.querySelector(".tess-dialog__error");
      errEl.hidden = true;
      const others = [...box.querySelectorAll("button")].filter((x) => x !== subBtn);
      others.forEach((x) => { x.disabled = true; });
      if (inp) inp.readOnly = true;
      subBtn.classList.add("is-busy"); subBtn.setAttribute("aria-busy", "true");
      let r, failed = false;
      try { r = await onConfirm(value); } catch (e) { failed = true; r = e; }
      busy = false;
      others.forEach((x) => { x.disabled = false; });
      if (inp) inp.readOnly = false;
      subBtn.classList.remove("is-busy"); subBtn.removeAttribute("aria-busy");
      if (failed) return showError((r && r.message) || (typeof r === "string" && r) || t("error"));
      if (r === false || r?.keepOpen) return;
      finish(value);
    };
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (busy) return;
      const sub = actions.find((a) => a.submit);
      if (!sub) return;
      if (inp) {
        const v = inp.value;
        const msg = input.required && !v.trim() ? t("required") : input.validate?.(v) || "";
        if (msg) { showError(msg); return; }
        confirmWith(v);
      } else confirmWith(sub.value);
    });
    inp?.addEventListener("input", () => { err.hidden = true; inp.removeAttribute("aria-invalid"); });
    d.addEventListener("cancel", (e) => { e.preventDefault(); finish(actions.find((a) => a.cancel)?.value ?? null); });
    d.addEventListener("click", (e) => { if (e.target === d) finish(actions.find((a) => a.cancel)?.value ?? null); });
    document.body.append(d);
    scrollLock.on();
    d.showModal();
    (inp || d.querySelector(`#${tid}`)).focus();
    if (inp) inp.select();
    requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add("is-open")));
  });
}
const icon_ = (n) => icon(n);
const asOpts = (o) => (typeof o === "string" ? { title: o } : o || {});

function alert_(o) {
  o = asOpts(o);
  return dialog({ ...o, actions: [{ label: o.okLabel || t("ok"), value: true, submit: true, cancel: true, className: "" }] });
}
function confirm_(o) {
  o = asOpts(o);
  const danger = o.tone === "danger";
  return dialog({ ...o, actions: [
    { label: o.cancelLabel || t("cancel"), value: false, cancel: true },
    { label: o.confirmLabel || t("ok"), value: true, submit: true, className: danger ? "tess-btn--danger" : "" },
  ] });
}
function prompt_(o) {
  o = asOpts(o);
  const input = { label: o.label, value: o.value, placeholder: o.placeholder, type: o.type, inputmode: o.inputmode, hint: o.hint, validate: o.validate, required: o.required };
  return dialog({ ...o, icon: o.icon ?? false, input, actions: [
    { label: o.cancelLabel || t("cancel"), value: null, cancel: true },
    { label: o.confirmLabel || t("ok"), submit: true, className: "" },
  ] });
}
// Pick one of several options (action sheet): await Tessera.choose({ title, options: [{label, value, tone}] })
function choose(o) {
  o = asOpts(o);
  return dialog({ ...o, icon: o.icon ?? false, stack: true, actions: [
    ...(o.options || []).map((x) => ({ label: x.label, value: x.value, className: x.tone === "danger" ? "tess-btn--danger-soft" : "tess-btn--tinted" })),
    { label: o.cancelLabel || t("cancel"), value: null, cancel: true },
  ] });
}
