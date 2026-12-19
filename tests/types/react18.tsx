// React 18 types: <tess-*> come from the global JSX namespace in tessera.d.ts.
import { useRef, useState } from "react";
import { TessSheet } from "../../src/adapters/react/TessSheet";

export function Demo() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  return (
    <main>
      <button className="tess-btn" onClick={() => setOpen(true)}><tess-icon name="plus" />Add</button>
      <tess-icon name="alert" label="Warning" class="big" ref={ref} />
      <tess-stepper size="lg" unit="kg"><input type="number" /></tess-stepper>
      <tess-pin length={6} name="code" />
      <TessSheet open={open} onClose={() => setOpen(false)} title="Edit" busy
                 actions={[{ label: "Save", onClick: async () => ({ keepOpen: true }) }]}
                 footer={<button className="tess-btn">Done</button>}>
        <p>Body</p>
      </TessSheet>
    </main>
  );
}
