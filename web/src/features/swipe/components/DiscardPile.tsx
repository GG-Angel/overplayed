import type { TrackResponse } from "@/api/generated/model";
import TrackCard from "@/components/playlist/TrackCard";
import useDiscardAnimation from "../hooks/useDiscardAnimation";

const MAX_CARDS = 60;

type DiscardPileProps = {
  tracks: TrackResponse[];
};

const DiscardPile = ({ tracks }: DiscardPileProps) => {
  const containerRef = useDiscardAnimation();

  return (
    <div
      ref={containerRef}
      inert
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none"
    >
      {tracks.slice(0, MAX_CARDS).map((track) => (
        <TrackCard
          key={track.uri}
          track={track}
          padding="sm"
          className="absolute top-0 left-0 w-[clamp(100px,13vw,170px)] gap-2 text-sm shadow-xl"
        />
      ))}
    </div>
  );
};

export default DiscardPile;
