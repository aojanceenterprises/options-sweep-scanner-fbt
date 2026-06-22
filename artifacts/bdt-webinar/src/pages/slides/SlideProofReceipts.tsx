import { Slide, StatBig, ProofChart } from "@/components/kit";

export default function SlideProofReceipts() {
  return (
    <Slide showClaim pad={false} showDipper={false} className="justify-center px-[6vw] py-[3vh]">
      <div className="w-full max-w-[84vw] mx-auto">
        <div className="font-mono text-[1.3vw] font-bold tracking-[0.4em] uppercase text-primary text-center">
          THE RECEIPTS
        </div>
        <h1 className="mt-[1.5vh] font-display font-black text-[3.6vw] tracking-tight text-text text-center [text-wrap:balance]">
          No testimonials. Just the track record.
        </h1>
        <div className="mt-[4vh] grid grid-cols-[1fr_1fr] gap-[4vw] items-center">
          <div className="flex flex-col items-start">
            <StatBig value="82" unit="%" label="BACKTESTED WIN RATE" color="#22c55e" />
            <div className="mt-[3vh] flex flex-col gap-[1.4vh]">
              <div className="text-[1.9vw] text-text">2,500+ signals tested</div>
              <div className="text-[1.9vw] text-text">70+ tickers, two years of bars</div>
              <div className="text-[1.9vw] text-text">Profit factor 1.4 and up</div>
            </div>
          </div>
          <div className="rounded-2xl bg-card/60 border border-white/10 p-[2vh] h-[44vh]">
            <ProofChart variant="snapback" className="w-full h-full" />
          </div>
        </div>
        <div className="mt-[3vh] text-center font-mono text-[1.2vw] tracking-[0.15em] text-muted">
          Backtested results. Past performance does not guarantee future results.
        </div>
      </div>
    </Slide>
  );
}
