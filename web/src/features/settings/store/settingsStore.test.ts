import { expect, test } from "vitest";
import { storageKeys } from "@/lib/storage";
import { useSettingsStore } from "./settingsStore";

test("remembers the choices but not that the dialog was open", () => {
  const settings = useSettingsStore.getState();
  settings.open();
  settings.setIsAutoplayEnabled(false);
  settings.setWaveformColors("rgb");
  settings.setIsWaveformDetailed(true);
  settings.setReviewDefaults({ backup_enabled: false, remove_from_likes: true });

  expect(JSON.parse(localStorage.getItem(storageKeys.settings) ?? "").state).toEqual({
    isAutoplayEnabled: false,
    waveformColors: "rgb",
    isWaveformDetailed: true,
    reviewDefaults: { backup_enabled: false, remove_from_likes: true },
  });
});
