import React, { useEffect, useRef, useState } from "react";
import Player from "@vimeo/player";
import { Play } from "lucide-react";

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
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;

    const player = new Player(containerRef.current, {
      id: videoId,
      width: 1280,
      controls: false,
      dnt: true,
      responsive: true,
      title: false,
      byline: false,
      portrait: false,
    });

    playerRef.current = player;

    player.on("loaded", () => {
      setIsReady(true);
    });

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

  return (
    <div className="relative w-full aspect-video bg-black rounded-xl overflow-hidden shadow-2xl border border-white/10 group">
      {/* Container for Vimeo iframe */}
      <div ref={containerRef} className="w-full h-full" />
      
      {/* Blurred Gate before starting */}
      {!hasStarted && (
        <div 
          className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/60 backdrop-blur-md cursor-pointer transition-all duration-500 group-hover:bg-black/50"
          onClick={() => {
            hasStartedRef.current = true;
            setHasStarted(true);
            onPlayStart();
            playerRef.current?.play().catch((err) => {
              console.error(err);
              // Playback failed to start — restore the gate so the user can retry
              // instead of being left on a hidden, control-less iframe.
              hasStartedRef.current = false;
              setHasStarted(false);
            });
          }}
        >
          <div className="bg-primary/20 p-6 rounded-full border border-primary/50 mb-6 group-hover:scale-110 transition-transform duration-300">
            <Play className="w-12 h-12 text-primary ml-1" fill="currentColor" />
          </div>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-white mb-3">
            Your training is about to begin
          </h2>
          <p className="text-lg text-white/70 font-medium tracking-wide">
            CLICK TO START
          </p>
        </div>
      )}
    </div>
  );
}