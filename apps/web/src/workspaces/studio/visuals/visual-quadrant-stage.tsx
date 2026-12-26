import type { QuadrantChartSpec, QuadrantPoint } from "@x-guru/charts";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo, useRef, useState } from "react";
import { BTN_PORCELAIN_SECONDARY } from "../../../components/ui";
import { QuadrantAxisGrid, SelectedPinEditor, clampCoord } from "./visual-quadrant-pin-editor";

function resolveArrowDelta(key: string, shiftKey: boolean): readonly [number, number] | null {
  const step = shiftKey ? 15 : 5;
  if (key === "ArrowLeft") {
    return [-step, 0];
  }
  if (key === "ArrowRight") {
    return [step, 0];
  }
  if (key === "ArrowUp") {
    return [0, step];
  }
  if (key === "ArrowDown") {
    return [0, -step];
  }
  return null;
}

function useDraggablePinEvents(
  pointId: string,
  onSelect: (id: string) => void,
  onStartDrag: (id: string, pointerId: number, el: HTMLButtonElement) => void,
  onNudge: (id: string, dx: number, dy: number) => void,
) {
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      onSelect(pointId);
      onStartDrag(pointId, e.pointerId, e.currentTarget);
    },
    [onSelect, onStartDrag, pointId],
  );
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>) => {
      const delta = resolveArrowDelta(e.key, e.shiftKey);
      if (delta !== null) {
        e.preventDefault();
        onNudge(pointId, delta[0], delta[1]);
      }
    },
    [onNudge, pointId],
  );
  const handleClick = useCallback(() => {
    onSelect(pointId);
  }, [onSelect, pointId]);
  return { handlePointerDown, handleKeyDown, handleClick };
}

interface DraggablePinProps {
  readonly point: QuadrantPoint;
  readonly selected: boolean;
  readonly onSelect: (id: string) => void;
  readonly onStartDrag: (id: string, pointerId: number, el: HTMLButtonElement) => void;
  readonly onNudge: (id: string, dx: number, dy: number) => void;
}

function DraggablePin({ point, selected, onSelect, onStartDrag, onNudge }: DraggablePinProps) {
  const pinStyle = useMemo(
    () => ({
      left: `${String(((clampCoord(point.x) + 100) / 200) * 100)}%`,
      top: `${String(((100 - clampCoord(point.y)) / 200) * 100)}%`,
    }),
    [point.x, point.y],
  );
  const ev = useDraggablePinEvents(point.id, onSelect, onStartDrag, onNudge);
  const color =
    point.debatable === true
      ? "border-[#ffc20e] bg-[#ffc20e] text-[#080e24]"
      : "border-white bg-[#1e5bff] text-white";
  const ring = selected ? "ring-2 ring-[#93c5fd] ring-offset-2 ring-offset-[#0b1230]" : "";
  return (
    <button
      aria-label={`Pin ${point.label} at x ${String(point.x)}, y ${String(point.y)}. Use arrow keys or drag to move.`}
      className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap active:cursor-grabbing ${color} ${ring}`}
      data-pin-id={point.id}
      data-testid={`quadrant-pin-${point.id}`}
      onClick={ev.handleClick}
      onKeyDown={ev.handleKeyDown}
      onPointerDown={ev.handlePointerDown}
      style={pinStyle}
      type="button"
    >
      {point.debatable === true ? "! " : ""}
      {point.label}
    </button>
  );
}

function QuadrantCrosshairLabels({ spec }: { readonly spec: QuadrantChartSpec }) {
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#4c7eff]/70"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-[#4c7eff]/70"
      />
      <span className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded bg-[#111b3e] px-2 py-0.5 text-[10px] font-bold text-[#f8fafc]">
        {spec.yAxis.topLabel}
      </span>
      <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded bg-[#111b3e] px-2 py-0.5 text-[10px] font-bold text-[#f8fafc]">
        {spec.yAxis.bottomLabel}
      </span>
      <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 rounded bg-[#080e24] px-1.5 py-0.5 text-[10px] font-semibold text-[#cbd5e1]">
        {spec.xAxis.leftLabel}
      </span>
      <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded bg-[#080e24] px-1.5 py-0.5 text-[10px] font-semibold text-[#cbd5e1]">
        {spec.xAxis.rightLabel}
      </span>
    </>
  );
}

function useDragPadHandlers(
  padRef: React.RefObject<HTMLDivElement | null>,
  onMovePoint: (id: string, x: number, y: number) => void,
) {
  const dragIdRef = useRef<string | null>(null);
  const handleStartDrag = useCallback((id: string, pointerId: number, el: HTMLButtonElement) => {
    dragIdRef.current = id;
    if (typeof el.setPointerCapture === "function") {
      try {
        el.setPointerCapture(pointerId);
      } catch {
        // Synthetic pointer events may not have active capture.
      }
    }
  }, []);
  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const id = dragIdRef.current;
      const el = padRef.current;
      if (id === null || el === null) {
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      onMovePoint(
        id,
        clampCoord(((e.clientX - rect.left) / rect.width) * 200 - 100),
        clampCoord(100 - ((e.clientY - rect.top) / rect.height) * 200),
      );
    },
    [onMovePoint, padRef],
  );
  const handlePointerUp = useCallback(() => {
    dragIdRef.current = null;
  }, []);
  return { handleStartDrag, handlePointerMove, handlePointerUp };
}

function QuadrantDragPad(props: {
  readonly spec: QuadrantChartSpec;
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
  readonly onMovePoint: (id: string, x: number, y: number) => void;
  readonly onNudgePoint: (id: string, dx: number, dy: number) => void;
}) {
  const padRef = useRef<HTMLDivElement>(null);
  const { handleStartDrag, handlePointerMove, handlePointerUp } = useDragPadHandlers(
    padRef,
    props.onMovePoint,
  );
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[12px] text-[#475569]">
        <span className="font-semibold text-[#0f172a]">Interactive 2×2 Pin Canvas</span>
        <span>Drag pins or focus + Arrow keys</span>
      </div>
      <div
        ref={padRef}
        className="relative h-64 w-full touch-none select-none overflow-hidden rounded-[6px] border border-[#24345e] bg-[#0b1230]"
        data-testid="quadrant-drag-pad"
        onPointerCancel={handlePointerUp}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <QuadrantCrosshairLabels spec={props.spec} />
        {props.spec.points.map((pt) => (
          <DraggablePin
            key={pt.id}
            onNudge={props.onNudgePoint}
            onSelect={props.onSelect}
            onStartDrag={handleStartDrag}
            point={pt}
            selected={props.selectedId === pt.id}
          />
        ))}
      </div>
    </div>
  );
}

function usePinAddDelete(
  spec: QuadrantChartSpec,
  onChange: (next: QuadrantChartSpec) => void,
  setSelectedId: (id: string | null) => void,
) {
  const handleAddPin = useCallback(() => {
    const nextId = `p-${String(Date.now())}`;
    const label = `Item ${String(spec.points.length + 1)}`;
    onChange({
      ...spec,
      points: [...spec.points, { id: nextId, label, x: 15, y: 15, tone: "cobalt" }],
    });
    setSelectedId(nextId);
  }, [onChange, setSelectedId, spec]);
  const handleDeletePin = useCallback(
    (id: string) => {
      const remaining = spec.points.filter((pt) => pt.id !== id);
      onChange({ ...spec, points: remaining });
      setSelectedId(remaining[0]?.id ?? null);
    },
    [onChange, setSelectedId, spec],
  );
  return { handleAddPin, handleDeletePin };
}

function usePinUpdateMove(spec: QuadrantChartSpec, onChange: (next: QuadrantChartSpec) => void) {
  const updatePoint = useCallback(
    (id: string, patch: Partial<QuadrantPoint>) => {
      onChange({
        ...spec,
        points: spec.points.map((pt) => (pt.id === id ? { ...pt, ...patch } : pt)),
      });
    },
    [onChange, spec],
  );
  const handleMove = useCallback(
    (id: string, x: number, y: number) => {
      updatePoint(id, { x, y });
    },
    [updatePoint],
  );
  const handleNudge = useCallback(
    (id: string, dx: number, dy: number) => {
      const target = spec.points.find((p) => p.id === id);
      if (target !== undefined) {
        updatePoint(id, { x: clampCoord(target.x + dx), y: clampCoord(target.y + dy) });
      }
    },
    [spec.points, updatePoint],
  );
  return { updatePoint, handleMove, handleNudge };
}

export function VisualQuadrantEditor({
  spec,
  onChange,
}: {
  readonly spec: QuadrantChartSpec;
  readonly onChange: (next: QuadrantChartSpec) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(spec.points[0]?.id ?? null);
  const activePoint = spec.points.find((p) => p.id === selectedId) ?? spec.points[0] ?? null;
  const { updatePoint, handleMove, handleNudge } = usePinUpdateMove(spec, onChange);
  const { handleAddPin, handleDeletePin } = usePinAddDelete(spec, onChange, setSelectedId);

  return (
    <div className="space-y-3">
      <QuadrantAxisGrid onChange={onChange} spec={spec} />
      <QuadrantDragPad
        onMovePoint={handleMove}
        onNudgePoint={handleNudge}
        onSelect={setSelectedId}
        selectedId={activePoint?.id ?? null}
        spec={spec}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="tnum text-[12px] font-semibold text-[#475569]">
          {String(spec.points.length)} pin(s) placed
        </span>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={handleAddPin}>
          Add Pin
        </Button>
      </div>
      {activePoint === null ? null : (
        <SelectedPinEditor onDelete={handleDeletePin} onUpdate={updatePoint} point={activePoint} />
      )}
    </div>
  );
}
