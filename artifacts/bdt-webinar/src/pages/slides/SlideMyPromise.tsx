import { Slide, Kicker } from "@/components/kit";

export default function SlideMyPromise() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-accent">MY PROMISE</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">Here's my promise.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">It's free to start, and the system even tells you NO when a setup doesn't qualify. The risk of trying it is about as low as it gets. Sitting out the next bounce is the expensive one.</p>
      </div>
    </Slide>
  );
}
