"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Position = { x: number; y: number };

function clampToScreen(position: Position, width: number, height: number): Position {
  return {
    x: Math.min(Math.max(0, position.x), Math.max(0, window.innerWidth - width)),
    y: Math.min(Math.max(0, position.y), Math.max(0, window.innerHeight - height)),
  };
}

export function FloatingSlipsFolder({ children }: { children: ReactNode }) {
  const folderRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const press = useRef<{ pointerId: number; start: Position; offset: Position } | null>(null);
  const suppressClick = useRef(false);
  const [position, setPosition] = useState<Position | null>(null);
  const [anchorPosition, setAnchorPosition] = useState<Position | null>();
  const [dragging, setDragging] = useState(false);

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;

    function updatePosition() {
      const bounds = anchor?.getBoundingClientRect();
      const next = bounds?.width ? { x: bounds.left, y: Math.max(0, bounds.top) } : null;
      setAnchorPosition((current) => current?.x === next?.x && current?.y === next?.y && current !== undefined
        ? current
        : next);
    }

    function resize() {
      updatePosition();
      const folder = folderRef.current;
      if (!folder) return;
      setPosition((current) => current && clampToScreen(current, folder.offsetWidth, folder.offsetHeight));
    }

    updatePosition();
    const observer = new ResizeObserver(updatePosition);
    if (anchor.parentElement) observer.observe(anchor.parentElement);
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, []);

  function moveTo(next: Position) {
    const folder = folderRef.current;
    if (folder) setPosition(clampToScreen(next, folder.offsetWidth, folder.offsetHeight));
  }

  function stopDrag() {
    press.current = null;
    setDragging(false);
  }

  const displayPosition = position ?? anchorPosition;
  return (
    <>
      <div ref={anchorRef} className="hidden lg:ml-4 lg:mt-3 lg:block lg:h-32 lg:w-44" aria-hidden="true" />
      {anchorPosition !== undefined && createPortal(
        <div
          ref={folderRef}
          className={`fixed z-40 flex w-44 touch-none select-none justify-center ${dragging ? "cursor-grabbing [&_*]:!cursor-grabbing" : ""}`}
          style={displayPosition
            ? { left: displayPosition.x, top: displayPosition.y }
            : { right: 16, bottom: 16 }}
          onPointerDownCapture={(event) => {
            if (!event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return;
            stopDrag();
            suppressClick.current = false;
            const folder = event.currentTarget;
            const bounds = folder.getBoundingClientRect();
            const pointerId = event.pointerId;
            press.current = {
              pointerId,
              start: { x: event.clientX, y: event.clientY },
              offset: { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
            };
          }}
          onPointerMoveCapture={(event) => {
            const current = press.current;
            if (!current || current.pointerId !== event.pointerId) return;
            if (!suppressClick.current) {
              if (Math.hypot(event.clientX - current.start.x, event.clientY - current.start.y) < 4) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              suppressClick.current = true;
              setDragging(true);
            }
            moveTo({ x: event.clientX - current.offset.x, y: event.clientY - current.offset.y });
          }}
          onPointerUpCapture={(event) => {
            if (press.current?.pointerId === event.pointerId) stopDrag();
          }}
          onPointerCancelCapture={stopDrag}
          onLostPointerCapture={(event) => {
            if (event.target === event.currentTarget && press.current?.pointerId === event.pointerId) {
              stopDrag();
            }
          }}
          onPointerLeave={(event) => {
            if (!suppressClick.current && press.current?.pointerId === event.pointerId) stopDrag();
          }}
          onDragStart={(event) => event.preventDefault()}
          onContextMenu={(event) => {
            if (press.current || suppressClick.current) event.preventDefault();
          }}
          onClickCapture={(event) => {
            if (event.detail === 0 || !suppressClick.current) return;
            event.preventDefault();
            event.stopPropagation();
            suppressClick.current = false;
          }}
          onKeyDown={(event) => {
            if (!(event.target instanceof Element) || !event.target.matches(".folder-stage")) return;
            if (event.key === "Home") {
              event.preventDefault();
              setPosition(null);
              return;
            }
            const step = event.shiftKey ? 40 : 10;
            const x = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
            const y = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
            const bounds = folderRef.current?.getBoundingClientRect();
            if ((!x && !y) || !bounds) return;
            event.preventDefault();
            moveTo({ x: bounds.left + x, y: bounds.top + y });
          }}
        >
          {children}
        </div>, document.body)}
    </>
  );
}
