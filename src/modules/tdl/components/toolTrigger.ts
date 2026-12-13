import type { ReactNode } from "react";

// Lets a host (the Plan my day sheet) draw a tool's trigger its own way while
// the tool keeps its state, modal and side notes.
export interface ToolTrigger {
  onClick: () => void;
  label: string;
  count?: number;
  disabled?: boolean;
  busy?: boolean;
}

export type RenderTrigger = (t: ToolTrigger) => ReactNode;
