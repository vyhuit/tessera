<!--
  Tessera sheet for Svelte 5 — copy this file into your app, or import TessSheet from "@vyhuit/tessera/svelte/TessSheet.svelte".

    <script>
      import TessSheet from "$lib/TessSheet.svelte";
      let open = $state(false);
    </script>
    <TessSheet bind:open title="Edit app" onclose={() => console.log("closed by the user")}>
      <form>…</form>
      {#snippet footer()}<button class="tess-btn tess-btn--block" onclick={save}>Save</button>{/snippet}
    </TessSheet>

  Tessera builds the <dialog> (Esc, backdrop tap, drag to dismiss, focus trap, scroll lock, keyboard avoidance).
  Your content is rendered by Svelte inside it (state, context and events keep working).
  `open` is bindable: the user closing the sheet sets it to false and calls onclose(result); setting it to false
  from code closes the sheet without calling onclose. The content stays during the exit animation, then unmounts.
  `actions` are Tessera's bar actions ({ label, onClick, busy }): busy actions wait for a Promise.
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  type SheetAction = { label: string; onClick?: (sheet: SheetHandle) => unknown; primary?: boolean; tone?: "danger"; busy?: boolean };
  type SheetHandle = {
    setTitle(title: string): SheetHandle;
    setActions(actions: SheetAction[] | null): SheetHandle;
    setError(message: string | null): SheetHandle;
    close(result?: unknown): Promise<void>;
  };
  type SheetApi = { sheet(options: Record<string, unknown>): SheetHandle };

  type Props = {
    open?: boolean;
    title?: string;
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
    class?: string;
    /** Class of the element that holds the content (default "tess-stack"). */
    bodyClass?: string;
    /** Called when the user closes the sheet. */
    onclose?: (result?: unknown) => void;
    /** The Tessera sheet while it is open (bind:sheet), e.g. to call setError. */
    sheet?: SheetHandle | null;
    children?: Snippet;
    /** Sticky bar under the content. */
    footer?: Snippet;
  };

  let {
    open = $bindable(false), title = "", actions = null, side = false, tall = false, dismissible = true, busy = false,
    class: className = "", bodyClass = "tess-stack", onclose, sheet = $bindable(null), children, footer,
  }: Props = $props();

  let bodyEl: HTMLDivElement | undefined = $state();
  let footEl: HTMLDivElement | undefined = $state();
  let rendered = $state(false);
  let current: SheetHandle | null = null;
  let starting = false;

  function whenTessera(): Promise<SheetApi> {
    const get = () => (window as unknown as { Tessera?: SheetApi }).Tessera;
    const now = get();
    if (now) return Promise.resolve(now);
    return new Promise((resolve) => {
      const check = () => { const T = get(); if (T) { clearInterval(timer); resolve(T); } };
      const timer = setInterval(check, 50);
      window.addEventListener("load", check, { once: true });
    });
  }

  function start() {
    if (current || starting || !bodyEl) return;
    starting = true;
    void whenTessera().then((T) => {
      starting = false;
      if (!open || current || !bodyEl) return;
      const s: SheetHandle = T.sheet({
        title, content: bodyEl, footer: footer ? footEl : null, actions,
        side, tall, dismissible, busy, className,
        onClose: (result?: unknown) => {
          if (current === s) { current = null; sheet = null; }
          rendered = false;                      // unmount the content after the exit animation
          if (open) { open = false; onclose?.(result); }
        },
      });
      current = s;
      sheet = s;
    });
  }

  $effect(() => {
    if (open) { rendered = true; start(); }
    else if (current) { const s = current; current = null; sheet = null; void s.close(); }
  });
  $effect(() => { current?.setTitle(title); });
  $effect(() => { current?.setActions(actions); });
  $effect(() => () => { const s = current; current = null; if (s) void s.close(); });
</script>

<!-- The two inner boxes are moved into Tessera's sheet; this wrapper stays where the component is. -->
<div hidden>
  <div bind:this={bodyEl} class={bodyClass}>{#if rendered}{@render children?.()}{/if}</div>
  {#if footer}<div bind:this={footEl} style="display: contents">{#if rendered}{@render footer()}{/if}</div>{/if}
</div>
