import type { TrackResponse } from "@/api/generated/model";
import ExternalLink from "@/components/ui/ExternalLink";

type TrackDetailsProps = {
  track: TrackResponse;
};

const TrackDetails = ({ track }: TrackDetailsProps) => (
  <div className="text-left whitespace-nowrap truncate">
    <ExternalLink href={track.external_urls.spotify} className="font-medium" draggable={false}>
      {track.name}
    </ExternalLink>
    <p className="text-muted text-sm truncate">
      {track.artists.map((a, index) => (
        <span key={a.id}>
          {index > 0 && " · "}
          <ExternalLink href={a.external_urls.spotify}>{a.name}</ExternalLink>
        </span>
      ))}
    </p>
  </div>
);

export default TrackDetails;
