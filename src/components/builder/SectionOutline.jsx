import { Reorder, useDragControls } from "motion/react";
import { ChevronDown, ChevronUp, GripVertical } from "lucide-react";

/**
 * The page's sections in order. Drag a row by its handle, or use the arrow buttons (they also work by keyboard).
 * Clicking a name jumps to that section's fields.
 * @param {{ keys: string[], labels: string[], onReorder: (keys: string[]) => void, onMove: (i: number, dir: number) => void, onJump: (key: string) => void }} props
 */
export default function SectionOutline({ keys, labels, onReorder, onMove, onJump }) {
  return (
    <Reorder.Group axis="y" values={keys} onReorder={onReorder} className="space-y-1.5">
      {keys.map((key, i) => (
        <OutlineRow key={key} value={key} index={i} count={keys.length} label={labels[i]} onMove={onMove} onJump={onJump} />
      ))}
    </Reorder.Group>
  );
}

/** @param {{ value: string, index: number, count: number, label: string, onMove: (i: number, dir: number) => void, onJump: (key: string) => void }} props */
function OutlineRow({ value, index, count, label, onMove, onJump }) {
  const controls = useDragControls();
  const arrow = "rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <Reorder.Item
      value={value}
      dragListener={false}
      dragControls={controls}
      className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white py-1 pl-1 pr-1.5 text-sm"
      whileDrag={{ scale: 1.02, boxShadow: "0 8px 20px rgba(15, 23, 42, 0.15)" }}
    >
      {/* Mouse and touch only. The arrow buttons do the same for keyboards and screen readers. */}
      <span
        aria-hidden="true"
        title="Drag to move"
        onPointerDown={(e) => controls.start(e)}
        className="cursor-grab touch-none rounded-md p-1.5 text-slate-400 hover:bg-slate-100 active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </span>
      <button type="button" onClick={() => onJump(value)} className="min-w-0 flex-1 truncate py-1 text-left hover:underline">
        {index + 1}. {label}
      </button>
      <button type="button" aria-label={"Move " + label + " up"} disabled={index === 0} onClick={() => onMove(index, -1)} className={arrow}>
        <ChevronUp className="h-4 w-4" aria-hidden="true" />
      </button>
      <button type="button" aria-label={"Move " + label + " down"} disabled={index === count - 1} onClick={() => onMove(index, 1)} className={arrow}>
        <ChevronDown className="h-4 w-4" aria-hidden="true" />
      </button>
    </Reorder.Item>
  );
}
