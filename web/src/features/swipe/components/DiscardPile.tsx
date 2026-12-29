import type { TrackResponse } from "@/api/generated/model";
import TrackCard from "@/components/playlist/TrackCard";
import useDiscardAnimation from "../hooks/useDiscardAnimation";

const MAX_CARDS = 60;

interface DiscardPileProps {
  tracks: TrackResponse[];
}

const DiscardPile = ({ tracks }: DiscardPileProps) => {
  const containerRef = useDiscardAnimation();

  return (
    <div inert className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div ref={containerRef}>
        {tracks.slice(0, MAX_CARDS).map((track) => (
          <TrackCard
            key={track.uri}
            track={track}
            size="sm"
            className="absolute top-0 left-0 w-[clamp(100px,13vw,170px)] shadow-xl"
          />
        ))}
      </div>
      <div className="from-background absolute inset-x-0 top-0 h-32 bg-linear-to-b to-transparent" />
    </div>
  );
};

export default DiscardPile;
