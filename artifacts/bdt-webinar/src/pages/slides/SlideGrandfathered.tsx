import { Slide, Kicker } from "@/components/kit";

export default function SlideGrandfathered() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-accent">WHY LOCK IN NOW</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">
          Get in now — you're grandfathered in
        </h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">
          Lock in today and your rate is set — two full years, no renewals, no increases. As our data and server costs grow, the price will likely climb for new members. Yours is already locked.
        </p>
      </div>
    </Slide>
  );
}
