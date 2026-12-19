// Tessera sheet for React (18 and 19) — copy this file into your app, or import "@vyhuit/tessera/react/TessSheet"
// (then add "@vyhuit/tessera" to Next.js transpilePackages: the file is TypeScript source).
//
//   const [open, setOpen] = useState(false);
//   <TessSheet open={open} onClose={() => setOpen(false)} title="Edit app"
//              footer={<button className="tess-btn tess-btn--block" onClick={save}>Save</button>}>
//     <form>…</form>
//   </TessSheet>
//
// Tessera builds the <dialog> (Esc, backdrop tap, drag to dismiss, focus trap, scroll lock, keyboard avoidance).
// React renders children and footer into it through portals, so state, context and events stay in your tree.
// `open` is controlled: the user closing the sheet calls onClose(); closing by setting open={false} does not.
// The content stays mounted during the exit animation, then unmounts.
// `actions` are Tessera's bar actions ({ label, onClick, busy }), see the catalog: busy actions wait for a Promise.
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type SheetAction = { label: string; onClick?: (sheet: SheetHandle) => unknown; primary?: boolean; tone?: "danger"; busy?: boolean };
type SheetHandle = {
  el: HTMLDialogElement;
  setTitle(title: string): SheetHandle;
  setActions(actions: SheetAction[] | null): SheetHandle;
  setError(message: string | null): SheetHandle;
  close(result?: unknown): Promise<void>;
};
type SheetApi = { sheet(options: Record<string, unknown>): SheetHandle };

export type TessSheetProps = {
  open: boolean;
  /** Called when the user closes the sheet (Close, Esc, backdrop, drag, or a busy action that finished). */
  onClose?: (result?: unknown) => void;
  title?: string;
  children?: ReactNode;
  /** Sticky bar under the content (main actions, status). */
  footer?: ReactNode;
  /** Buttons in the top bar, as Tessera actions. */
  actions?: SheetAction[] | null;
  /** Docks right on wide screens. */
  side?: boolean;
  /** Fixed ~90% height on phones. */
  tall?: boolean;
  /** Esc, backdrop tap, drag and Close button (default true). */
  dismissible?: boolean;
  /** Every action is a busy (async) action. */
  busy?: boolean;
  className?: string;
  /** Class of the element that holds `children` (default "tess-stack"). */
  bodyClassName?: string;
  /** The Tessera sheet, once open (e.g. to call setError). */
  sheetRef?: { current: SheetHandle | null };
};

let waiting: Promise<SheetApi> | null = null;
/** tessera.js is a deferred script; React may hydrate before it has run. */
function whenTessera(): Promise<SheetApi> {
  const get = () => (window as unknown as { Tessera?: SheetApi }).Tessera;
  const now = get();
  if (now) return Promise.resolve(now);
  waiting ??= new Promise((resolve) => {
    const check = () => { const T = get(); if (T) { clearInterval(timer); resolve(T); } };
    const timer = setInterval(check, 50);
    window.addEventListener("load", check, { once: true });
  });
  return waiting;
}

type Hosts = { body: HTMLDivElement; foot: HTMLDivElement | null };

export function TessSheet({
  open, onClose, title = "", children, footer, actions = null, side = false, tall = false, dismissible = true,
  busy = false, className = "", bodyClassName = "tess-stack", sheetRef,
}: TessSheetProps) {
  const [hosts, setHosts] = useState<Hosts | null>(null);
  const sheet = useRef<SheetHandle | null>(null);
  const latest = useRef({ onClose, title, actions, sheetRef });
  latest.current = { onClose, title, actions, sheetRef };
  const hasFooter = footer != null && footer !== false;

  useEffect(() => { sheet.current?.setTitle(title); }, [title]);
  useEffect(() => { sheet.current?.setActions(actions); }, [actions]);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    let closedByProp = false;
    let instance: SheetHandle | null = null;
    void whenTessera().then((T) => {
      if (cancelled) return;
      const body = document.createElement("div");
      if (bodyClassName) body.className = bodyClassName;
      const foot = hasFooter ? document.createElement("div") : null;
      if (foot) foot.style.display = "contents";
      instance = T.sheet({
        title: latest.current.title, content: body, footer: foot, actions: latest.current.actions,
        side, tall, dismissible, busy, className,
        onClose: (result?: unknown) => {
          if (sheet.current === instance) { sheet.current = null; if (latest.current.sheetRef) latest.current.sheetRef.current = null; }
          // unmount this sheet's portals only after the exit animation (onClose fires once it has finished)
          setHosts((prev) => (prev?.body === body ? null : prev));
          if (!closedByProp) latest.current.onClose?.(result);
        },
      });
      sheet.current = instance;
      if (latest.current.sheetRef) latest.current.sheetRef.current = instance;
      setHosts({ body, foot });
    });
    return () => {
      cancelled = true;
      if (instance) { closedByProp = true; void instance.close(); }
    };
  }, [open, hasFooter, side, tall, dismissible, busy, className, bodyClassName]);

  if (!hosts) return null;
  return (
    <>
      {createPortal(children, hosts.body)}
      {hosts.foot && hasFooter && createPortal(footer, hosts.foot)}
    </>
  );
}

export default TessSheet;
