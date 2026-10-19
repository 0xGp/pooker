"use client";

import { SpeakerIcon } from "./icons";
import { useSound } from "./SoundProvider";

export function MuteButton() {
  const { muted, toggleMuted } = useSound();
  return (
    <button
      type="button"
      className="btn btn--icon"
      onClick={toggleMuted}
      aria-pressed={muted}
      aria-label={muted ? "Sound off. Turn sound on" : "Sound on. Turn sound off"}
      title={muted ? "Sound off (M)" : "Sound on (M)"}
    >
      <SpeakerIcon muted={muted} />
    </button>
  );
}
