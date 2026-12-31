import { useEffect, useRef, useState } from "react";
import AiMonkey from "./AiMonkey.jsx";

const STORE = "nirmaan.orb-position";
const EDGE = 12; // px from the screen edge when it settles
const DRAG_START = 8; // px of movement before a press counts as a drag
const NAP_AFTER = 2500; // ms after letting go before it fades again
const ACTS = ["blink", "ear", "blink", "grin"]; // what the resting monkey does now and then
const ACT_EVERY = 4500; // ms
const WATCH_FOR = 1500; // ms the monkey keeps watching after the last key

function readSpot() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? "null");
    return s && (s.side === "left" || s.side === "right") && s.y >= 0 && s.y <= 1 ? s : null;
  } catch {
    return null;
  }
}

// The AI button (as in Shift AI), like iPhone's AssistiveTouch: drag it anywhere, let go and it
// settles against the nearest side and stays there next time. At rest it is small, half
// see-through and only blinks. While someone types on the page it watches (it only knows that a
// field changed; it never reads what was typed). A tap (not a drag) opens the AI; Enter and Space work as on any button.
export default function FloatingAiButton({ label, onOpen, hidden = false }) {
  const press = useRef(null);
  const justDragged = useRef(false);
  const napTimer = useRef(undefined);
  const [spot, setSpot] = useState(readSpot);
  const [drag, setDrag] = useState(null);
  const [awake, setAwake] = useState(false);
  const [, rerender] = useState(0);
  const [watching, setWatching] = useState(false);
  const [turn, setTurn] = useState(-1);

  // One short movement at a time. Animations that never end kept phones busy all day, also when nothing moved.
  useEffect(() => {
    if (hidden) return;
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") setTurn((n) => n + 1); }, ACT_EVERY);
    return () => window.clearInterval(timer);
  }, [hidden]);

  useEffect(() => {
    if (hidden) return;
    let timer = 0;
    const onInput = () => {
      window.clearTimeout(timer);
      setWatching(true);
      timer = window.setTimeout(() => setWatching(false), WATCH_FOR);
    };
    document.addEventListener("input", onInput);
    return () => {
      window.clearTimeout(timer);
      setWatching(false);
      document.removeEventListener("input", onInput);
    };
  }, [hidden]);

  function wake() {
    window.clearTimeout(napTimer.current);
    setAwake(true);
  }
  function napSoon() {
    window.clearTimeout(napTimer.current);
    napTimer.current = window.setTimeout(() => setAwake(false), NAP_AFTER);
  }
  useEffect(() => () => window.clearTimeout(napTimer.current), []);
  useEffect(() => {
    const onResize = () => rerender((n) => n + 1);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  function onPointerDown(e) {
    if (e.button !== 0) return;
    wake();
    const r = e.currentTarget.getBoundingClientRect();
    press.current = { px: e.clientX, py: e.clientY, ox: r.left, oy: r.top, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function onPointerMove(e) {
    const p = press.current;
    if (!p) return;
    const dx = e.clientX - p.px;
    const dy = e.clientY - p.py;
    if (!p.moved && Math.hypot(dx, dy) < DRAG_START) return;
    p.moved = true;
    const size = e.currentTarget.offsetWidth;
    setDrag({
      x: Math.min(Math.max(p.ox + dx, 0), window.innerWidth - size),
      y: Math.min(Math.max(p.oy + dy, EDGE), window.innerHeight - size - EDGE),
    });
  }
  function onPointerUp(e) {
    const p = press.current;
    press.current = null;
    napSoon();
    if (!p?.moved || !drag) return;
    const size = e.currentTarget.offsetWidth;
    const next = {
      side: drag.x + size / 2 < window.innerWidth / 2 ? "left" : "right",
      y: Math.min(Math.max(drag.y / window.innerHeight, 0), 1),
    };
    justDragged.current = true;
    setSpot(next);
    setDrag(null);
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
    } catch {
      // Private browsing: it still works, it just is not remembered.
    }
  }

  const rest = spot
    ? {
        left: spot.side === "left" ? EDGE : "calc(100% - var(--orb) - " + EDGE + "px)",
        top: "clamp(" + EDGE + "px, " + spot.y * 100 + "%, calc(100% - var(--orb) - 1.5rem - var(--shell-bottom, 0px)))",
      }
    : { left: "calc(100% - var(--orb) - " + EDGE + "px)", top: "calc(100% - var(--orb) - 1.5rem - var(--shell-bottom, 0px))" };
  const style = drag ? { left: drag.x, top: drag.y, transition: "none" } : rest;

  return (
    <button
      type="button"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        press.current = null;
        setDrag(null);
        napSoon();
      }}
      onPointerEnter={(e) => e.pointerType === "mouse" && wake()}
      onPointerLeave={(e) => e.pointerType === "mouse" && !press.current && napSoon()}
      onFocus={wake}
      onBlur={napSoon}
      onClick={() => {
        if (justDragged.current) {
          justDragged.current = false;
          return;
        }
        onOpen(spot?.side ?? "right");
      }}
      aria-label={label}
      title={label}
      style={style}
      className={
        "fixed z-30 h-[var(--orb)] w-[var(--orb)] touch-none select-none rounded-full [--orb:3.5rem] " +
        "[transition:left_.35s_cubic-bezier(.22,1,.36,1),top_.35s_cubic-bezier(.22,1,.36,1),opacity_.25s,transform_.25s_cubic-bezier(.22,1,.36,1)] " +
        // Hidden: fully gone (no see-through look on top, and not reachable with the Tab key).
        (hidden
          ? "pointer-events-none invisible opacity-0"
          : (awake ? "scale-[1.12] opacity-100 " : "opacity-85 ") + (drag ? "scale-[1.25] cursor-grabbing " : ""))
      }
    >
      {/* The monkey on a light disc, with a slowly turning ring of light. */}
      <span className="fab-orb" data-awake={awake} data-drag={drag !== null} data-act={turn < 0 ? undefined : ACTS[turn % ACTS.length] + (turn % 2)} aria-hidden="true">
        <span className="fab-halo" />
        <span className="fab-ring" />
        <span className="fab-core" />
        <AiMonkey mood={watching ? "typing" : "idle"} />
      </span>
    </button>
  );
}
