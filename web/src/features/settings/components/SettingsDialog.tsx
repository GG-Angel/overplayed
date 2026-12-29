import { Settings } from "lucide-react";
import { lazy, Suspense } from "react";
import Modal from "@/components/ui/Modal";
import ModalSection from "@/components/ui/ModalSection";
import Select from "@/components/ui/Select";
import Skeleton from "@/components/ui/Skeleton";
import Switch from "@/components/ui/Switch";
import { useSettingsStore } from "../store/settingsStore";
import { isWaveformColors, WAVEFORM_COLORS } from "../waveformColors";
import SettingsRow from "./SettingsRow";

const WaveformPreview = lazy(() => import("@/features/audio/components/WaveformPreview"));

const SettingsDialog = () => {
  const {
    isOpen,
    close,
    isAutoplayEnabled,
    setIsAutoplayEnabled,
    waveformColors,
    setWaveformColors,
    isWaveformDetailed,
    setIsWaveformDetailed,
    reviewDefaults,
    setReviewDefaults,
  } = useSettingsStore();

  if (!isOpen) {
    return null;
  }

  return (
    <Modal icon={Settings} title="Settings" onClose={close} size="lg">
      <ModalSection title="Playback" description="The playback options for song previews.">
        <SettingsRow id="autoplay" label="Autoplay" description="Start each preview automatically.">
          <Switch
            id="autoplay"
            checked={isAutoplayEnabled}
            onChange={(event) => setIsAutoplayEnabled(event.target.checked)}
          />
        </SettingsRow>
      </ModalSection>
      <ModalSection title="Waveform" description="The appearance of each song in the player.">
        <div aria-hidden="true" className="bg-background p-4">
          <div className="relative h-12">
            <Suspense fallback={<Skeleton className="absolute inset-0" />}>
              <WaveformPreview />
            </Suspense>
          </div>
        </div>
        <SettingsRow
          id="waveform-colors"
          label="Colors"
          description={WAVEFORM_COLORS[waveformColors].description}
        >
          <Select
            id="waveform-colors"
            className="w-28"
            value={waveformColors}
            onChange={(event) => {
              if (isWaveformColors(event.target.value)) {
                setWaveformColors(event.target.value);
              }
            }}
          >
            {Object.entries(WAVEFORM_COLORS).map(([colors, { label }]) => (
              <option key={colors} value={colors}>
                {label}
              </option>
            ))}
          </Select>
        </SettingsRow>
        <SettingsRow
          id="waveform-detailed"
          label="Detailed"
          description="Show the full shape of the sound."
        >
          <Switch
            id="waveform-detailed"
            checked={isWaveformDetailed}
            onChange={(event) => setIsWaveformDetailed(event.target.checked)}
          />
        </SettingsRow>
      </ModalSection>
      <ModalSection title="Review" description="The default options for each review.">
        <SettingsRow
          id="backup-default"
          label="Back up removed songs"
          description="Save removed songs to a new playlist."
        >
          <Switch
            id="backup-default"
            checked={reviewDefaults.backup_enabled}
            onChange={(event) =>
              setReviewDefaults({ ...reviewDefaults, backup_enabled: event.target.checked })
            }
          />
        </SettingsRow>
        <SettingsRow
          id="remove-from-likes-default"
          label="Remove from liked songs"
          description="Remove songs from the playlist and from your liked songs."
        >
          <Switch
            id="remove-from-likes-default"
            checked={reviewDefaults.remove_from_likes}
            onChange={(event) =>
              setReviewDefaults({ ...reviewDefaults, remove_from_likes: event.target.checked })
            }
          />
        </SettingsRow>
      </ModalSection>
    </Modal>
  );
};

export default SettingsDialog;
