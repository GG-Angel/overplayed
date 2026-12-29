import { Volume2, VolumeOff } from "lucide-react";
import IconButton from "@/components/ui/buttons/IconButton";
import Card from "@/components/ui/cards/Card";
import { cn } from "@/lib/utils";

interface VolumeControlProps {
  volume: number;
  onVolumeChange: (volume: number) => void;
  onMuteToggle: () => void;
  muteCount: number;
}

const VolumeControl = ({ volume, onVolumeChange, onMuteToggle, muteCount }: VolumeControlProps) => {
  const VolumeIcon = volume === 0 ? VolumeOff : Volume2;

  return (
    <div className="group phone-landscape:hidden relative hidden items-center justify-center md:flex">
      <Card tone="muted" radius="lg" className="absolute bottom-16 hidden group-hover:flex">
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => onVolumeChange(Number(e.target.value))}
          aria-label="Volume"
          className="accent-accent h-36 min-h-36 cursor-grab [direction:rtl] [writing-mode:vertical-lr] active:cursor-grabbing"
        />
      </Card>
      <div className="absolute bottom-0 size-16" />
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
