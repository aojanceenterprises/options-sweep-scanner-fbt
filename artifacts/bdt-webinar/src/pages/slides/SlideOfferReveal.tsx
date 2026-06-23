import { Slide, OfferSummary } from "@/components/kit";

export default function SlideOfferReveal() {
  return (
    <Slide>
      <OfferSummary
        eyebrow="BEFORE I DROP THE LINK — HERE'S YOUR DEAL"
        showUrl={false}
        urlNote="The link is coming up next — get ready."
        headline={
          <>
            Free to get in.{" "}
            <span className="text-primary">A deal to stay in.</span>
          </>
        }
      />
    </Slide>
  );
}
