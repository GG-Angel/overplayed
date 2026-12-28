import type { TrackResponse } from "@/api/generated/model";
import Image from "@/components/ui/Image";
import { cn, extractImageUrl } from "@/lib/utils";
import Card, { type CardProps } from "../ui/cards/Card";
import TrackDetails from "./TrackDetails";

type TrackCardProps = CardProps & {
  track: TrackResponse;
};

const TrackCard = ({ track, className, ...props }: TrackCardProps) => (
  <Card className={cn("flex flex-col gap-3 shrink-0", className)} tabIndex={-1} {...props}>
    <Image
      src={extractImageUrl(track.album.images, "lg")}
      className="aspect-square w-full object-cover rounded-sm select-none"
      alt={track.name}
      draggable={false}
    />
    <TrackDetails track={track} />
  </Card>
);

export default TrackCard;
