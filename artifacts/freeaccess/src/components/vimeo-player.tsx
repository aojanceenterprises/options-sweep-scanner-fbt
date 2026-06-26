import React, { useEffect, useRef, useState, useCallback } from "react";
import Player from "@vimeo/player";
import { Play, Volume2 } from "lucide-react";

interface VimeoPlayerProps {
  videoId: number;
  onTimeUpdate: (time: number) => void;
  isPlaying: boolean;
  onPlayStart: () => void;
}

export function VimeoPlayer({ videoId, onTimeUpdate, isPlaying, onPlayStart }: VimeoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<Player | null>(null);
  const hasStartedRef = useRef(false);
  const endedRef = useRef(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [needsUnmute, setNeedsUnmute] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;

    const player = new Player(containerRef.current, {
      id: videoId,
      controls: false,
      dnt: true,
      responsive: true,
      playsinline: true, // iOS: stay inline instead of jumping to native fullscreen
      title: false,
      byline: false,
      portrait: false,
    });

    playerRef.current = player;

    player.on("timeupdate", (data) => {
      onTimeUpdate(data.seconds);
    });

    player.on("play", () => {
      if (!hasStartedRef.current) {
        hasStartedRef.current = true;
        setHasStarted(true);
        onPlayStart();
      }
    });

    player.on("ended", () => {
      endedRef.current = true;
    });

    // Block pausing once the webinar is live — any pause attempt (click,
    // keyboard, mobile tap) immediately resumes playback. The guard is skipped
    // before the video has started and after it has naturally ended.
    player.on("pause", () => {
      if (!hasStartedRef.current || endedRef.current) return;
      player.play().catch(() => {});
    });

    return () => {
      player.destroy();
    };
  }, [videoId]);

  // Handle external play command
  useEffect(() => {
    if (isPlaying && playerRef.current) {
      playerRef.current.play().catch(err => console.error("Error playing video", err));
    }
  }, [isPlaying]);

  // Start playback WITH sound from the user's tap. Mobile browsers (iOS especially)
  // are strict: audio is only permitted when play() runs inside a real user gesture,
  // and even then iOS can start the stream silent. So we unmute + set full volume in
  // the gesture; if an unmuted start is blocked we fall back to a muted start plus a
  // one-tap "Tap for sound" button. The video always runs and audio is one tap away.
  const startPlayback = useCallback(() => {
    const player = playerRef.current;
    hasStartedRef.current = true;
    setHasStarted(true);
    onPlayStart();
    if (!player) return;

    player.setVolume(1).catch(() => {});
    player.setMuted(false).catch(() => {});
    player
      .play()
      .then(() => {
        // iOS may have forced it muted despite the request — detect and offer unmute.
        player.getMuted().then((m) => { if (m) setNeedsUnmute(true); }).catch(() => {});
      })
      .catch(() => {
        // Unmuted start blocked — start muted so the video still plays, then prompt.
        player.setMuted(true).catch(() => {});
        player
          .play()
          .then(() => setNeedsUnmute(true))
          .catch((err) => {
            console.error("Playback failed to start", err);
            hasStartedRef.current = false;
            setHasStarted(false);
          });
      });
  }, [onPlayStart]);

  const handleUnmute = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    player.setMuted(false).catch(() => {});
    player.setVolume(1).catch(() => {});
    player.play().catch(() => {});
    setNeedsUnmute(false);
  }, []);

  return (
    <div className="relative w-full aspect-video bg-black rounded-xl overflow-hidden shadow-2xl border border-white/10 group">
      {/* Container for Vimeo iframe */}
      <div ref={containerRef} className="w-full h-full" />

      {/* Tap-to-unmute — only appears if a strict mobile browser forced a muted start */}
      {hasStarted && needsUnmute && (
        <button
          onClick={handleUnmute}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-primary text-primary-foreground font-bold text-sm px-4 py-2.5 rounded-full shadow-lg animate-pulse"
          style={{ animationDuration: "2s" }}
        >
          <Volume2 className="w-4 h-4" />
          Tap for sound
        </button>
      )}

      {/* Blurred Gate before starting */}
      {!hasStarted && (
        <div
          className="absolute inset-0 z-10 flex flex-col items-center justify-center text-center px-6 bg-black/60 backdrop-blur-md cursor-pointer transition-all duration-500 group-hover:bg-black/50"
          onClick={startPlayback}
        >
          <div className="bg-primary/20 p-5 sm:p-6 rounded-full border border-primary/50 mb-5 sm:mb-6 group-hover:scale-110 transition-transform duration-300">
            <Play className="w-10 h-10 sm:w-12 sm:h-12 text-primary ml-1" fill="currentColor" />
          </div>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-white mb-3">
            You're in — the room is live right now
          </h2>
          <p className="text-base sm:text-lg text-white/70 font-medium tracking-wide">
            CLICK TO JOIN
          </p>
        </div>
      )}
    </div>
  );
}
