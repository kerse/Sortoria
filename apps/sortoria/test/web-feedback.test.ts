import { expect, it, vi } from "vitest";
import { createBrowserHapticsPort, createHtmlAudioPort } from "../src/platform/web/index.js";

it("applies the requested landing volume before starting playback", async () => {
  let playedVolume = -1;
  const element = {
    currentTime: 0,
    volume: 1,
    pause() {},
    async play() {
      playedVolume = this.volume;
    },
  };
  const audio = createHtmlAudioPort({ card_drop: "/drop.wav" }, () => element);
  await audio.play("card_drop", { volume: 0.35 });
  expect(playedVolume).toBe(0.35);
});

it("keeps unsupported browser feedback adapters silent", async () => {
  const create = vi.fn();
  const audio = createHtmlAudioPort({}, create);
  await expect(audio.play("level_success")).resolves.toEqual({ ok: true, value: undefined });
  expect(create).not.toHaveBeenCalled();
  const haptics = createBrowserHapticsPort({});
  await expect(haptics.pulse("level_success")).resolves.toEqual({
    ok: true,
    value: undefined,
  });
});

it("stops an active browser cue and contains playback failure", async () => {
  let rejectPlayback: ((cause: unknown) => void) | undefined;
  const pause = vi.fn();
  const element = {
    currentTime: 7,
    pause,
    play: () =>
      new Promise<void>((_resolve, reject) => {
        rejectPlayback = reject;
      }),
  };
  const audio = createHtmlAudioPort({ card_lift: "/approved/card-lift.ogg" }, () => element);
  const pending = audio.play("card_lift");
  audio.stopAll();
  expect(pause).toHaveBeenCalledOnce();
  expect(element.currentTime).toBe(0);
  rejectPlayback?.(new Error("audio focus lost"));
  await expect(pending).resolves.toMatchObject({ ok: false, operation: "audio" });
});

it("maps supported browser haptics without exposing navigator to features", async () => {
  const vibrate = vi.fn(() => true);
  const haptics = createBrowserHapticsPort({ vibrate });
  await expect(haptics.pulse("check_incorrect")).resolves.toEqual({
    ok: true,
    value: undefined,
  });
  expect(vibrate).toHaveBeenCalledWith([12, 30, 12]);
});

it("contains media construction and cleanup exceptions", async () => {
  const constructionFailure = createHtmlAudioPort({ cue: "/cue.ogg" }, () => {
    throw new Error("media unavailable");
  });
  await expect(constructionFailure.play("cue")).resolves.toMatchObject({
    ok: false,
    operation: "audio",
  });

  let rejectPlayback: ((cause: unknown) => void) | undefined;
  const cleanupFailure = createHtmlAudioPort({ cue: "/cue.ogg" }, () => ({
    currentTime: 0,
    pause: () => {
      throw new Error("audio focus cleanup failed");
    },
    play: () =>
      new Promise<void>((_resolve, reject) => {
        rejectPlayback = reject;
      }),
  }));
  const pending = cleanupFailure.play("cue");
  expect(() => cleanupFailure.stopAll()).not.toThrow();
  rejectPlayback?.(new Error("stopped"));
  await expect(pending).resolves.toMatchObject({ ok: false, operation: "audio" });
});
