"use client";

import {
  ArrowDown,
  ArrowUp,
  LayoutGrid,
  List,
  type LucideIcon,
  Menu,
  Rows,
  Search,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { type ComponentType, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PlaylistResponse } from "@/api/generated/model";
import { useListPlaylists } from "@/api/generated/playlists";
import Page from "@/components/layout/Page";
import type { PlaylistDisplayProps } from "@/components/playlist/cover";
import PlaylistCard from "@/components/playlist/PlaylistCard";
import PlaylistCover from "@/components/playlist/PlaylistCover";
import PlaylistRow from "@/components/playlist/PlaylistRow";
import ErrorState from "@/components/states/ErrorState";
import MessageState from "@/components/states/MessageState";
import Dropdown from "@/components/ui/dropdown/Dropdown";
import DropdownMenu from "@/components/ui/dropdown/DropdownMenu";
import DropdownMenuButton from "@/components/ui/dropdown/DropdownMenuButton";
import DropdownMenuDivider from "@/components/ui/dropdown/DropdownMenuDivider";
import DropdownMenuSection from "@/components/ui/dropdown/DropdownMenuSection";
import Input from "@/components/ui/Input";
import Skeleton from "@/components/ui/Skeleton";
import { KAOMOJIS } from "@/lib/constants";
import { cn } from "@/lib/utils";

const SORT_KEYS = ["tracks", "alphabetical"] as const;
const LAYOUTS = ["text", "card", "cover"] as const;

type PlaylistSortKey = (typeof SORT_KEYS)[number];
type PlaylistSortOrder = "ascending" | "descending";
type PlaylistLayout = (typeof LAYOUTS)[number];

const SKELETON_KEYS = ["a", "b", "c", "d", "e", "f", "g", "h"];

const SORT_CONFIG: Record<PlaylistSortKey, { label: string; startOrder: PlaylistSortOrder }> = {
  tracks: { label: "Track count", startOrder: "descending" },
  alphabetical: { label: "Alphabetical", startOrder: "ascending" },
} as const;

const LAYOUT_CONFIG: Record<
  PlaylistLayout,
  {
    label: string;
    icon: LucideIcon;
    component: ComponentType<PlaylistDisplayProps>;
    containerClassName: string;
  }
> = {
  text: {
    label: "List",
    icon: Menu,
    component: PlaylistRow,
    containerClassName: "flex flex-col gap-y-1.5",
  },
  card: {
    label: "Cards",
    icon: Rows,
    component: PlaylistCard,
    containerClassName: "grid grid-cols-1 md:grid-cols-2 gap-4",
  },
  cover: {
    label: "Covers",
    icon: LayoutGrid,
    component: PlaylistCover,
    containerClassName: "grid grid-cols-2 xs:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4",
  },
};

interface PlaylistResultsProps {
  isLoading: boolean;
  playlists: PlaylistResponse[];
  layout: PlaylistLayout;
  onSelect: (playlistId: string) => void;
}

const PlaylistResults = ({ isLoading, playlists, layout, onSelect }: PlaylistResultsProps) => {
  const listRef = useRef<HTMLElement>(null);
  const scrollTopRef = useRef(0);

  useLayoutEffect(() => {
    if (listRef.current && listRef.current.scrollTop !== scrollTopRef.current) {
      listRef.current.scrollTop = scrollTopRef.current;
    }
  });

  if (!isLoading && playlists.length === 0) {
    return <MessageState kaomoji={KAOMOJIS.uncertain} title="No playlists found" />;
  }

  const { component: PlaylistItem, containerClassName } = LAYOUT_CONFIG[layout];

  return (
    <section
      ref={listRef}
      onScroll={(e) => {
        scrollTopRef.current = e.currentTarget.scrollTop;
      }}
      className="snap-y pb-32 md:h-full md:min-h-128 md:scrollbar-none md:overflow-y-scroll [&::-webkit-scrollbar]:hidden"
    >
      <div className={containerClassName}>
        {isLoading
          ? SKELETON_KEYS.map((key) => <Skeleton key={key} className="h-32" />)
          : playlists.map((p) => <PlaylistItem key={p.id} playlist={p} onClick={onSelect} />)}
      </div>
      <div className="from-background pointer-events-none fixed bottom-0 left-0 z-10 hidden h-32 w-full bg-linear-to-t to-transparent md:block" />
    </section>
  );
};

const PlaylistSelectionPage = () => {
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortKey, setSortKey] = useState<PlaylistSortKey>("tracks");
  const [sortOrder, setSortOrder] = useState<PlaylistSortOrder>("descending");
  const [layout, setLayout] = useState<PlaylistLayout>("card");
  const [isLayoutDropdownOpen, setIsLayoutDropdownOpen] = useState(false);
  const { data: playlists, isLoading, isLoadingError } = useListPlaylists();
  const router = useRouter();

  const SortIcon = sortOrder === "ascending" ? ArrowUp : ArrowDown;

  const searchedPlaylists = useMemo(() => {
    if (!playlists) {
      return [];
    }
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return playlists.filter((p) => p.name.toLowerCase().includes(normalizedQuery));
  }, [playlists, searchQuery]);

  const sortedPlaylists = useMemo(
    () =>
      [...searchedPlaylists].sort((a, b) => {
        let comparison = 0;
        if (sortKey === "alphabetical") {
          comparison = a.name.localeCompare(b.name, undefined, { numeric: true });
        } else if (sortKey === "tracks") {
          comparison = a.tracks.total - b.tracks.total;
        }
        return sortOrder === "descending" ? -comparison : comparison;
      }),
    [searchedPlaylists, sortKey, sortOrder]
  );

  const toggleSortOrder = useCallback(
    () => setSortOrder((prev) => (prev === "ascending" ? "descending" : "ascending")),
    []
  );

  const switchSortKey = (newSortKey: PlaylistSortKey) => {
    setSortKey(newSortKey);
    setSortOrder(SORT_CONFIG[newSortKey].startOrder);
  };

  if (isLoadingError) {
    return <ErrorState message="Failed to Load Playlists" />;
  }

  return (
    <Page className="h-full pt-2">
      <h1 className="text-center">Select a Playlist</h1>
      <div className="flex items-center justify-between gap-3">
        <Input
          className="flex-1"
          icon={Search}
          type="search"
          placeholder="Search for a playlist"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <Dropdown
          align="right"
          className="shrink-0"
          open={isLayoutDropdownOpen}
          setOpen={setIsLayoutDropdownOpen}
          trigger={
            <button
              type="button"
              className="border-card-border bg-card text-muted hover:border-muted hover:text-foreground flex h-10 cursor-pointer items-center gap-2 rounded-md border-2 px-3 text-sm font-medium transition active:scale-[98%]"
              aria-expanded={isLayoutDropdownOpen}
              onClick={() => setIsLayoutDropdownOpen((prev) => !prev)}
            >
              <span className="xs:not-sr-only sr-only">{SORT_CONFIG[sortKey].label}</span>
              <List className="size-5 shrink-0" />
            </button>
          }
        >
          <DropdownMenu>
            <DropdownMenuSection label="Sort by" />
            {SORT_KEYS.map((option) => {
              const isSelected = option === sortKey;
              return (
                <DropdownMenuButton
                  key={option}
                  onClick={isSelected ? toggleSortOrder : () => switchSortKey(option)}
                  tone={isSelected ? "active" : "default"}
                  className="justify-between"
                >
                  {SORT_CONFIG[option].label}
                  {isSelected && <SortIcon />}
                </DropdownMenuButton>
              );
            })}
            <DropdownMenuDivider />
            <DropdownMenuSection label="View as" />
            <div className="bg-background grid auto-cols-fr grid-flow-col gap-1 rounded-md p-1">
              {LAYOUTS.map((option) => {
                const Icon = LAYOUT_CONFIG[option].icon;
                const isSelected = option === layout;
                return (
                  <button
                    type="button"
                    key={option}
                    aria-label={LAYOUT_CONFIG[option].label}
                    aria-pressed={isSelected}
                    className={cn(
                      "text-muted hover:bg-card hover:text-foreground flex cursor-pointer justify-center rounded-sm p-1.5 transition-colors",
                      isSelected && "text-accent bg-card hover:text-accent"
                    )}
                    onClick={() => setLayout(option)}
                  >
                    <Icon className="size-5" />
                  </button>
                );
              })}
            </div>
          </DropdownMenu>
        </Dropdown>
      </div>
      <PlaylistResults
        isLoading={isLoading}
        playlists={sortedPlaylists}
        layout={layout}
        onSelect={(playlistId) => router.push(`/playlists/${playlistId}/swipe`)}
      />
    </Page>
  );
};

export default PlaylistSelectionPage;
