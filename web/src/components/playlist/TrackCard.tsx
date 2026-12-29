import { cva, type VariantProps } from "class-variance-authority";
import type { TrackResponse } from "@/api/generated/model";
import Image from "@/components/ui/Image";
import { cn, extractImageUrl } from "@/lib/utils";
import Card, { type CardProps } from "../ui/cards/Card";
import TrackDetails from "./TrackDetails";

const trackCardVariants = cva("flex flex-col shrink-0", {
  variants: {
    size: {
      sm: "gap-2 p-3 text-sm",
      md: "gap-3",
    },
  },
  defaultVariants: { size: "md" },
});

type TrackCardProps = CardProps &
  VariantProps<typeof trackCardVariants> & {
    track: TrackResponse;
  };

const TrackCard = ({ track, size, className, ...props }: TrackCardProps) => (
  <Card className={cn(trackCardVariants({ size }), className)} tabIndex={-1} {...props}>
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
