import { useEffect, useRef } from "react";
import { CUE_SCHEDULE, WebinarCue } from "../lib/cue-schedule";

export function useCueEngine(
  videoTime: number,
  isPlaying: boolean,
  onCueFire: (cue: WebinarCue) => void
) {
  const firedCues = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isPlaying) return;

    // Check all cues to see if any have been passed and not yet fired
    CUE_SCHEDULE.forEach(cue => {
      if (videoTime >= cue.at && !firedCues.current.has(cue.id)) {
        firedCues.current.add(cue.id);
        onCueFire(cue);
      }
    });
  }, [videoTime, isPlaying, onCueFire]);
}