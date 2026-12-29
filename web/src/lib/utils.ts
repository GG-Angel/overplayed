import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ImageResponse } from "@/api/generated/model";
import { PLACEHOLDER_IMAGE_URL } from "./constants";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function openExternalUrl(url: string): void {
  window.open(url, "_blank", "noopener,noreferrer");
}

export function fallbackImageUrl(url: string | null | undefined): string {
  return url ?? PLACEHOLDER_IMAGE_URL;
}

export function extractImageUrl(images: ImageResponse[], size: "sm" | "lg"): string {
  const index = size === "sm" ? -1 : 0;
  return fallbackImageUrl(images.at(index)?.url);
}

export function pluralize(label: string, amount: number): string {
  return `${label}${amount === 1 ? "" : "s"}`;
}

export function formatPercentage(n: number): string {
  return `${(n * 100).toFixed(1)}%`;
}

const compactNumber = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumSignificantDigits: 3,
});

export function formatCount(n: number): string {
  return compactNumber.format(n);
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDuration(ms: number): string {
  const totalMinutes = Math.floor(ms / 60_000);
  const totalHours = Math.floor(totalMinutes / 60);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (totalMinutes > 0) {
    return `${totalMinutes}m`;
  }
  return "<1m";
}

export function shuffleArray<T>(arr: T[]): T[] {
  const result = [...arr];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

export function sliceArrayWrapped<T>(arr: T[], start: number, end: number): T[] {
  const len = arr.length;
  const actualStart = start % len;

  if (actualStart + (end - start) > len) {
    return [...arr.slice(actualStart), ...arr.slice(0, (actualStart + end - start) % len)];
  }

  return arr.slice(actualStart, actualStart + (end - start));
}
