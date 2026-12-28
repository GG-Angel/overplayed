import { Settings } from "lucide-react";
import { lazy, Suspense } from "react";
import CardHeading from "@/components/ui/cards/CardHeading";
import Divider from "@/components/ui/Divider";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import WaveformSkeleton from "@/features/audio/components/WaveformSkeleton";
import { useSettingsStore } from "../store/settingsStore";
import { WAVEFORM_PALETTES, type WaveformPalette } from "../waveformPalettes";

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
    <Modal onClose={close} className="flex flex-col gap-4 max-w-md">
      <CardHeading icon={Settings}>Settings</CardHeading>
      <Divider />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label htmlFor="waveform-palette">Waveform colors</label>
        <Select
          id="waveform-palette"
          className="w-44"
          value={waveformPalette}
          onChange={(event) => setWaveformPalette(event.target.value as WaveformPalette)}
        >
          {Object.entries(WAVEFORM_PALETTES).map(([palette, { label }]) => (
            <option key={palette} value={palette}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      <label className="flex cursor-pointer items-center justify-between gap-3">
        Detailed waveform
        <input
          type="checkbox"
          className="size-5 cursor-pointer scheme-dark accent-primary"
          checked={isWaveformDetailed}
          onChange={(event) => setIsWaveformDetailed(event.target.checked)}
        />
      </label>
      <div aria-hidden="true" className="relative h-10">
        <Suspense fallback={<WaveformSkeleton />}>
          <WaveformPreview />
        </Suspense>
      </div>
    </Modal>
  );
};

export default SettingsDialog;
