import { Settings } from "lucide-react";
import { lazy, Suspense } from "react";
import Modal from "@/components/ui/Modal";
import ModalSection from "@/components/ui/ModalSection";
import Select from "@/components/ui/Select";
import Switch from "@/components/ui/Switch";
import WaveformSkeleton from "@/features/audio/components/WaveformSkeleton";
import { useSettingsStore } from "../store/settingsStore";
import { WAVEFORM_PALETTES, type WaveformPalette } from "../waveformPalettes";
import SettingsRow from "./SettingsRow";

const WaveformPreview = lazy(() => import("@/features/audio/components/WaveformPreview"));

const SettingsDialog = () => {
  const {
    isOpen,
    close,
    waveformPalette,
    setWaveformPalette,
    isWaveformDetailed,
    setIsWaveformDetailed,
  } = useSettingsStore();

  if (!isOpen) return null;

  return (
    <Modal icon={Settings} title="Settings" onClose={close} className="h-144 max-w-2xl">
      <ModalSection title="Waveform" description="How each song looks in the player.">
        <div aria-hidden="true" className="bg-background p-4">
          <div className="relative h-12">
            <Suspense fallback={<WaveformSkeleton />}>
              <WaveformPreview />
            </Suspense>
          </div>
        </div>
        <SettingsRow
          id="waveform-palette"
          label="Colors"
          description="Green, or a DJ software style."
        >
          <Select
            id="waveform-palette"
            className="w-36"
            value={waveformPalette}
            onChange={(event) => setWaveformPalette(event.target.value as WaveformPalette)}
          >
            {Object.entries(WAVEFORM_PALETTES).map(([palette, { label }]) => (
              <option key={palette} value={palette}>
                {label}
              </option>
            ))}
          </Select>
        </SettingsRow>
        <SettingsRow
          id="waveform-detailed"
          label="Detailed"
          description="Show the full shape of the sound, so bass and beats stand out."
        >
          <Switch
            id="waveform-detailed"
            checked={isWaveformDetailed}
            onChange={(event) => setIsWaveformDetailed(event.target.checked)}
          />
        </SettingsRow>
      </ModalSection>
    </Modal>
  );
};

export default SettingsDialog;
