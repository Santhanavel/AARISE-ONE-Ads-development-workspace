"use client";

import * as React from "react";
import { GripHorizontal, RotateCcw, X } from "lucide-react";

export interface FloatingAdWrapperProps {
  visible: boolean;
  position?: "bottom-right" | "bottom-left";
  maxWidthPx?: number;
  dismissible?: boolean;
  draggable?: boolean;
  zIndex?: number;
  ariaLabel?: string;
  onDismiss?: () => void;
  children: React.ReactNode;
}

const DRAG_THRESHOLD_PX = 6;
const KEYBOARD_STEP_PX = 16;

/**
 * Optional publisher-side floating advertisement wrapper.
 * Owns viewport positioning, pointer/touch/keyboard dragging, viewport clamping,
 * and dismissal while delegating creative rendering & tracking to @aarise/sdk-web.
 */
export function FloatingAdWrapper({
  visible,
  position = "bottom-right",
  maxWidthPx = 420,
  dismissible = true,
  draggable = true,
  zIndex = 50,
  ariaLabel = "Floating Sponsored Promotion",
  onDismiss,
  children,
}: FloatingAdWrapperProps) {
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const [offset, setOffset] = React.useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = React.useState(false);
  const dragStateRef = React.useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    moved: false,
  });

  const clampOffset = React.useCallback((nextX: number, nextY: number) => {
    const el = wrapperRef.current;
    if (!el || typeof window === "undefined") return { x: nextX, y: nextY };
    const rect = el.getBoundingClientRect();
    // Current anchor without offset
    const baseLeft = rect.left - offset.x;
    const baseTop = rect.top - offset.y;
    const margin = 8;
    const minX = margin - baseLeft;
    const maxX = window.innerWidth - margin - rect.width - baseLeft;
    const minY = margin - baseTop;
    const maxY = window.innerHeight - margin - rect.height - baseTop;
    return {
      x: Math.min(Math.max(nextX, minX), Math.max(minX, maxX)),
      y: Math.min(Math.max(nextY, minY), Math.max(minY, maxY)),
    };
  }, [offset.x, offset.y]);

  React.useEffect(() => {
    if (!draggable) return;

    const handlePointerMove = (e: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds.active) return;
      const dx = e.clientX - ds.startX;
      const dy = e.clientY - ds.startY;
      if (!ds.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
        ds.moved = true;
        setIsDragging(true);
      }
      if (ds.moved) {
        setOffset(clampOffset(ds.origX + dx, ds.origY + dy));
      }
    };

    const handlePointerUp = () => {
      if (!dragStateRef.current.active) return;
      dragStateRef.current.active = false;
      setIsDragging(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [clampOffset, draggable]);

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!draggable) return;
    const target = e.target as HTMLElement;
    if (target.closest("[data-floating-action='true']")) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
      moved: false,
    };
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragStateRef.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      dragStateRef.current.moved = false;
    }
  };

  const handleDragHandleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!draggable) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setOffset((prev) => clampOffset(prev.x - KEYBOARD_STEP_PX, prev.y));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setOffset((prev) => clampOffset(prev.x + KEYBOARD_STEP_PX, prev.y));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOffset((prev) => clampOffset(prev.x, prev.y - KEYBOARD_STEP_PX));
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setOffset((prev) => clampOffset(prev.x, prev.y + KEYBOARD_STEP_PX));
    } else if (e.key.toLowerCase() === "r") {
      e.preventDefault();
      setOffset({ x: 0, y: 0 });
    }
  };

  const hasMoved = offset.x !== 0 || offset.y !== 0;
  const anchorClass =
    position === "bottom-left"
      ? "left-4 right-4 sm:right-auto"
      : "right-4 left-4 sm:left-auto";

  return (
    <div
      ref={wrapperRef}
      onPointerDown={handlePointerDown}
      onClickCapture={handleClickCapture}
      style={{
        zIndex,
        maxWidth: `min(calc(100vw - 32px), ${maxWidthPx}px)`,
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
      }}
      className={`fixed bottom-4 ${anchorClass} sm:w-full transition-opacity duration-300 ${
        visible ? "opacity-100" : "opacity-0 pointer-events-none"
      } ${isDragging ? "select-none cursor-grabbing" : ""}`}
      aria-label={ariaLabel}
    >
      <div className="relative">
        <div className="absolute -top-3 right-0 z-10 flex items-center gap-1">
          {draggable && (
            <button
              type="button"
              onPointerDown={handlePointerDown}
              onKeyDown={handleDragHandleKeyDown}
              aria-label="Move floating ad (use arrow keys or drag)"
              title="Drag to move (arrow keys supported, R to reset)"
              className="h-6 px-2 rounded-full bg-white/95 text-[#050914] border border-slate-200 shadow-md flex items-center justify-center cursor-grab active:cursor-grabbing hover:bg-slate-50"
            >
              <GripHorizontal className="h-3.5 w-3.5" />
            </button>
          )}
          {draggable && hasMoved && (
            <button
              type="button"
              data-floating-action="true"
              onClick={() => setOffset({ x: 0, y: 0 })}
              aria-label="Reset floating ad position"
              title="Reset position"
              className="h-6 w-6 rounded-full bg-white/95 text-[#050914] border border-slate-200 shadow-md flex items-center justify-center hover:bg-slate-50"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
          {dismissible && (
            <button
              type="button"
              data-floating-action="true"
              onClick={() => onDismiss?.()}
              aria-label="Close floating ad"
              className="h-6 w-6 rounded-full bg-[#050914] text-white shadow-md flex items-center justify-center hover:scale-105 transition-transform"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}
