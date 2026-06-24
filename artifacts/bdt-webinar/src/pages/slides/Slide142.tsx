import { Slide, OfferSummary } from "@/components/kit";

export default function Slide142() {
  return (
    <Slide showClaim pad={false} showDipper={false} className="justify-center px-[4vw] py-[3vh]">
      <OfferSummary
        eyebrow="TRADE THE DIP. RIDE THE RIP."
        headline={
          <>
            Claim your <span className="text-primary">free 30-day access</span> now.
          </>
        }
      />
    </Slide>
  );
}
