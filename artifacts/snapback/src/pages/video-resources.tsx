import { Video, PlayCircle } from "lucide-react";

const VIDEOS = [
  {
    id: "AXGezIsoYT0",
    title: "Big Dipper Dashboard Walkthrough",
    description:
      "A full walkthrough of the Big Dipper dashboard — how to read the Dip meter, find your setups, and track your signals.",
  },
];

export default function VideoResources() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="text-[10px] font-mono text-muted-foreground tracking-widest mb-1">
          B.D.T // LEARN
        </div>
        <h1 className="text-2xl md:text-3xl font-black tracking-tight flex items-center gap-2.5">
          <Video className="w-6 h-6 text-primary" />
          Video Resources
        </h1>
        <p className="text-sm text-muted-foreground mt-1.5">
          Tutorials and walkthroughs to help you get the most out of Big Dipper Trades.
        </p>
      </div>

      {/* Video list */}
      <div className="max-w-3xl space-y-6">
        {VIDEOS.map((v) => (
          <div
            key={v.id}
            className="bg-card border border-border rounded-xl overflow-hidden shadow-lg shadow-black/20"
          >
            <div className="aspect-video w-full bg-black">
              <iframe
                className="w-full h-full"
                src={`https://www.youtube.com/embed/${v.id}`}
                title={v.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
            <div className="p-4 md:p-5">
              <h2 className="font-bold tracking-tight flex items-center gap-2 text-base md:text-lg">
                <PlayCircle className="w-5 h-5 text-primary shrink-0" />
                {v.title}
              </h2>
              <p className="text-sm text-muted-foreground mt-1.5">{v.description}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
