import { Volume2, VolumeOff } from "lucide-react";
import IconButton from "@/components/ui/buttons/IconButton";
import Card from "@/components/ui/cards/Card";
import { cn } from "@/lib/utils";

type VolumeControlProps = {
  volume: number;
  onVolumeChange: (volume: number) => void;
  onMuteToggle: () => void;
  muteCount: number;
};

const VolumeControl = ({ volume, onVolumeChange, onMuteToggle, muteCount }: VolumeControlProps) => {
  const VolumeIcon = volume === 0 ? VolumeOff : Volume2;

  return (
    <div className="group relative hidden md:flex phone-landscape:hidden justify-center items-center">
      <Card tone="muted" radius="lg" className="absolute bottom-16 hidden group-hover:flex">
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => onVolumeChange(Number(e.target.value))}
          aria-label="Volume"
          className="[writing-mode:vertical-lr] [direction:rtl] min-h-36 h-36 cursor-grab active:cursor-grabbing accent-accent"
        />
      </Card>
      <div className="absolute size-16 bottom-0" />
      <IconButton
        key={`volume-button-${muteCount}`}
        icon={VolumeIcon}
        size="xs"
        variant="neutral"
        onClick={onMuteToggle}
        aria-label={volume === 0 ? "Unmute" : "Mute"}
        className={cn("z-10", muteCount > 0 && "animate-flash")}
      />
    </div>
  );
};

export default VolumeControl;
