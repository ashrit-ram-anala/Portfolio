import { useCallback, useEffect, useRef } from "react";
import { driftwoodTracks } from "./driftwoodTracks";

const fadeSeconds = .45;
const storageKey = (index: number) => `driftwood-playhead:${driftwoodTracks[index].id}`;

export function useDriftwoodAudio() {
  const audio = useRef<(HTMLAudioElement | null)[]>([]);
  const held = useRef<number | null>(null);
  const positions = useRef<number[]>([]);
  const fadeTimers = useRef<number[]>([]);
  const context = useRef<AudioContext | null>(null);
  const gains = useRef(new WeakMap<HTMLAudioElement, GainNode>());

  const unlock = useCallback(() => {
    if (typeof AudioContext === "undefined") return;
    context.current ??= new AudioContext();
    void context.current.resume().catch(() => {});
  }, []);

  const save = useCallback((index: number, time: number) => {
    positions.current[index] = time;
    try {
      sessionStorage.setItem(storageKey(index), String(time));
    } catch {
      // The in-memory playhead also works when storage is disabled.
    }
  }, []);

  const release = useCallback((index?: number) => {
    const active = held.current;
    if (active === null || (index !== undefined && active !== index)) return;
    const player = audio.current[active];
    if (!player) return;
    held.current = null;
    if (!player.seeking && player.readyState >= 1) save(active, player.ended ? 0 : player.currentTime);

    const gain = gains.current.get(player);
    if (!gain || !context.current || player.paused) {
      player.pause();
      return;
    }
    const now = context.current.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + fadeSeconds);
    fadeTimers.current[active] = window.setTimeout(() => player.pause(), fadeSeconds * 1000);
  }, [save]);

  function hold(index: number) {
    const player = audio.current[index];
    if (!player) return;
    if (held.current === index) {
      // A click can unlock audio when the browser blocks the first hover.
      unlock();
      void player.play().catch(() => {});
      return;
    }
    release();
    window.clearTimeout(fadeTimers.current[index]);
    held.current = index;

    let time = positions.current[index];
    if (time === undefined) {
      try {
        time = Number(sessionStorage.getItem(storageKey(index)));
      } catch {
        time = 0;
      }
    }
    const resumeAt = Number.isFinite(time) && time > 0 ? time : 0;
    if (Math.abs(player.currentTime - resumeAt) > .01) player.currentTime = resumeAt;

    unlock();
    const graph = context.current;
    if (graph) {
      let gain = gains.current.get(player);
      if (!gain) {
        gain = graph.createGain();
        graph.createMediaElementSource(player).connect(gain).connect(graph.destination);
        gains.current.set(player, gain);
      }
      gain.gain.cancelScheduledValues(graph.currentTime);
      gain.gain.setValueAtTime(1, graph.currentTime);
    }
    void player.play().catch((error: DOMException) => {
      if (error.name !== "AbortError") release(index);
    });
  }

  function ended() {
    if (held.current !== null) save(held.current, 0);
  }

  useEffect(() => {
    const players = [...audio.current];
    const stop = () => release();
    const onVisibilityChange = () => { if (document.hidden) stop(); };
    window.addEventListener("pointerdown", unlock, { capture: true, once: true });
    window.addEventListener("keydown", unlock, { capture: true, once: true });
    window.addEventListener("blur", stop);
    window.addEventListener("pagehide", stop);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      window.removeEventListener("blur", stop);
      window.removeEventListener("pagehide", stop);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      stop();
      fadeTimers.current.forEach((timer) => window.clearTimeout(timer));
      players.forEach((player) => player?.pause());
      const graph = context.current;
      // Fast Refresh can rerun this effect while retaining the same audio
      // element. Its media source stays bound for the life of the element.
      if (graph) window.setTimeout(() => {
        if (!players.some((player) => player?.isConnected)) void graph.close().catch(() => {});
      }, 0);
    };
  }, [release, unlock]);

  return { audio, held, hold, release, ended };
}
