import { Slide, OfferSummary } from "@/components/kit";

export default function SlideChatLink() {
  return (
    <Slide showClaim pad={false} showDipper={false} className="justify-center px-[4vw] py-[3vh]">
      <OfferSummary
        eyebrow="MICHAEL — DROP THE LINK NOW"
        headline={
          <>
            Here's everything you get — <span className="text-primary">free today</span>.
          </>
        }
      />
    </Slide>
  );
}
