"use client";

import { seasonForMonth, type Season } from "@/lib/seasons";
import { useCallback, useRef } from "react";
import { driftwoodTracks } from "./driftwoodTracks";
import { useDriftwoodAudio } from "./useDriftwoodAudio";
import { LandscapeCanvas } from "./LandscapeCanvas";

const CELL = 8;
const ROW = 9;
const RIDGES = [
  [.62, .44, .51, .2, .38, .13, .41, .68, .41, .56, .25, .49, .64],
  [.84, .77, .81, .66, .82, .75, .83, .66, .8, .86, .72, .81, .74],
];
function terrain(ridge: number[], x: number) {
  const index = x * (ridge.length - 1);
  const left = Math.floor(index);
  const mix = index - left;
  return ridge[left] * (1 - mix) + (ridge[left + 1] ?? ridge[left]) * mix;
}

function grain(col: number, row: number) {
  const value = Math.sin(col * 49.17 + row * 156.43) * 43758.5453;
  return value - Math.floor(value);
}

function shoreHeight(x: number, ridgeHeight: number) {
  return Math.round((ridgeHeight * .88 + Math.sin(x / 109) * 3 + Math.sin(x / 43) * 2) / 3) * 3;
}

const DRIFTWOOD = [
  { length: 35, thickness: 6, fork: .35, depth: 23, angle: -.10 },
  { length: 27, thickness: 5, fork: 0, depth: 35, angle: .16 },
  { length: 43, thickness: 7, fork: .72, depth: 43, angle: .04 },
];

type PositionCover = (track: number, x: number, y: number, angle: number, visible: boolean) => void;
type Drift = { x: number; speed: number; wait: number; grip: number };
const entry = -64;
const driftSpeed = () => 13 + Math.random() * 7;
const carrierCount = DRIFTWOOD.length;
const maxLogs = 4;

function startDrift(width: number) {
  const positions = [width * (.24 + Math.random() * .35), entry, entry];
  for (let index = positions.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [positions[index], positions[other]] = [positions[other], positions[index]];
  }
  return [...positions, entry].map((x) => ({
    x,
    speed: driftSpeed(),
    wait: x === entry ? .5 + Math.random() * 5 : 0,
    grip: 0,
  }));
}

function paintDriftwood(ctx: CanvasRenderingContext2D, width: number, ridgeHeight: number, time: number, positionCover: PositionCover, still: boolean, drift: Drift[], delta: number, held: number | null) {
  const night = document.documentElement.dataset.oceanNight === "true";
  const spacing = Math.min(120, width * .28);

  for (let index = 0; index < maxLogs; index++) {
    const log = DRIFTWOOD[index % carrierCount];
    const hasCover = index < carrierCount;
    const holding = hasCover && held === index;
    const motion = drift[index];
    if (!still) {
      const gripTarget = holding ? 1 : 0;
      const easing = 1 - Math.exp(-delta / (holding ? .12 : .26));
      motion.grip += (gripTarget - motion.grip) * easing;
      if (Math.abs(gripTarget - motion.grip) < .002) motion.grip = gripTarget;
      if (motion.wait > 0) {
        motion.wait -= delta;
      } else if (motion.x > entry || drift.every((other, slot) =>
        slot === held || other === motion || other.x === entry || other.x >= entry + spacing
      )) {
        const nextX = motion.x + motion.speed * (1 - motion.grip) * delta;
        const lead = drift.reduce((nearest, other, slot) =>
          slot !== held && other.x > motion.x ? Math.min(nearest, other.x) : nearest, Infinity);
        motion.x = Math.max(motion.x, Math.min(nextX, lead - spacing));
        if (!holding && motion.x > width + 28) {
          motion.x = entry;
          motion.speed = driftSpeed();
          motion.wait = 1 + Math.random() * 5;
        }
      }
    }
    const { length, thickness, fork } = log;
    const x = still
      ? width * (index + 1) / (maxLogs + 1) - length / 2
      : motion.x + Math.sin(time * 1.1 + index) * (.8 + 2 * motion.grip);
    const y = ridgeHeight * .88 + log.depth + Math.sin(time * 1.65 + index * 2) * 1.8;
    const angle = log.angle + Math.sin(time * 1.2 + index) * .055;
    if (hasCover) positionCover(index, x + length / 2, y, angle, x + length > 0 && x < width);
    if (x < -length - 8 || x > width + 18) continue;

    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.ellipse(length * .35, 1.5, length * .75, 2.7, 0, .18, Math.PI * .93);
    ctx.strokeStyle = night ? "#a2c3bd3b" : "#edf4e660";
    ctx.lineWidth = .7;
    ctx.stroke();

    ctx.translate(length / 2, 0);
    ctx.rotate(angle);
    ctx.translate(-length / 2, 0);
    const bark = ctx.createLinearGradient(0, -thickness, 0, 2);
    bark.addColorStop(0, night ? "#9a8b74" : "#a39780");
    bark.addColorStop(.55, night ? "#6c6253" : "#776a56");
    bark.addColorStop(1, night ? "#3c4a46" : "#526d60");
    ctx.fillStyle = bark;
    ctx.beginPath();
    ctx.moveTo(1.5, -thickness + .3);
    ctx.quadraticCurveTo(length * .22, -thickness - .5, length * .55, -thickness * .88);
    ctx.lineTo(length - 2, -thickness);
    ctx.lineTo(length, -1);
    ctx.lineTo(length - 1.5, 1);
    ctx.quadraticCurveTo(length * .33, 1.8, 1.5, 1);
    ctx.quadraticCurveTo(-1, -.4, 1.5, -thickness + .3);
    ctx.fill();

    ctx.fillStyle = night ? "#9c8a70" : "#ac9778";
    ctx.beginPath();
    ctx.ellipse(1.5, (1 - thickness) / 2, 1.4, thickness / 2, -.16, 0, Math.PI * 2);
    ctx.fill();

    if (fork) {
      ctx.fillStyle = bark;
      const branchX = length * fork;
      ctx.beginPath();
      ctx.moveTo(branchX - 2, -.7);
      ctx.lineTo(branchX + 1, -thickness - 2);
      ctx.lineTo(branchX + 3, -thickness - 2.8);
      ctx.lineTo(branchX + 1.5, -1.3);
      ctx.fill();
    }

    // Broken grain and a small exposed end catch the light.
    ctx.strokeStyle = night ? "#c1ad896b" : "#d6c3a68c";
    ctx.lineWidth = .65;
    ctx.beginPath();
    ctx.moveTo(length * .22, -.9);
    ctx.quadraticCurveTo(length * .35, -2, length * .53, -1.5);
    ctx.moveTo(length - 2, -thickness + .6);
    ctx.lineTo(length - 1.2, -.1);
    ctx.stroke();
    ctx.restore();
  }
}

function paintSkier(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, variant: number) {
  const lean = Math.round(Math.sin(time * .85 + variant * 2) * 1.2);
  const tuck = Math.round((Math.sin(time * .85 + variant * 2) + 1) * .5);
  const block = (dx: number, dy: number, w: number, h: number, color: string) => {
    const scale = .8;
    const left = Math.round(dx * scale), top = Math.round(dy * scale);
    ctx.fillStyle = color;
    ctx.fillRect(x + left, y + top, Math.max(1, Math.round((dx + w) * scale) - left), Math.max(1, Math.round((dy + h) * scale) - top));
  };
  const line = (ax: number, ay: number, bx: number, by: number, color: string) => {
    const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    for (let step = 0; step <= steps; step++) block(Math.round(ax + (bx - ax) * step / steps), Math.round(ay + (by - ay) * step / steps), 1, 1, color);
  };
  // Offset skis, upturned tips, boots and bent legs make the downhill stance readable.
  block(-6, 8, 15, 1, "#546e7c");block(9, 7, 2, 1, "#546e7c");
  block(-3, 11, 15, 1, "#6e8b9a");block(12, 10, 2, 1, "#6e8b9a");
  line(-1, 1 + tuck, 3, 4, "#344c62");line(3, 4, 0, 7, "#344c62");
  line(1, 2 + tuck, 6, 6, "#4c6477");line(6, 6, 3, 10, "#4c6477");
  block(-1, 7, 4, 2, "#273f53");block(2, 10, 4, 1, "#273f53");
  const jacket = variant ? "#6e9bc2" : "#cb7c65";
  block(-2 + lean, -5 + tuck, 5, 7, jacket);
  block(-1 + lean, -6 + tuck, 5, 3, jacket);
  block(-2 + lean, -2 + tuck, 2, 3, variant ? "#527a9c" : "#a96154");
  // Forward arms and trailing poles, planted on opposite sides of the skis.
  line(2 + lean, -3 + tuck, 5 + lean, 0, jacket);
  line(5 + lean, 0, 8 + lean, -1, jacket);
  line(-1 + lean, -3 + tuck, -4, 0, jacket);
  block(8 + lean, -1, 2, 2, "#344c62");block(-5, 0, 2, 2, "#344c62");
  line(8 + lean, 1, 6, 10, "#71868b");line(-4, 1, -8, 7, "#71868b");
  // Helmet, goggles, cheek and scarf rather than an anonymous square head.
  block(1 + lean, -10 + tuck, 4, 4, "#e7e8df");
  block(2 + lean, -11 + tuck, 3, 1, "#faf6e9");
  block(3 + lean, -8 + tuck, 3, 1, "#304e64");
  block(4 + lean, -7 + tuck, 2, 2, "#e1bda1");
  block(1 + lean, -6 + tuck, 3, 1, "#f0c386");
  // A little powder releases at the outside ski during each carve.
  const phase = (time * .8 + variant * .5) % 1;
  block(-5 - Math.round(phase * 7), 7 - Math.round(Math.sin(phase * Math.PI) * 3), 2, 1, "#f4f8f6");
}

function paintMountains(ctx: CanvasRenderingContext2D, width: number, height: number, time: number, positionCover: PositionCover, still: boolean, drift: Drift[], delta: number, held: number | null) {
  ctx.clearRect(0, 0, width, height);
  const ridgeHeight = height - 42;
  const season = (document.documentElement.dataset.oceanSeason ?? seasonForMonth(new Date().getMonth())) as Season;
  const winter = season === "winter";
  const spring = season === "spring";
  const fall = season === "fall";
  const colors = winter ? ["#a7bdc5", "#c2d3d8", "#a6bebc"]
    : spring ? ["#88aaa0", "#abc6ad", "#7b9f76"]
    : fall ? ["#a5a08a", "#c1b99b", "#a49066"] : ["#95b0aa", "#aac2b9", "#769b8b"];
  ctx.font = "bold 9px Menlo, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let x = 0; x < width; x += CELL) {
    const position = x / width;
    const slope = terrain(RIDGES[0], Math.min(1, (x + CELL) / width)) - terrain(RIDGES[0], position);
    const distant = Math.round((terrain(RIDGES[0], position) * ridgeHeight) / ROW) * ROW;
    const near = Math.round((terrain(RIDGES[1], position) * ridgeHeight) / ROW) * ROW;
    ctx.fillStyle = slope > 0 ? colors[0] : colors[1];
    ctx.fillRect(x, distant, CELL, near - distant);

    const snowline = Math.round((ridgeHeight * ((winter ? .63 : .32) + Math.sin(position * 48) * .025)) / ROW) * ROW;
    if (distant < snowline) {
      ctx.fillStyle = winter ? (slope > 0 ? "#d7e4e7" : "#edf3ee") : (slope > 0 ? "#cadcd1" : "#e0eadd");
      ctx.fillRect(x, distant, CELL, snowline - distant);
    }

    const shore = shoreHeight(x, ridgeHeight);
    ctx.fillStyle = colors[2];
    ctx.fillRect(x, near, CELL, Math.max(0, shore - near));
    ctx.fillStyle = "#618e85";
    ctx.fillRect(x, shore - 3, CELL, 3);
    ctx.fillStyle = "#c7e1d6";
    ctx.fillRect(x, shore, CELL, 2);
  }

  // Small trees sit in the foothills, keeping the mountain silhouette readable.
  for (let i = 0; i < Math.floor(width / 42); i++) {
    const x = Math.round((i * 42 + grain(i, 8) * 24) / 2) * 2;
    const near = terrain(RIDGES[1], x / width) * ridgeHeight;
    const shore = shoreHeight(x, ridgeHeight);
    if (shore - near < 13) continue;
    const y = Math.round((near + (shore - near) * .65) / 2) * 2;
    const size = 5 + Math.round(grain(i, 11) * 3);
    ctx.fillStyle = "#6d7862";ctx.fillRect(x, y - size, 2, size);
    ctx.fillStyle = winter ? "#73918b" : fall ? (i % 2 ? "#b18b53" : "#a16f4d") : "#537e65";
    ctx.fillRect(x - 4, y - size - 4, 10, 4);ctx.fillRect(x - 2, y - size - 8, 6, 4);
    if (winter) {ctx.fillStyle = "#e6efea";ctx.fillRect(x - 2, y - size - 8, 6, 2);ctx.fillRect(x - 4, y - size - 4, 10, 2);}
    if (spring) {
      for (let j = 0; j < 3; j++) {
        const fx = x + 10 + j * 5, fy = Math.min(shore - 4, y + j % 2 * 3);
        ctx.fillStyle = "#6e9366";ctx.fillRect(fx, fy, 1, 3);
        ctx.fillStyle = j % 2 ? "#f1d5b5" : "#dcaac0";ctx.fillRect(fx - 1, fy - 1, 3, 2);
      }
    }
  }
  if (winter) {
    // Two short downhill traverses. Skiers follow the actual ridge, not floating paths.
    for (let i = 0; i < 2; i++) {
      const progress = (time / 27 + i * .5) % 1;
      const u = .43 + progress * .13;
      const x = Math.round(u * width / 2) * 2;
      const y = Math.round((terrain(RIDGES[0], u) * ridgeHeight + 9 + progress * 8) / 2) * 2;
      ctx.globalAlpha = Math.min(1, progress * 12, (1 - progress) * 12);
      paintSkier(ctx, x, y, time, i);
    }
    ctx.globalAlpha = 1;
  }

  for (let i = 0; i < Math.ceil(width / 19); i++) {
    const x = ((i * 19 + grain(i, 34) * 21 + time * 7) % width);
    const depth = 8 + grain(i, 57) * 45;
    const y = Math.round((shoreHeight(x, ridgeHeight) + depth) / 2) * 2;
    const dash = 4 + Math.round(grain(i, 16) * 5) * 3;
    ctx.globalAlpha = (.45 + Math.sin(time * 1.4 + i) * .18) * (1 - depth / 70);
    ctx.fillStyle = i % 3 ? "#e1eee1" : "#568e87";
    ctx.fillRect(Math.round(x / 2) * 2, y, dash, 2);
  }

  ctx.globalAlpha = 1;
  paintDriftwood(ctx, width, ridgeHeight, time, positionCover, still, drift, delta, held);

  // Light spindrift moves over the snowy ridge rather than moving the terrain.
  for (let i = 0; i < 30; i++) {
    const drift = (grain(i, 91) + time * (.028 + grain(i, 22) * .02)) % 1;
    const peak = terrain(RIDGES[0], drift);
    if (peak > .45) continue;
    const y = peak * ridgeHeight - 6 - grain(i, 42) * 16;
    ctx.globalAlpha = .4 + .28 * Math.sin(time * 1.7 + i);
    ctx.fillStyle = "#f7f9e9";
    ctx.fillText(i % 2 ? "." : "~", Math.round(drift * width / CELL) * CELL, y);
  }
  ctx.globalAlpha = 1;
}

export function MountainRange() {
  const covers = useRef<(HTMLButtonElement | null)[]>([]);
  const reducedMotion = useRef<MediaQueryList | null>(null);
  const { audio, held, hold, release, ended } = useDriftwoodAudio();
  const drift = useRef<Drift[] | null>(null);
  const previousTime = useRef(0);

  const paint = useCallback((ctx: CanvasRenderingContext2D, width: number, height: number, time: number) => {
    reducedMotion.current ??= window.matchMedia("(prefers-reduced-motion: reduce)");
    drift.current ??= startDrift(width);
    const delta = Math.max(0, time - previousTime.current);
    previousTime.current = time;
    paintMountains(ctx, width, height, time, (index, x, y, angle, visible) => {
      const cover = covers.current[index];
      if (!cover) return;
      cover.style.transform = `translate(${x - 22}px, ${y - 38}px) rotate(${angle}rad)`;
      const available = visible || cover === document.activeElement;
      cover.style.visibility = available ? "visible" : "hidden";
      cover.tabIndex = available ? 0 : -1;
    }, reducedMotion.current.matches, drift.current, delta, held.current);
  }, [held]);

  return (
    <>
      <LandscapeCanvas className="mountains" paint={paint} />
      {driftwoodTracks.map((record, index) => (
        <button
          key={record.id}
          type="button"
          className="driftwood-cover"
          ref={(button) => { covers.current[index] = button; }}
          tabIndex={-1}
          aria-label={`Play ${record.song} by ${record.artist}`}
          onContextMenu={(event) => event.preventDefault()}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") hold(index);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") release(index);
          }}
          onPointerDown={(event) => {
            if (event.button !== 0 || !event.isPrimary) return;
            if (event.pointerType === "mouse") {
              hold(index);
              return;
            }
            event.currentTarget.setPointerCapture(event.pointerId);
            hold(index);
          }}
          onLostPointerCapture={() => release(index)}
          onPointerUp={(event) => {
            if (event.pointerType !== "mouse") release(index);
          }}
          onPointerCancel={() => release(index)}
          onKeyDown={(event) => {
            if (event.key !== " " && event.key !== "Enter") return;
            event.preventDefault();
            if (!event.repeat) hold(index);
          }}
          onKeyUp={(event) => {
            if (event.key !== " " && event.key !== "Enter") return;
            event.preventDefault();
            release(index);
          }}
          onBlur={() => release(index)}
        >
          <img src={record.cover} alt="" width={15} height={15} draggable={false} />
        </button>
      ))}
      {driftwoodTracks.map((record, index) => (
        <audio
          key={record.id}
          ref={(player) => { audio.current[index] = player; }}
          src={record.audio}
          preload="auto"
          onEnded={() => { if (held.current === index) ended(); }}
        />
      ))}
    </>
  );
}
