"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { AsciiField } from "./brand/ascii-field.tsx";
import { drawMorph, galleryGlyphs, logoGlyphs, makeMorph } from "./gallery-morph.ts";
import { GalleryFrame } from "./hanging-photos.tsx";
import { centerRail, drawRail, railDimensions, railDrop, railPoint, TURN, type Rail } from "./gallery-rail.ts";

import { galleryPhotos, type GalleryImage } from "./gallery-photos.ts";

const REVOLUTION_MS = 86000;
const MAX_FRAME_YAW = .36;
const MORPH_MS = 1100;
type Artwork = "gallery" | "logo";
type TouchPoint = { x: number; y: number; time: number };
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
type Drag = { id: number; x: number; y: number; lastX: number; lastTime: number; velocity: number; startAngle: number; moving: boolean };
type Flight =
  | { kind: "coast"; from: number; start: number; duration: number; velocity: number }
  | { kind: "arrow"; from: number; start: number; duration: number; to: number; direction: number; tangent: number };

function flightProgress(flight: Flight, now: number) {
  return Math.max(0, Math.min(1, (now - flight.start) / flight.duration));
}

function flightSpeed(flight: Flight, now: number) {
  const t = flightProgress(flight, now);
  if (flight.kind === "coast") return flight.velocity * (1 - t) ** 2;
  return ((flight.to - flight.from) * 6 * t * (1 - t) + flight.tangent * (1 - t) * (1 - 3 * t)) / flight.duration;
}

export function RotatingGallery({ photos = galleryPhotos }: { photos?: readonly GalleryImage[] }) {
  const photoCount = photos.length;
  const slotSize = TURN / photoCount;
  const stageRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const morphCanvasRef = useRef<HTMLCanvasElement>(null);
  const morphFrame = useRef(0);
  const finishMorph = useRef<(() => void) | null>(null);
  const artwork = useRef<Artwork>("gallery");
  const touchDown = useRef<TouchPoint | null>(null);
  const previousTap = useRef<TouchPoint | null>(null);
  const lastTouchSwitch = useRef(-Infinity);
  const [mode, setMode] = useState<Artwork>("gallery");
  const [morphing, setMorphing] = useState(false);
  const drag = useRef<Drag | null>(null);
  const rotation = useRef<Flight | null>(null);
  const angle = useRef(0);
  const idleAfter = useRef(0);
  const rail = useRef<Rail | null>(null);
  const wake = useRef<() => void>(() => {});
  const motion = useRef(false);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!stage || !canvas) return;
    const frames = [...stage.querySelectorAll<HTMLElement>(".gallery-frame")];
    const plate = stage.closest(".home-banner")?.querySelector<HTMLElement>(".hero-plate");
    const mainLoad = frames[0]?.querySelector<HTMLElement>(".hanging-load");
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let id = 0;
    let visible = true;
    let lastAngle = NaN;
    let lastDraw = -Infinity;
    let swayTime = 0;

    function draw(now: number) {
      id = 0;
      const geometry = rail.current;
      if (!geometry || artwork.current === "logo") return;
      const elapsed = Math.max(0, Math.min(34, now - lastDraw));
      lastDraw = now;
      const flight = rotation.current;
      if (flight) {
        const t = flightProgress(flight, now);
        if (flight.kind === "coast") {
          angle.current = flight.from + flight.velocity * flight.duration * (1 - (1 - t) ** 3) / 3;
        } else {
          const ease = t * t * (3 - 2 * t);
          angle.current = flight.from + (flight.to - flight.from) * ease + flight.tangent * t * (1 - t) ** 2;
        }
        if (t === 1) rotation.current = null;
      }
      if (photoCount > 1 && !flight && motion.current && !drag.current && !surfaceRef.current?.matches(":focus-visible")) {
        const ramp = Math.max(0, Math.min(1, (now - idleAfter.current) / 2200));
        angle.current -= elapsed * TURN / REVOLUTION_MS * ramp * ramp * (3 - 2 * ramp);
      }
      if (motion.current && !drag.current) swayTime += elapsed;
      frames.forEach((frame, index) => {
        const position = angle.current + index * slotSize;
        const [x, z] = railPoint(geometry, position);
        const yaw = Math.sin(position) * MAX_FRAME_YAW;
        const sway = motion.current ? Math.sin(swayTime / (1480 + index * 180)) * .011 : 0;
        const roll = motion.current ? Math.sin(swayTime / (1980 + index * 270)) * .006 : 0;
        frame.style.setProperty("--frame-position", `translate3d(${x}px, ${railDrop(z)}px, ${z}px)`);
        frame.style.setProperty("--frame-turn", `rotateY(${yaw}rad) rotateX(${sway}rad) rotateZ(${roll}rad)`);
        frame.style.setProperty("--frame-light", String(.81 + .19 * (1 + Math.cos(position)) / 2));
      });
      if (context && lastAngle !== angle.current) {
        drawRail(context, geometry, angle.current, photoCount);
        lastAngle = angle.current;
      }
      if (motion.current || drag.current || rotation.current) request();
    }

    function request() {
      if (!id && visible && !document.hidden) id = requestAnimationFrame(draw);
    }

    function resize() {
      const { clientWidth, clientHeight } = stage!;
      if (!clientWidth || !clientHeight) return;
      const base = railDimensions(clientWidth, clientHeight);
      let geometry = base;
      if (plate && mainLoad && innerWidth >= 1024) {
        const bounds = plate.getBoundingClientRect();
        const center = bounds.top + bounds.height / 2 - stage!.getBoundingClientRect().top;
        geometry = centerRail(base, center, mainLoad.offsetHeight);
      }
      rail.current = geometry;
      stage!.style.setProperty("--camera", `${geometry.camera}px`);
      stage!.style.setProperty("--rail-y", `${geometry.railY}px`);
      if (context && canvas) {
        const dpr = Math.min(devicePixelRatio || 1, 2);
        canvas.width = Math.round(clientWidth * dpr);
        canvas.height = Math.round(clientHeight * dpr);
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      lastAngle = NaN;
      lastDraw = -Infinity;
      request();
    }

    function syncMotion() {
      idleAfter.current = performance.now() + 950;
      motion.current = !media.matches && document.documentElement.dataset.motion !== "off";
      if (!motion.current) finishMorph.current?.();
      if (!motion.current && rotation.current) {
        if (rotation.current.kind === "arrow") angle.current = rotation.current.to;
        rotation.current = null;
      }
      request();
    }

    wake.current = request;
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    if (plate) resizeObserver.observe(plate);
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      request();
    }, { rootMargin: "100px" });
    visibilityObserver.observe(stage);
    const preferenceObserver = new MutationObserver(syncMotion);
    preferenceObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    media.addEventListener("change", syncMotion);
    document.addEventListener("visibilitychange", request);
    syncMotion();
    resize();
    void document.fonts.load('12px "JetBrains Mono"').then(() => {
      lastAngle = NaN;
      lastDraw = -Infinity;
      request();
    });
    return () => {
      visible = false;
      cancelAnimationFrame(id);
      cancelAnimationFrame(morphFrame.current);
      finishMorph.current = null;
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      preferenceObserver.disconnect();
      media.removeEventListener("change", syncMotion);
      document.removeEventListener("visibilitychange", request);
      wake.current = () => {};
    };
  }, [photoCount, slotSize]);

  function switchArtwork() {
    const stage = stageRef.current;
    const canvas = morphCanvasRef.current;
    if (!stage || !canvas || finishMorph.current) return;
    const target = artwork.current === "gallery" ? "logo" : "gallery";
    const fromGallery = target === "logo";
    const context = canvas.getContext("2d");
    const { width, height } = stage.getBoundingClientRect();
    const immediate = !motion.current || !context;
    const points = immediate ? [] : makeMorph(
      fromGallery ? galleryGlyphs(stage) : logoGlyphs(stage, true),
      fromGallery ? logoGlyphs(stage) : galleryGlyphs(stage),
      width,
      height,
    );
    artwork.current = target;
    rotation.current = null;
    setMode(target);
    setAnnouncement(target === "logo" ? "LOGOS ASCII logo" : "Room 113 photo gallery");

    function finish() {
      cancelAnimationFrame(morphFrame.current);
      finishMorph.current = null;
      stage!.style.removeProperty("--morph-gallery");
      stage!.style.removeProperty("--morph-logo");
      setMorphing(false);
      idleAfter.current = performance.now() + 900;
      wake.current();
    }

    if (immediate || !points.length) {
      finish();
      return;
    }

    finishMorph.current = finish;
    setMorphing(true);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    const start = performance.now();

    function animate(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / MORPH_MS));
      const leaving = Math.max(0, 1 - t * 5);
      const entering = Math.max(0, (t - .77) / .23);
      stage!.style.setProperty("--morph-gallery", String(fromGallery ? leaving : entering));
      stage!.style.setProperty("--morph-logo", String(fromGallery ? entering : leaving));
      drawMorph(context!, points, t, width, height, fromGallery);
      if (t === 1) finish();
      else morphFrame.current = requestAnimationFrame(animate);
    }

    animate(start);
  }

  function trackTapStart(event: PointerEvent) {
    if (event.pointerType !== "touch") return;
    touchDown.current = { x: event.clientX, y: event.clientY, time: event.timeStamp };
  }

  function trackTapEnd(event: PointerEvent) {
    if (event.pointerType !== "touch") return;
    const start = touchDown.current;
    touchDown.current = null;
    if (!start || event.timeStamp - start.time > 260 || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 12) {
      previousTap.current = null;
      return;
    }
    const previous = previousTap.current;
    if (previous && event.timeStamp - previous.time < 360 && Math.hypot(event.clientX - previous.x, event.clientY - previous.y) < 28) {
      previousTap.current = null;
      lastTouchSwitch.current = performance.now();
      switchArtwork();
    } else {
      previousTap.current = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    }
  }

  function step(direction: number) {
    if (photoCount === 1 || artwork.current !== "gallery" || finishMorph.current) return;
    const ongoing = rotation.current;
    const from = angle.current;
    const position = from / slotSize;
    const threshold = .00001;
    const slot = ongoing?.kind === "arrow" && ongoing.direction === direction
      ? Math.round(ongoing.to / slotSize) - direction
      : direction > 0 ? Math.ceil(position - threshold) - 1 : Math.floor(position + threshold) + 1;
    const to = slot * slotSize;

    if (motion.current) {
      const start = performance.now();
      const distance = to - from;
      const duration = Math.min(720, 320 + Math.abs(distance) * 55);
      const speed = ongoing ? flightSpeed(ongoing, start) : 0;
      const tangent = Math.sign(speed) === Math.sign(distance)
        ? clamp(speed * duration, Math.abs(distance) * 2.5)
        : 0;
      rotation.current = { kind: "arrow", from, to, start, duration, tangent, direction };
    } else {
      rotation.current = null;
      angle.current = to;
    }

    const index = ((-slot % photos.length) + photos.length) % photos.length;
    setAnnouncement(photos[index].name);
    wake.current();
  }

  function keyDown(event: KeyboardEvent) {
    if ((event.key === "Enter" || event.key === " ") && !event.repeat) {
      event.preventDefault();
      switchArtwork();
      return;
    }
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    step(event.key === "ArrowRight" ? 1 : -1);
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (photoCount === 1 || artwork.current !== "gallery" || finishMorph.current || !event.isPrimary || event.button !== 0 || drag.current) return;
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX,
      lastTime: event.timeStamp, velocity: 0, startAngle: angle.current, moving: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const hand = drag.current;
    if (!hand || hand.id !== event.pointerId) return;
    const dx = event.clientX - hand.x;
    if (!hand.moving) {
      if (Math.abs(dx) < 5 || (event.pointerType === "touch" && Math.abs(dx) <= Math.abs(event.clientY - hand.y))) return;
      hand.moving = true;
      if (rotation.current) hand.startAngle = angle.current;
      rotation.current = null;
      surfaceRef.current?.setAttribute("data-dragging", "true");
    }
    const gain = TURN / ((rail.current?.width ?? 400) * 1.55);
    const elapsed = Math.max(1, event.timeStamp - hand.lastTime);
    const speed = clamp((event.clientX - hand.lastX) * gain / elapsed, .009);
    hand.velocity += (speed - hand.velocity) * (1 - Math.exp(-elapsed / 35));
    hand.lastX = event.clientX;
    hand.lastTime = event.timeStamp;
    angle.current = hand.startAngle + dx * gain;
    wake.current();
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    const hand = drag.current;
    if (!hand || hand.id !== event.pointerId) return;
    drag.current = null;
    surfaceRef.current?.removeAttribute("data-dragging");
    idleAfter.current = performance.now() + (hand.moving ? 1800 : 500);
    if (!hand.moving || !motion.current || event.type !== "pointerup") return;
    const age = Math.max(0, event.timeStamp - hand.lastTime);
    const speed = hand.velocity * Math.exp(-age / 60);
    if (Math.abs(speed) < .00015) return;
    rotation.current = { kind: "coast", from: angle.current, start: performance.now(), duration: 480, velocity: speed };
    wake.current();
  }

  return (
    <div
      className="hanging-photos gallery"
      data-photo-count={photoCount}
      data-artwork={mode}
      data-morphing={morphing || undefined}
      ref={stageRef}
      role="group"
      aria-label="LOGOS homepage artwork"
      onDoubleClick={() => { if (performance.now() - lastTouchSwitch.current > 400) switchArtwork(); }}
      onPointerDownCapture={trackTapStart}
      onPointerUpCapture={trackTapEnd}
      onPointerCancelCapture={() => { touchDown.current = null; previousTap.current = null; }}
    >
      <div className="gallery-photo-layer" aria-hidden={mode === "logo"}>
        <div className="gallery-world">
          <canvas ref={canvasRef} className="gallery-rail" aria-hidden="true" />
          {photos.map((photo, index) => <GalleryFrame key={photo.source} photo={photo} index={index} portrait={photo.width < photo.height} />)}
        </div>
      </div>
      {(mode === "logo" || morphing) && (
        <div className="gallery-logo">
          <AsciiField scene="collapse" className="ascii-theme-violet" frontOnly />
        </div>
      )}
      <canvas ref={morphCanvasRef} className="gallery-morph" aria-hidden="true" />
      <div
        ref={surfaceRef}
        className="gallery-surface"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        tabIndex={0}
        role="group"
        aria-label={mode === "gallery" ? "Photo gallery. Press Enter to show the ASCII logo." : "ASCII LOGOS logo. Press Enter to show the photo gallery."}
        onKeyDown={keyDown}
        onBlur={() => { idleAfter.current = performance.now() + 800; }}
      />
      <span className="sr-only" role="status">{announcement}</span>
    </div>
  );
}
