import type { CutArtistResponse } from "@/api/generated/model";
import { formatCount } from "@/lib/utils";
import StatsSection from "./StatsSection";

const SHOWN_ARTISTS = 6;

interface CutArtistsProps {
  artists: CutArtistResponse[];
}

const CutArtists = ({ artists }: CutArtistsProps) => {
  const shownArtists = artists.slice(0, SHOWN_ARTISTS);
  const mostCuts = Math.max(...shownArtists.map((artist) => artist.num_cuts));

  return (
    <StatsSection
      title="Artists you're over"
      subtitle="You cut their songs the most."
      className="md:flex-1"
    >
      <ul className="flex flex-col gap-2">
        {shownArtists.map(({ name, num_cuts }) => (
          <li
            key={name}
            className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)_2.75rem] items-center gap-3 text-sm"
          >
            <p className="truncate" title={name}>
              {name}
            </p>
            <svg
              aria-hidden="true"
              width={`${(num_cuts / mostCuts) * 100}%`}
              className="bg-primary h-3.5 rounded"
            />
            <p className="text-right font-semibold">{formatCount(num_cuts)}</p>
          </li>
        ))}
      </ul>
    </StatsSection>
  );
};

export default CutArtists;
