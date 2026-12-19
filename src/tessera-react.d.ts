// Tessera elements in JSX for React 19 (its types have no global JSX namespace any more).
// Add this file next to tessera.d.ts (served at /v1/tessera-react.d.ts, package export "@vyhuit/tessera/react-types").
// React 18 does not need it: tessera.d.ts already extends the global JSX namespace that React 18 reads.
// React 19 passes props to custom elements as properties when the element has one, otherwise as attributes;
// use `class` (not className) on <tess-*> elements in React 18.
import "react";

type TessReactProps<E extends HTMLElement, A> = import("react").HTMLAttributes<E> & import("react").RefAttributes<E> & A & { class?: string };

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "tess-icon": TessReactProps<TessIconElement, TesseraElementAttributes["tess-icon"]>;
      "tess-sheet": TessReactProps<TessSheetElement, TesseraElementAttributes["tess-sheet"]>;
      "tess-segmented": TessReactProps<TessSegmentedElement, TesseraElementAttributes["tess-segmented"]>;
      "tess-workspace": TessReactProps<TessWorkspaceElement, TesseraElementAttributes["tess-workspace"]>;
      "tess-player": TessReactProps<TessPlayerElement, TesseraElementAttributes["tess-player"]>;
      "tess-stepper": TessReactProps<TessStepperElement, TesseraElementAttributes["tess-stepper"]>;
      "tess-pin": TessReactProps<TessPinElement, TesseraElementAttributes["tess-pin"]>;
    }
  }
}
