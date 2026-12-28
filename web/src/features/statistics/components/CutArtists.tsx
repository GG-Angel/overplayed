import type { CutArtistResponse } from "@/api/generated/model";
import { formatCount } from "@/lib/utils";
import StatsSection from "./StatsSection";

type CutArtistsProps = {
  artists: CutArtistResponse[];
};

const CutArtists = ({ artists }: CutArtistsProps) => {
  const mostCuts = Math.max(...artists.map((artist) => artist.num_cuts));

  return (
    <StatsSection title="Artists you're over" subtitle="Tracks cut, by artist" className="flex-1">
      <ul className="flex flex-col gap-3">
        {artists.map(({ name, num_cuts }) => (
          <li
            key={name}
            className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)_2rem] items-center gap-3 text-sm"
          >
            <p className="truncate" title={name}>
              {name}
            </p>
            <div
              className="h-3.5 rounded bg-destructive"
              style={{ width: `${(num_cuts / mostCuts) * 100}%` }}
            />
            <p className="text-right font-semibold">{formatCount(num_cuts)}</p>
          </li>
        ))}
      </ul>
    </StatsSection>
  );
};

export default CutArtists;
