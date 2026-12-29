import type { TrackResponse } from "@/api/generated/model";
import ExternalLink from "@/components/ui/ExternalLink";

interface TrackDetailsProps {
  track: TrackResponse;
}

const TrackDetails = ({ track }: TrackDetailsProps) => (
  <div className="truncate text-left whitespace-nowrap">
    <ExternalLink href={track.external_urls.spotify} className="font-medium" draggable={false}>
      {track.name}
    </ExternalLink>
    <p className="text-muted truncate text-sm">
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
