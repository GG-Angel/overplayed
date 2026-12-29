import { useState } from "react";
import type { CutTrackResponse } from "@/api/generated/model";
import Button from "@/components/ui/buttons/Button";
import ExternalLink from "@/components/ui/ExternalLink";
import Image from "@/components/ui/Image";
import { fallbackImageUrl } from "@/lib/utils";
import StatsSection from "./StatsSection";

const PREVIEW_COUNT = 6;

interface GraveyardProps {
  cuts: CutTrackResponse[];
}

const Graveyard = ({ cuts }: GraveyardProps) => {
  const [showAll, setShowAll] = useState(false);
  const shownCuts = showAll ? cuts : cuts.slice(0, PREVIEW_COUNT);

  return (
    <StatsSection title="The graveyard" subtitle="These are your latest cuts.">
      <ul className="xs:grid-cols-3 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4 md:grid-cols-6">
        {shownCuts.map(({ id, uri, name, artist, cover_url }) => (
          <li key={id} className="min-w-0">
            <ExternalLink
              href={`https://open.spotify.com/track/${uri.split(":").at(-1)}`}
              className="group hover:no-underline"
              title={`${name} · ${artist}`}
            >
              <Image
                src={fallbackImageUrl(cover_url)}
                alt=""
                className="aspect-square rounded-lg"
              />
              <p className="mt-2 truncate text-sm font-medium group-hover:underline">{name}</p>
              <p className="text-muted truncate text-xs">{artist}</p>
            </ExternalLink>
          </li>
        ))}
      </ul>
      {shownCuts.length < cuts.length && (
        <Button variant="tertiary" className="self-center" onClick={() => setShowAll(true)}>
          Show more
        </Button>
      )}
    </StatsSection>
  );
};

export default Graveyard;
