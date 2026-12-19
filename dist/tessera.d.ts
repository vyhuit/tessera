// Tessera — TypeScript declarations for window.Tessera and the <tess-*> elements.
// Served at /v1/tessera.d.ts and shipped in the package (`types`). Plain global declarations: no imports, so it works
// in any project (React, Svelte, plain TS). Add it to your project once:
//   • npm/git install: `import "@vyhuit/tessera"` picks it up, or add "@vyhuit/tessera" to compilerOptions.types
//   • CDN / same-origin proxy: save it as src/tessera.d.ts (or `/// <reference path="./tessera.d.ts" />`)
// JSX: React 18 reads the global JSX namespace below. React 19 dropped it: also add tessera-react.d.ts.
// Svelte: the svelteHTML namespace below types the elements in markup.
// scripts/check.mjs fails when a name exported on window.Tessera or a <tess-*> element is missing here.

type TesseraTone = "ok" | "bad" | "warn" | "info";
type TesseraContent = Node | string | null | false;

interface TesseraSheetAction {
  label: string;
  /** Runs on click. With `busy`, a returned Promise is awaited (see busy). */
  onClick?: (sheet: TesseraSheet) => unknown;
  /** Bold label (default true). */
  primary?: boolean;
  tone?: "danger";
  /**
   * Async action (default: the sheet's `busy` option). While onClick runs every action is disabled and this one shows
   * a spinner. Resolved → the sheet closes, unless it resolved to `false` or `{ keepOpen: true }`.
   * Rejected/thrown → the sheet stays open and shows the error message. Without busy the return value is ignored.
   */
  busy?: boolean;
}
type TesseraKeepOpen = false | { keepOpen: true };

interface TesseraSheetOptions {
  title?: string;
  content?: TesseraContent;
  actions?: TesseraSheetAction[] | Node | string | null;
  /** Sticky bar under the content. */
  footer?: TesseraContent;
  /** Docks right on wide screens (≥ 720px). */
  side?: boolean;
  /** Fixed ~90% height on phones. */
  tall?: boolean;
  closeLabel?: string;
  /** Esc, backdrop tap, drag and the Close button close it (default true). */
  dismissible?: boolean;
  onClose?: (result?: unknown) => void;
  /** Keep the element in the DOM after closing (reopen with .open()). */
  keep?: boolean;
  mount?: Element;
  className?: string;
  /** Every array action is async (see TesseraSheetAction.busy). Default false. */
  busy?: boolean;
}

interface TesseraSheet {
  readonly el: HTMLDialogElement;
  readonly panel: HTMLElement;
  readonly body: HTMLElement;
  readonly foot: HTMLElement;
  /** True while a busy action runs. */
  readonly busy: boolean;
  /** Resolves with the close result each time the sheet closes. */
  closed: Promise<unknown>;
  onClose: ((result?: unknown) => void) | null;
  dismissible: boolean;
  setTitle(title: string): this;
  setContent(content: TesseraContent): this;
  setFooter(footer: TesseraContent): this;
  setActions(actions: TesseraSheetAction[] | Node | string | null): this;
  /** Error line above the content (role="alert"); null hides it. */
  setError(message: string | null): this;
  open(): this;
  close(result?: unknown): Promise<void>;
}
interface TesseraSheetConstructor { new (options?: TesseraSheetOptions): TesseraSheet }

interface TesseraViewerItem { src: string; alt?: string; [key: string]: unknown }
interface TesseraViewerOptions {
  items?: (TesseraViewerItem | string)[];
  index?: number;
  /** Details panel next to (wide) / under (phone) the image. */
  side?: ((item: TesseraViewerItem, index: number, viewer: TesseraViewer) => Node | string) | null;
  label?: string;
  onChange?: ((index: number, item: TesseraViewerItem) => void) | null;
  onClose?: ((result?: unknown) => void) | null;
  className?: string;
  mount?: Element;
}
interface TesseraViewer {
  readonly el: HTMLDialogElement;
  items: TesseraViewerItem[];
  index: number;
  readonly item: TesseraViewerItem | undefined;
  readonly zoom: number;
  closed: Promise<unknown>;
  open(): this;
  go(index: number): this;
  next(): this;
  prev(): this;
  setItems(items: (TesseraViewerItem | string)[], index?: number): this;
  refresh(): this;
  zoomTo(scale?: number, at?: { x: number; y: number } | null): this;
  close(result?: unknown): Promise<void>;
}
interface TesseraViewerConstructor { new (options?: TesseraViewerOptions): TesseraViewer }

interface TesseraDialogAction { label: string; value?: unknown; submit?: boolean; cancel?: boolean; className?: string }
interface TesseraDialogOptions {
  title?: string;
  text?: string;
  /** Icon name, or false for none (default from tone). */
  icon?: string | false | null;
  tone?: "danger" | "warn" | "ok" | "info" | "";
  input?: { label?: string; value?: string; placeholder?: string; type?: string; inputmode?: string; hint?: string; required?: boolean; validate?: (value: string) => string | void } | null;
  actions?: TesseraDialogAction[];
  /** Buttons stacked vertically. */
  stack?: boolean;
  onConfirm?: ((value: unknown) => unknown) | null;
}
interface TesseraAlertOptions { title?: string; text?: string; icon?: string | false; tone?: TesseraDialogOptions["tone"]; okLabel?: string }
interface TesseraConfirmOptions {
  title?: string; text?: string; icon?: string | false; tone?: TesseraDialogOptions["tone"];
  confirmLabel?: string; cancelLabel?: string;
  /**
   * Async confirm: runs when the user confirms, with the buttons locked and a spinner. Resolved → the dialog closes
   * (unless false / { keepOpen: true }); rejected → it stays open and shows the error message.
   */
  onConfirm?: () => unknown;
}
interface TesseraPromptOptions {
  title?: string; text?: string; icon?: string | false; tone?: TesseraDialogOptions["tone"];
  label?: string; value?: string; placeholder?: string; type?: string; inputmode?: string; hint?: string;
  required?: boolean;
  /** Return an error message to block confirming. */
  validate?: (value: string) => string | void;
  confirmLabel?: string; cancelLabel?: string;
  /** Async confirm with the (validated) text; a rejection shows its message under the field. */
  onConfirm?: (value: string) => unknown;
}
interface TesseraChooseOptions<T = unknown> {
  title?: string; text?: string; icon?: string | false;
  options: { label: string; value: T; tone?: "danger" }[];
  cancelLabel?: string;
}

interface TesseraToastOptions { tone?: TesseraTone | ""; icon?: string; duration?: number; action?: { label: string; onClick?: () => void } | null }

type TesseraMenuItem =
  | "-"
  | { separator: true }
  | { heading: string }
  | { label: string; value?: unknown; icon?: string; hint?: string; checked?: boolean; danger?: boolean; disabled?: boolean; onSelect?: (item: TesseraMenuItem) => void }
  | null | undefined | false;
interface TesseraMenuOptions {
  /** Open at a point instead of next to the anchor. */
  at?: { x: number; y: number } | null;
  align?: "start" | "end";
  /** Title of the bottom sheet on phones (also the menu's accessible name). */
  title?: string;
  label?: string;
  /** Aborting closes the menu; the Promise resolves null. */
  signal?: AbortSignal | null;
}
/** Resolves with the chosen item's value (or label), or null. `.close()` closes it from code (resolves null). */
interface TesseraMenuPromise<T = unknown> extends Promise<T | null> { close(): void }
interface TesseraContextMenuOptions extends Omit<TesseraMenuOptions, "at"> {
  onSelect?: (value: unknown, event: Event) => void;
}
/** Removes the listeners. `.close()` closes a menu it opened. */
interface TesseraContextMenuDetach { (): void; close(): void }

interface TesseraMoney {
  readonly input: HTMLInputElement;
  /** Plain number, or null when empty. */
  readonly value: number | null;
  set(n: number | string | null): TesseraMoney;
  format(n: number | null): string;
  destroy(): void;
}
interface TesseraMoneyOptions { locale?: string; decimals?: number; signed?: boolean; submitRaw?: boolean }

interface TesseraTheme {
  key: string;
  get(): "dark" | "light" | "auto" | string;
  set(mode: "dark" | "light" | "auto", options?: { persist?: boolean }): void;
  restore(): void;
  isDark(): boolean;
}
interface TesseraStyleApi {
  key: string;
  get(): string;
  set(name: string, options?: { persist?: boolean }): void;
  restore(): void;
}
type TesseraStrings = Record<"close" | "cancel" | "ok" | "done" | "copied" | "copyFail" | "required" | "prev" | "next" | "image" | "play" | "pause" | "seek" | "decrease" | "increase" | "code" | "error", string> & Record<string, string>;

interface TesseraApi {
  readonly version: string;
  /** SVG markup of an icon ("" when unknown). Same drawing as <tess-icon>; usable for build-time inlining too. */
  icon(name: string, attrs?: string): string;
  /** Every icon name. */
  readonly icons: string[];
  sheet(options?: TesseraSheetOptions): TesseraSheet;
  Sheet: TesseraSheetConstructor;
  viewer(options?: TesseraViewerOptions): TesseraViewer;
  Viewer: TesseraViewerConstructor;
  dialog(options: TesseraDialogOptions): Promise<unknown>;
  alert(options: TesseraAlertOptions | string): Promise<boolean | null>;
  confirm(options: TesseraConfirmOptions | string): Promise<boolean>;
  prompt(options: TesseraPromptOptions | string): Promise<string | null>;
  choose<T = unknown>(options: TesseraChooseOptions<T>): Promise<T | null>;
  toast(message: string, options?: TesseraToastOptions): { dismiss(): Promise<void> };
  copy(text: string, label?: string): Promise<boolean>;
  theme: TesseraTheme;
  selectTab(tab: Element, options?: { focus?: boolean; reselect?: boolean }): void;
  initTabs(root?: ParentNode): void;
  syncRange(input: HTMLInputElement): void;
  menu<T = unknown>(anchor: Element | null, items: TesseraMenuItem[], options?: TesseraMenuOptions): TesseraMenuPromise<T>;
  contextMenu(el: Element, items: TesseraMenuItem[] | ((event: Event) => TesseraMenuItem[]), options?: TesseraContextMenuOptions): TesseraContextMenuDetach;
  money(input: HTMLInputElement, options?: TesseraMoneyOptions): TesseraMoney;
  initForms(root?: ParentNode): void;
  readonly styles: string[];
  style: TesseraStyleApi;
  /** Escape text for HTML. */
  esc(value: unknown): string;
  avatar(name: string, options?: { seed?: string; size?: "sm" | "lg" | "xl" | ""; img?: string }): string;
  initials(name: string): string;
  avatarColor(seed: string): string;
  strings: { en: TesseraStrings; vi: TesseraStrings };
}

// ── Elements ──
interface TessIconElement extends HTMLElement {}
interface TessSheetElement extends HTMLElement { readonly sheet?: TesseraSheet; readonly body?: HTMLElement; open(): void; close(): void }
/** Form-associated (1.9): with a `name` attribute the value is submitted with its form. */
interface TessSegmentedElement extends HTMLElement { value: string; readonly name: string; readonly form: HTMLFormElement | null }
interface TessWorkspaceElement extends HTMLElement { collapsed: boolean; tab: string; readonly narrow: boolean }
interface TessPlayerMedia { paused: boolean; play(): unknown; pause(): unknown; currentTime: number; duration: number }
interface TessPlayerElement extends HTMLElement {
  media: TessPlayerMedia | HTMLMediaElement | null;
  readonly playing: boolean; readonly time: number; readonly duration: number;
  update(state: { time?: number; duration?: number; playing?: boolean }): void;
  seek(time: number, options?: { user?: boolean }): void;
  toggle(): void;
}
interface TessStepperElement extends HTMLElement { value: string; readonly valueAsNumber: number | null; step(n?: number): number }
interface TessPinElement extends HTMLElement { value: string; clear(): this; error(): this; focus(): void }

interface HTMLElementTagNameMap {
  "tess-icon": TessIconElement;
  "tess-sheet": TessSheetElement;
  "tess-segmented": TessSegmentedElement;
  "tess-workspace": TessWorkspaceElement;
  "tess-player": TessPlayerElement;
  "tess-stepper": TessStepperElement;
  "tess-pin": TessPinElement;
}

/** Attributes of each element (framework-neutral). JSX/Svelte typings below add the usual HTML attributes. */
interface TesseraElementAttributes {
  "tess-icon": { name: string; label?: string };
  "tess-sheet": { heading?: string; open?: boolean | ""; side?: boolean | ""; tall?: boolean | ""; persistent?: boolean | "" };
  "tess-segmented": { value?: string; name?: string };
  "tess-workspace": { side?: "left" | "right"; collapsed?: boolean | "" };
  "tess-player": { for?: string; precision?: number | string; disabled?: boolean | "" };
  "tess-stepper": { size?: "sm" | "lg"; unit?: string };
  "tess-pin": { length?: number | string; name?: string; mask?: boolean | ""; pattern?: "digits" | "alnum"; disabled?: boolean | ""; label?: string };
}

type TesseraLooseAttributes = { class?: string; id?: string; slot?: string; style?: string | object; hidden?: boolean; children?: unknown; [attribute: string]: unknown };

declare namespace JSX {
  // React 18 / Preact / Solid read the global JSX namespace (React 19: add tessera-react.d.ts)
  interface IntrinsicElements {
    "tess-icon": TesseraElementAttributes["tess-icon"] & TesseraLooseAttributes;
    "tess-sheet": TesseraElementAttributes["tess-sheet"] & TesseraLooseAttributes;
    "tess-segmented": TesseraElementAttributes["tess-segmented"] & TesseraLooseAttributes;
    "tess-workspace": TesseraElementAttributes["tess-workspace"] & TesseraLooseAttributes;
    "tess-player": TesseraElementAttributes["tess-player"] & TesseraLooseAttributes;
    "tess-stepper": TesseraElementAttributes["tess-stepper"] & TesseraLooseAttributes;
    "tess-pin": TesseraElementAttributes["tess-pin"] & TesseraLooseAttributes;
  }
}

declare namespace svelteHTML {
  interface IntrinsicElements {
    "tess-icon": TesseraElementAttributes["tess-icon"] & TesseraLooseAttributes;
    "tess-sheet": TesseraElementAttributes["tess-sheet"] & TesseraLooseAttributes;
    "tess-segmented": TesseraElementAttributes["tess-segmented"] & { onchange?: (e: CustomEvent<{ value: string }>) => void } & TesseraLooseAttributes;
    "tess-workspace": TesseraElementAttributes["tess-workspace"] & { "ontess-resize"?: (e: CustomEvent<{ width: number; height: number }>) => void } & TesseraLooseAttributes;
    "tess-player": TesseraElementAttributes["tess-player"] & { "ontess-toggle"?: (e: CustomEvent<{ playing: boolean }>) => void; "ontess-seek"?: (e: CustomEvent<{ time: number }>) => void } & TesseraLooseAttributes;
    "tess-stepper": TesseraElementAttributes["tess-stepper"] & TesseraLooseAttributes;
    "tess-pin": TesseraElementAttributes["tess-pin"] & { oncomplete?: (e: CustomEvent<{ value: string }>) => void } & TesseraLooseAttributes;
  }
}

interface Window { Tessera: TesseraApi }
declare var Tessera: TesseraApi;
