import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/utils";

const WaveformSkeleton = ({ message }: { message?: string }) => (
  <div
    className={cn(
      "absolute inset-0 z-10 flex items-center justify-center rounded-md bg-card-border text-muted",
      !message && "animate-pulse"
    )}
  >
    {message ?? <Spinner size="sm" />}
  </div>
);

export default WaveformSkeleton;
