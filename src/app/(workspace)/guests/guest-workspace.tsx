"use client";

import { GuestSide, PipelineStatus, RsvpStatus } from "@prisma/client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import {
  excludeContactAction,
  excludeGuestAction,
  joinPeopleAction,
  setPersonPipelineAction,
  addPeopleToNamedListAction,
  setPeopleListAction,
  setPersonSeatsAction,
  togglePersonTagAction,
  triageContactAction,
  bulkTriageAction,
  undoPeopleAction,
} from "@/app/(workspace)/guests/actions";
import {
  AddContactForm,
  type AddedContactList,
} from "@/app/(workspace)/guests/add-contact-form";
import { PersonDrawer } from "@/app/(workspace)/guests/person-drawer";
import { SendWhatsAppSheet } from "@/app/(workspace)/guests/send-whatsapp";
import {
  PersonInviteToggles,
  PersonListBadge,
  PersonRowDismiss,
  PersonRowGroupControls,
  PersonTagCapsules,
} from "@/app/(workspace)/guests/person-row-labels";
import type {
  NamedPeopleList,
  OwnerCounts,
  PeopleCounts,
  PersonRow,
} from "@/app/(workspace)/guests/types";
import { SwipeRow } from "@/components/swipe-row";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useIsMobile, usePrefersReducedMotion } from "@/lib/media";
import {
  inviteSideFromContext,
  isListTag,
  listOwnerToQuery,
  listsOnPerson,
  personOnImport,
  setListTag,
  toggleTag,
  type ListOwnerFilter,
  type QuickTag,
} from "@/lib/contacts/import-label";
import { personRowToneClass } from "@/lib/people/labels";
import {
  coupleRsvpLabel,
  rsvpFilterToQuery,
  rsvpInviteSummary,
  RSVP_FILTER_TABS,
  type RsvpCounts,
  type RsvpFilter,
} from "@/lib/people/rsvp";
import {
  PEOPLE_FILTERS,
  peopleFilterLabel,
  sideLabel,
  sideToQuery,
  type AssignableSide,
  type SideFilter,
} from "@/lib/people/sides";
import { displayPhone } from "@/lib/pipeline";
import { cn } from "@/lib/utils";

type UndoSnapshot = {
  contactId: string;
  previousStatus: PipelineStatus;
  createdGuestId: string | null;
  person: PersonRow;
  from: PeopleTab;
  to: PeopleTab;
};

type DragPayload = { kind: "contact" | "guest"; id: string };

type PeopleTab = "unassigned" | "invite" | "maybe" | "trash";

let searchDraft: string | null = null;

function personMatchesSearch(person: PersonRow, needle: string): boolean {
  if (!needle) {
    return true;
  }
  const haystack = [
    person.displayName,
    person.organization ?? "",
    person.note ?? "",
    ...person.emails,
    ...person.phonesE164,
    ...person.phonesOriginal,
    ...person.heuristicTags,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle.toLowerCase());
}

const EMPTY_DELTA: Record<PeopleTab, number> = {
  unassigned: 0,
  invite: 0,
  maybe: 0,
  trash: 0,
};

function isPeopleTab(filter: SideFilter): filter is PeopleTab {
  return (
    filter === "unassigned" ||
    filter === "invite" ||
    filter === "maybe" ||
    filter === "trash"
  );
}

function sideHref(
  pathname: string,
  searchParams: URLSearchParams,
  filter: SideFilter,
): string {
  const params = new URLSearchParams(searchParams.toString());
  const query = sideToQuery(filter);
  if (query) {
    params.set("side", query);
  } else {
    params.delete("side");
  }
  params.delete("status");
  params.delete("rsvp");
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

function listHref(
  pathname: string,
  searchParams: URLSearchParams,
  owner: ListOwnerFilter,
): string {
  const params = new URLSearchParams(searchParams.toString());
  const query = listOwnerToQuery(owner);
  if (query) {
    params.set("list", query);
  } else {
    params.delete("list");
  }
  params.delete("import");
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

function namedListHref(
  pathname: string,
  searchParams: URLSearchParams,
  importId: string,
): string {
  const params = new URLSearchParams(searchParams.toString());
  params.delete("list");
  params.set("import", importId);
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

function rsvpHref(
  pathname: string,
  searchParams: URLSearchParams,
  filter: RsvpFilter,
): string {
  const params = new URLSearchParams(searchParams.toString());
  const query = rsvpFilterToQuery(filter);
  if (query) {
    params.set("rsvp", query);
  } else {
    params.delete("rsvp");
  }
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

function peopleSeatAria(people: number, seats: number): string {
  const peopleLabel = people === 1 ? "person" : "people";
  const seatLabel = seats === 1 ? "seat" : "seats";
  return `${people} ${peopleLabel}, ${seats} ${seatLabel}`;
}

function PeopleSeatCount({
  people,
  seats,
}: {
  people: number;
  seats?: number;
}) {
  if (seats == null || seats === 0) {
    return <span className="tabular-nums text-oxide">{people}</span>;
  }
  return (
    <span
      className="tabular-nums text-oxide"
      aria-label={peopleSeatAria(people, seats)}
    >
      {people}
      {` · ${seats}`}
    </span>
  );
}

function seatsPhrase(n: number): string {
  return `${n} ${n === 1 ? "seat" : "seats"}`;
}

function groupFrameShadow(first: boolean, last: boolean): string {
  if (first) {
    return "shadow-[inset_0_1px_0_rgb(225_29_90/0.35),inset_1px_0_0_rgb(225_29_90/0.35),inset_-1px_0_0_rgb(225_29_90/0.35)]";
  }
  if (last) {
    return "shadow-[inset_0_-1px_0_rgb(225_29_90/0.35),inset_1px_0_0_rgb(225_29_90/0.35),inset_-1px_0_0_rgb(225_29_90/0.35)]";
  }
  return "shadow-[inset_1px_0_0_rgb(225_29_90/0.35),inset_-1px_0_0_rgb(225_29_90/0.35)]";
}

function personHasPhone(person: PersonRow): boolean {
  return Boolean(person.phonesE164[0] ?? person.phonesOriginal[0]);
}

function clusterHouseholds(rows: PersonRow[]): PersonRow[] {
  const seen = new Set<string>();
  const clustered: PersonRow[] = [];
  for (const row of rows) {
    if (!row.householdId) {
      clustered.push(row);
      continue;
    }
    if (seen.has(row.householdId)) {
      continue;
    }
    seen.add(row.householdId);
    for (const member of rows) {
      if (member.householdId === row.householdId) {
        clustered.push(member);
      }
    }
  }
  return clustered;
}

function exportHref(searchParams: URLSearchParams): string {
  const params = new URLSearchParams();
  const side = searchParams.get("side");
  const list = searchParams.get("list");
  const query = searchParams.get("q");
  const importId = searchParams.get("import");
  const rsvp = searchParams.get("rsvp");
  if (side) {
    params.set("side", side);
  }
  if (list) {
    params.set("list", list);
  }
  if (query) {
    params.set("q", query);
  }
  if (importId) {
    params.set("import", importId);
  }
  if (rsvp) {
    params.set("rsvp", rsvp);
  }
  const qs = params.toString();
  return qs ? `/guests/export?${qs}` : "/guests/export";
}

function filterLabel(
  filter: SideFilter,
  partnerAName: string,
  partnerBName: string,
): string {
  switch (filter) {
    case "unassigned":
    case "invite":
    case "maybe":
    case "trash":
      return peopleFilterLabel(filter);
    case "partner_a":
      return partnerAName;
    case "partner_b":
      return partnerBName;
    case "together":
      return "Together";
  }
}

function rsvpChipClass(status: RsvpStatus): string {
  switch (status) {
    case RsvpStatus.ATTENDING:
      return "bg-success/15 text-success";
    case RsvpStatus.DECLINED:
      return "bg-danger/15 text-danger";
    case RsvpStatus.PENDING:
      return "bg-secondary text-ink-muted";
    case RsvpStatus.NOT_SENT:
      return "bg-transparent text-ink-muted ring-1 ring-inset ring-rule";
    case RsvpStatus.MAYBE:
      return "bg-[#F5E6C8] text-[#7A5A12]";
  }
}

const REVIEW_ROW_HEIGHT = 88;
const GUEST_ROW_HEIGHT = 88;
const OVERSCAN = 10;
const VIRTUALIZE_AFTER = 50;
const SSR_VIEWPORT_HEIGHT = 800;

let peopleScrollY = 0;
let peopleListTop = 0;
// Server actions that revalidate this page scroll to the top. Hold the
// position until the refreshed list arrives.
let scrollHoldY: number | null = null;
let scrollHoldToken = 0;

function holdPageScroll(): number {
  const y = readScrollY();
  scrollHoldY = y;
  peopleScrollY = y;
  const token = ++scrollHoldToken;
  window.setTimeout(() => {
    if (scrollHoldToken === token) {
      scrollHoldY = null;
    }
  }, 2500);
  return token;
}

function pinHeldScroll() {
  if (scrollHoldY == null) {
    return;
  }
  const max = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  );
  const target = Math.min(scrollHoldY, max);
  if (Math.abs(readScrollY() - target) <= 1) {
    scrollHoldY = target;
    return;
  }
  window.scrollTo(0, target);
}

function releasePageScroll(token: number) {
  if (scrollHoldToken !== token) {
    return;
  }
  pinHeldScroll();
  scrollHoldY = null;
}

function blurActiveField() {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body) {
    active.blur();
  }
}

function readScrollY(): number {
  if (typeof window === "undefined") {
    return 0;
  }
  return window.scrollY || document.documentElement.scrollTop || 0;
}

function visibleRowCount(viewportHeight: number, rowHeight: number): number {
  return Math.ceil(viewportHeight / rowHeight) + OVERSCAN * 2;
}

function sliceFromScroll(
  count: number,
  scrollY: number,
  listTop: number,
  viewportHeight: number,
  rowHeight: number,
): { start: number; end: number } {
  const scrolled = Math.max(0, scrollY - listTop);
  const start = Math.max(0, Math.floor(scrolled / rowHeight) - OVERSCAN);
  return {
    start,
    end: Math.min(
      count,
      start + visibleRowCount(viewportHeight, rowHeight),
    ),
  };
}

function useWindowVirtualSlice(
  count: number,
  listKey: string,
  rowHeight: number,
) {
  const originRef = useRef<HTMLLIElement>(null);
  const listKeyRef = useRef(listKey);
  const enabled = count > VIRTUALIZE_AFTER;
  const [slice, setSlice] = useState(() =>
    sliceFromScroll(count, 0, 0, SSR_VIEWPORT_HEIGHT, rowHeight),
  );

  if (listKeyRef.current !== listKey) {
    listKeyRef.current = listKey;
    peopleScrollY = 0;
    peopleListTop = 0;
    setSlice(sliceFromScroll(count, 0, 0, SSR_VIEWPORT_HEIGHT, rowHeight));
  }

  useLayoutEffect(() => {
    if (!enabled) {
      return;
    }
    const origin = originRef.current;
    if (origin && peopleListTop === 0) {
      peopleListTop = origin.getBoundingClientRect().top + readScrollY();
    }
    const y = scrollHoldY ?? (peopleScrollY || readScrollY());
    const next = sliceFromScroll(
      count,
      y,
      peopleListTop,
      window.innerHeight,
      rowHeight,
    );
    setSlice((prev) =>
      prev.start === next.start && prev.end === next.end ? prev : next,
    );
    const restoreY = scrollHoldY ?? peopleScrollY;
    if (restoreY > 0 && Math.abs(readScrollY() - restoreY) > 1) {
      window.scrollTo(0, restoreY);
      requestAnimationFrame(() => window.scrollTo(0, restoreY));
    }
  }, [count, enabled, listKey, rowHeight]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    function update() {
      if (scrollHoldY != null) {
        pinHeldScroll();
      }
      const y = scrollHoldY ?? readScrollY();
      if (scrollHoldY == null) {
        peopleScrollY = y;
      }
      const origin = originRef.current;
      if (origin && peopleListTop === 0) {
        peopleListTop = origin.getBoundingClientRect().top + y;
      }
      const next = sliceFromScroll(
        count,
        y,
        peopleListTop,
        window.innerHeight,
        rowHeight,
      );
      setSlice((prev) =>
        prev.start === next.start && prev.end === next.end ? prev : next,
      );
    }

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [count, enabled, listKey, rowHeight]);

  return {
    originRef,
    start: enabled ? slice.start : 0,
    end: enabled ? Math.min(slice.end, count) : count,
    paddingTop: enabled ? slice.start * rowHeight : 0,
    paddingBottom: enabled
      ? Math.max(0, count - Math.min(slice.end, count)) * rowHeight
      : 0,
    virtualized: enabled,
  };
}

export function GuestWorkspace({
  people,
  sideFilter,
  rsvpFilter,
  rsvpCounts,
  listOwner,
  namedLists,
  activeImportId,
  query,
  selectedId,
  counts,
  ownerCounts,
  partnerAName,
  partnerBName,
  addedCount = 0,
  fromImport = false,
  whatsappTemplate,
  whatsappConfigured,
}: {
  people: PersonRow[];
  sideFilter: SideFilter;
  rsvpFilter: RsvpFilter;
  rsvpCounts: RsvpCounts;
  listOwner: ListOwnerFilter;
  namedLists: NamedPeopleList[];
  activeImportId: string | null;
  query: string;
  selectedId: string | null;
  counts: PeopleCounts;
  ownerCounts: OwnerCounts;
  partnerAName: string;
  partnerBName: string;
  addedCount?: number;
  fromImport?: boolean;
  whatsappTemplate: string;
  whatsappConfigured: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const pendingRef = useRef(false);
  const scrollHoldTokenRef = useRef(0);
  const [busy, setBusy] = useState(false);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [searchValue, setSearchValue] = useState(() => searchDraft ?? query);
  const [cursorId, setCursorId] = useState<string | null>(null);
  const [undo, setUndo] = useState<UndoSnapshot | null>(null);
  const [redo, setRedo] = useState<UndoSnapshot | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [countDelta, setCountDelta] = useState(EMPTY_DELTA);
  const [tagOverrides, setTagOverrides] = useState<Record<string, string[]>>(
    {},
  );
  const [sideOverrides, setSideOverrides] = useState<
    Record<string, GuestSide>
  >({});
  const [pipelineOverrides, setPipelineOverrides] = useState<
    Record<string, PipelineStatus>
  >({});
  const [addingContact, setAddingContact] = useState(false);
  const [sendingWhatsApp, setSendingWhatsApp] = useState(false);
  const isMobile = useIsMobile();
  const prefersReducedMotion = usePrefersReducedMotion();
  const swipeEnabled = isMobile && !prefersReducedMotion;

  useEffect(() => {
    function onScroll() {
      pinHeldScroll();
    }
    window.addEventListener("scroll", onScroll, { capture: true });
    return () => window.removeEventListener("scroll", onScroll, { capture: true });
  }, []);

  useEffect(() => {
    const token = scrollHoldTokenRef.current;
    if (scrollHoldY == null || token === 0) {
      return;
    }
    pinHeldScroll();
    const timer = window.setTimeout(() => releasePageScroll(token), 500);
    return () => window.clearTimeout(timer);
  }, [people]);

  const namedListIds = useMemo(
    () => new Set(namedLists.map((list) => list.id)),
    [namedLists],
  );

  const rows = useMemo(() => {
    const needle = searchValue.trim();
    const filtered = people.filter((row) => {
      if (hiddenIds.includes(row.id)) {
        return false;
      }
      return personMatchesSearch(row, needle);
    });
    return clusterHouseholds(filtered);
  }, [hiddenIds, people, searchValue]);
  const showRowGroup = sideFilter === "invite" || sideFilter === "maybe";
  const rowHeight = showRowGroup ? GUEST_ROW_HEIGHT : REVIEW_ROW_HEIGHT;
  const virtual = useWindowVirtualSlice(
    rows.length,
    `${sideFilter}:${listOwner}:${activeImportId ?? ""}:${rsvpFilter}:${query}`,
    rowHeight,
  );
  const visibleRows = rows.slice(virtual.start, virtual.end);
  const selectedRow =
    rows.find((row) => row.id === (selectedId ?? cursorId)) ??
    rows[0] ??
    null;
  const isUnassigned = sideFilter === "unassigned";
  const showBulk = rows.length > 0;
  const allSelected =
    rows.length > 0 && rows.every((row) => selectedIds.includes(row.id));

  useEffect(() => {
    setHiddenIds([]);
    setSelectedIds([]);
    setCountDelta(EMPTY_DELTA);
  }, [sideFilter, listOwner]);

  function currentList(): PeopleTab {
    return isPeopleTab(sideFilter) ? sideFilter : "unassigned";
  }

  function bumpCounts(from: PeopleTab, to: PeopleTab, n = 1) {
    if (from === to || n === 0) {
      return;
    }
    setCountDelta((delta) => ({
      ...delta,
      [from]: delta[from] - n,
      [to]: delta[to] + n,
    }));
  }

  function displayCount(tab: PeopleTab): number {
    return Math.max(0, counts[tab] + countDelta[tab]);
  }

  function tabSeats(tab: PeopleTab): number | undefined {
    if (tab === "unassigned") {
      return undefined;
    }
    if (tab === "invite") {
      return counts.invitedSeats;
    }
    if (tab === "maybe") {
      return counts.maybeSeats;
    }
    return counts.trashSeats;
  }

  const showSeatCounts = sideFilter !== "unassigned";

  const replaceParams = useCallback(
    (mutate: (params: URLSearchParams) => void) => {
      const params = new URLSearchParams(searchParams.toString());
      mutate(params);
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname, router, searchParams],
  );

  const openDrawer = useCallback(
    (id: string) => {
      setCursorId(id);
      replaceParams((params) => {
        params.set("person", id);
      });
    },
    [replaceParams],
  );

  const closeDrawer = useCallback(() => {
    replaceParams((params) => {
      params.delete("person");
    });
  }, [replaceParams]);

  function defaultAddList(): AddedContactList | null {
    if (
      activeImportId &&
      namedLists.some((list) => list.id === activeImportId)
    ) {
      return { kind: "named", importId: activeImportId };
    }
    if (listOwner === "partner_a") {
      return { kind: "side", side: GuestSide.PARTNER_A };
    }
    if (listOwner === "partner_b") {
      return { kind: "side", side: GuestSide.PARTNER_B };
    }
    if (listOwner === "shared") {
      return { kind: "side", side: GuestSide.SHARED };
    }
    return null;
  }

  function onContactCreated(contactId: string, list: AddedContactList) {
    setAddingContact(false);
    setStatusMessage("Added to Review.");
    replaceParams((params) => {
      params.delete("side");
      params.delete("status");
      params.delete("rsvp");
      params.delete("q");
      if (list.kind === "named") {
        params.delete("list");
        params.set("import", list.importId);
      } else {
        params.delete("import");
        params.set(
          "list",
          list.side === GuestSide.PARTNER_A
            ? "partner_a"
            : list.side === GuestSide.PARTNER_B
              ? "partner_b"
              : "shared",
        );
      }
      params.set("person", contactId);
    });
    router.refresh();
  }

  const exclude = useCallback(
    async (person: PersonRow) => {
      if (pendingRef.current) {
        return;
      }
      pendingRef.current = true;
      setBusy(true);
      try {
        if (person.kind === "contact" && person.contactId) {
          const result = await excludeContactAction(person.contactId);
          if (!result.ok) {
            setStatusMessage(result.message);
            return;
          }
          setRedo(null);
          setUndo({
            contactId: person.contactId,
            previousStatus: result.previousStatus ?? PipelineStatus.INBOX,
            createdGuestId: result.createdGuestId ?? null,
            person,
            from: currentList(),
            to: "trash",
          });
          if (currentList() !== "trash") {
            hideRow(person.id);
          }
        } else if (person.guestId) {
          const result = await excludeGuestAction(person.guestId);
          if (!result.ok) {
            setStatusMessage(result.message);
            return;
          }
          if (currentList() !== "trash") {
            hideRow(person.id);
          }
        }
        bumpCounts(currentList(), "trash");
        setStatusMessage(`${person.displayName} · Trash`);
      } finally {
        pendingRef.current = false;
        setBusy(false);
      }
    },
    [sideFilter],
  );

  const undoLast = useCallback(async () => {
    if (!undo || pendingRef.current) {
      return;
    }
    pendingRef.current = true;
    setBusy(true);
    try {
      const result = await undoPeopleAction({
        contactId: undo.contactId,
        previousStatus: undo.previousStatus,
        createdGuestId: undo.createdGuestId,
      });
      if (!result.ok) {
        setStatusMessage(result.message);
        return;
      }
      setHiddenIds((current) => current.filter((id) => id !== undo.person.id));
      bumpCounts(undo.to, undo.from);
      setRedo(undo);
      setUndo(null);
      setStatusMessage(`Restored ${undo.person.displayName}`);
      router.refresh();
    } finally {
      pendingRef.current = false;
      setBusy(false);
    }
  }, [router, undo]);

  function onDragStart(event: DragEvent, person: PersonRow) {
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest("button, input, a, label, textarea")
    ) {
      event.preventDefault();
      return;
    }
    const payload: DragPayload = { kind: person.kind, id: person.id };
    event.dataTransfer.setData("application/json", JSON.stringify(payload));
    event.dataTransfer.effectAllowed = "move";
  }

  async function onDropTarget(
    event: DragEvent,
    target: "INVITE" | "MAYBE" | "EXCLUDE",
  ) {
    event.preventDefault();
    const raw = event.dataTransfer.getData("application/json");
    if (!raw) {
      return;
    }
    let payload: DragPayload;
    try {
      payload = JSON.parse(raw) as DragPayload;
    } catch {
      return;
    }
    const person = rows.find((row) => row.id === payload.id);
    if (!person) {
      return;
    }
    if (target === "EXCLUDE") {
      await exclude(person);
      return;
    }
    await onSetPipeline(person, target);
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (typing) {
        return;
      }
      if (event.key === "j" || event.key === "ArrowDown") {
        event.preventDefault();
        setCursorId((current) => {
          const index = rows.findIndex(
            (row) => row.id === (current ?? selectedRow?.id),
          );
          return rows[Math.min(index + 1, rows.length - 1)]?.id ?? current;
        });
        return;
      }
      if (event.key === "k" || event.key === "ArrowUp") {
        event.preventDefault();
        setCursorId((current) => {
          const index = rows.findIndex(
            (row) => row.id === (current ?? selectedRow?.id),
          );
          return rows[Math.max(index - 1, 0)]?.id ?? current;
        });
        return;
      }
      if (event.key === "Enter" && selectedRow) {
        event.preventDefault();
        openDrawer(selectedRow.id);
        return;
      }
      if (event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          void redoLast();
        } else {
          void undoLast();
        }
        return;
      }
      if (!selectedRow) {
        return;
      }
      if (event.key === "1") {
        event.preventDefault();
        void onSetPipeline(selectedRow, "INVITE");
      } else if (event.key === "2") {
        event.preventDefault();
        void onSetPipeline(selectedRow, "MAYBE");
      } else if (event.key === "3") {
        event.preventDefault();
        void exclude(selectedRow);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [exclude, openDrawer, rows, selectedRow, undoLast]);

  useEffect(() => {
    if (searchDraft === null) {
      setSearchValue(query);
    }
  }, [query]);

  useEffect(() => {
    if (searchDraft === null) {
      return;
    }
    const el = searchRef.current;
    if (!el) {
      return;
    }
    el.focus();
    const end = el.value.length;
    el.setSelectionRange(end, end);
  }, []);

  function onSearchChange(value: string) {
    searchDraft = value;
    setSearchValue(value);
  }

  function flushSearch() {
    const next = searchValue.trim();
    searchDraft = null;
    if (next === query) {
      return;
    }
    replaceParams((params) => {
      if (next) {
        params.set("q", next);
      } else {
        params.delete("q");
      }
    });
  }

  function hideRow(id: string) {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body) {
      active.blur();
    }
    peopleScrollY = readScrollY();
    setHiddenIds((current) =>
      current.includes(id) ? current : [...current, id],
    );
  }

  useEffect(() => {
    if (!cursorId || !virtual.virtualized || !virtual.originRef.current) {
      return;
    }
    const index = rows.findIndex((row) => row.id === cursorId);
    if (index < 0) {
      return;
    }
    const originTop =
      virtual.originRef.current.getBoundingClientRect().top + window.scrollY;
    const rowTop = originTop + index * rowHeight;
    const rowBottom = rowTop + rowHeight;
    const viewTop = window.scrollY;
    const viewBottom = viewTop + window.innerHeight - 120;
    if (rowTop < viewTop + 72) {
      window.scrollTo({ top: Math.max(0, rowTop - 72) });
    } else if (rowBottom > viewBottom) {
      window.scrollTo({ top: rowBottom - window.innerHeight + 120 });
    }
  }, [cursorId, rowHeight, rows, virtual.originRef, virtual.virtualized]);

  const activeNamed =
    namedLists.find((list) => list.id === activeImportId) ?? null;
  const ownerLabel = activeNamed
    ? activeNamed.nickname
    : listOwner === "partner_a"
      ? partnerAName
      : listOwner === "partner_b"
        ? partnerBName
        : listOwner === "shared"
          ? "Both"
          : null;
  const fromNames = searchParams.get("from") === "names";
  const namesAddedRaw = Number.parseInt(searchParams.get("added") ?? "", 10);
  const namesAdded = Number.isFinite(namesAddedRaw) ? namesAddedRaw : 0;
  const emptyHeadline = query
    ? hiddenIds.length > 0
      ? "Moved off this list"
      : "No one matches"
    : rsvpFilter !== "all"
      ? "No one in this RSVP state"
      : ownerLabel
        ? `No one on ${ownerLabel}’s list`
        : "No one on this list";
  const emptyBody = query
    ? hiddenIds.length > 0
      ? "They're on Invite, Maybe, or Trash. Clear search to keep reviewing."
      : "Clear search to see everyone on this list."
    : rsvpFilter !== "all"
      ? "Choose All to see everyone on Invite."
      : ownerLabel
        ? isUnassigned
          ? `Import into ${ownerLabel}. All is only people with no list yet.`
          : `Import into ${ownerLabel}, or choose All to see everyone.`
        : isUnassigned
          ? `Whoever stays here has no list yet. Swipe Invite or Maybe, or send them to ${partnerAName}, ${partnerBName}, or Both.`
          : sideFilter === "trash"
            ? "People you send to Trash land here."
            : "Invite or Maybe from Review sends people here.";

  async function runBulk(next: "INVITE" | "MAYBE" | "EXCLUDE") {
    const selected = rows.filter((row) => selectedIds.includes(row.id));
    if (selected.length === 0) {
      setStatusMessage("Select people on the list first.");
      return;
    }
    const contactIds = selected
      .filter((row) => row.kind === "contact" && row.contactId)
      .map((row) => row.contactId as string);
    const guestIds = selected
      .filter((row) => row.kind === "guest" && row.guestId)
      .map((row) => row.guestId as string);
    const result = await bulkTriageAction({ contactIds, guestIds, next });
    if (!result.ok) {
      setStatusMessage(result.message);
      return;
    }
    const to =
      next === "MAYBE" ? "maybe" : next === "EXCLUDE" ? "trash" : "invite";
    bumpCounts(currentList(), to, selected.length);
    setHiddenIds((current) => [...current, ...selected.map((row) => row.id)]);
    setSelectedIds([]);
    setStatusMessage(
      next === "EXCLUDE"
        ? `Moved ${selected.length} to Trash`
        : next === "MAYBE"
          ? `Moved ${selected.length} to Maybe`
          : `Moved ${selected.length} to Invite`,
    );
  }

  async function runBulkList(side: AssignableSide) {
    const selected = rows.filter((row) => selectedIds.includes(row.id));
    if (selected.length === 0) {
      setStatusMessage("Select people on the list first.");
      return;
    }
    const contactIds = selected
      .filter((row) => row.contactId)
      .map((row) => row.contactId)
      .filter((id): id is string => Boolean(id));
    const guestIds = selected
      .filter((row) => row.guestId)
      .map((row) => row.guestId)
      .filter((id): id is string => Boolean(id));
    const result = await setPeopleListAction({ contactIds, guestIds, side });
    if (!result.ok) {
      setStatusMessage(result.message);
      return;
    }
    setTagOverrides((current) => {
      const next = { ...current };
      for (const person of selected) {
        next[person.id] = setListTag(tagsOf(person), side);
      }
      return next;
    });
    setSideOverrides((current) => {
      const next = { ...current };
      for (const person of selected) {
        next[person.id] = side;
      }
      return next;
    });
    const staysOnFilter =
      (listOwner === "all" && !isUnassigned) ||
      (listOwner === "partner_a" && side === GuestSide.PARTNER_A) ||
      (listOwner === "partner_b" && side === GuestSide.PARTNER_B) ||
      (listOwner === "shared" && side === GuestSide.SHARED);
    if (!staysOnFilter) {
      setHiddenIds((current) => [...current, ...selected.map((row) => row.id)]);
    }
    setSelectedIds([]);
    setStatusMessage(
      `Moved ${selected.length} to ${sideLabel(side, partnerAName, partnerBName)}`,
    );
  }

  async function runBulkNamed(importId: string, nickname: string) {
    const selected = rows.filter((row) => selectedIds.includes(row.id));
    if (selected.length === 0) {
      setStatusMessage("Select people on the list first.");
      return;
    }
    const contactIds = selected
      .filter((row) => row.contactId)
      .map((row) => row.contactId)
      .filter((id): id is string => Boolean(id));
    const guestIds = selected
      .filter((row) => row.guestId)
      .map((row) => row.guestId)
      .filter((id): id is string => Boolean(id));
    const result = await addPeopleToNamedListAction({
      contactIds,
      guestIds,
      importId,
    });
    if (!result.ok) {
      setStatusMessage(result.message);
      return;
    }
    setTagOverrides((current) => {
      const next = { ...current };
      const tag = `import:${importId}`;
      for (const person of selected) {
        const tags = tagsOf(person);
        next[person.id] = tags.includes(tag) ? tags : [...tags, tag];
      }
      return next;
    });
    setSelectedIds([]);
    setStatusMessage(
      selected.length === 1
        ? `Added 1 person to ${nickname}.`
        : `Added ${selected.length} people to ${nickname}.`,
    );
    router.refresh();
  }

  function tagsOf(person: PersonRow): string[] {
    return tagOverrides[person.id] ?? person.heuristicTags;
  }

  function sideOf(person: PersonRow): GuestSide | null {
    return sideOverrides[person.id] ?? person.side;
  }

  function pipelineOf(person: PersonRow): PipelineStatus {
    return pipelineOverrides[person.id] ?? person.pipelineStatus;
  }

  async function onToggleTag(person: PersonRow, tag: QuickTag) {
    if (!person.contactId) {
      return;
    }
    const previous = tagsOf(person);
    const next = toggleTag(previous, tag);
    setTagOverrides((current) => ({ ...current, [person.id]: next }));
    const result = await togglePersonTagAction(person.contactId, tag);
    if (!result.ok) {
      setTagOverrides((current) => ({ ...current, [person.id]: previous }));
      setStatusMessage(result.message);
    }
  }

  async function onSetPipeline(person: PersonRow, next: "INVITE" | "MAYBE") {
    const previous = pipelineOf(person);
    const status =
      next === "MAYBE" ? PipelineStatus.MAYBE : PipelineStatus.INVITE;
    const to = next === "MAYBE" ? "maybe" : "invite";
    const from = currentList();
    const leaving = from !== to;
    setPipelineOverrides((current) => ({ ...current, [person.id]: status }));
    if (leaving) {
      hideRow(person.id);
      bumpCounts(from, to);
    }
    const result = person.guestId
      ? await setPersonPipelineAction(person.guestId, next)
      : person.contactId
        ? await triageContactAction(
            person.contactId,
            next,
            inviteSideFromContext(listOwner, tagsOf(person)),
          )
        : { ok: false as const, message: "Could not update this person." };
    if (!result.ok) {
      setPipelineOverrides((current) => ({
        ...current,
        [person.id]: previous,
      }));
      if (leaving) {
        setHiddenIds((current) => current.filter((id) => id !== person.id));
        bumpCounts(to, from);
      }
      setStatusMessage(result.message);
      return;
    }
    if (person.contactId && result.previousStatus) {
      setRedo(null);
      setUndo({
        contactId: person.contactId,
        previousStatus: result.previousStatus,
        createdGuestId: result.createdGuestId ?? null,
        person,
        from,
        to,
      });
    }
    setStatusMessage(
      `${person.displayName} · ${next === "MAYBE" ? "Maybe" : "Invite"}`,
    );
  }

  async function redoLast() {
    if (!redo || pendingRef.current) {
      return;
    }
    const snapshot = redo;
    if (snapshot.to === "trash") {
      await exclude(snapshot.person);
      return;
    }
    if (snapshot.to === "invite" || snapshot.to === "maybe") {
      await onSetPipeline(
        snapshot.person,
        snapshot.to === "maybe" ? "MAYBE" : "INVITE",
      );
    }
  }

  async function joinPerson(person: PersonRow, otherGuestId: string) {
    if (!person.guestId) {
      return;
    }
    scrollHoldTokenRef.current = holdPageScroll();
    blurActiveField();
    pinHeldScroll();
    setBusy(true);
    try {
      const result = await joinPeopleAction({
        guestId: person.guestId,
        otherGuestId,
      });
      if (!result.ok) {
        releasePageScroll(scrollHoldTokenRef.current);
        setStatusMessage(result.message);
        return;
      }
      const other = people.find((row) => row.guestId === otherGuestId);
      setStatusMessage(
        `Grouped ${person.displayName} with ${other?.displayName ?? "this person"}`,
      );
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function setSeats(person: PersonRow, allocatedSeats: number) {
    if (!person.guestId) {
      return;
    }
    scrollHoldTokenRef.current = holdPageScroll();
    blurActiveField();
    pinHeldScroll();
    setBusy(true);
    try {
      const result = await setPersonSeatsAction({
        guestId: person.guestId,
        allocatedSeats,
      });
      if (!result.ok) {
        releasePageScroll(scrollHoldTokenRef.current);
        setStatusMessage(result.message);
        return;
      }
      setStatusMessage(
        `${person.displayName} · ${allocatedSeats} ${allocatedSeats === 1 ? "seat" : "seats"}`,
      );
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const drawerPerson =
    people.find((row) => row.id === selectedId) ??
    (selectedId ? rows.find((row) => row.id === selectedId) : null) ??
    null;

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full max-w-sm">
          <Label htmlFor={searchId}>Search</Label>
          <Input
            ref={searchRef}
            id={searchId}
            name="q"
            value={searchValue}
            onChange={(event) => onSearchChange(event.target.value)}
            onBlur={flushSearch}
            autoComplete="off"
            spellCheck={false}
            className="mt-2"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm tabular-nums text-ink-muted">
            {searchValue.trim() || (sideFilter === "invite" && rsvpFilter !== "all")
              ? `${rows.length} shown`
              : currentList() === "unassigned"
                ? `${displayCount("unassigned")} to review`
                : currentList() === "invite"
                  ? rsvpInviteSummary({
                      attending: counts.attendingHeadcount,
                      invited: counts.invitedSeats,
                      hall: counts.venueCapacity,
                    })
                  : currentList() === "maybe"
                    ? `${displayCount("maybe")} on Maybe · ${seatsPhrase(counts.maybeSeats)}`
                    : counts.trashSeats > 0
                      ? `${displayCount("trash")} in Trash · ${seatsPhrase(counts.trashSeats)}`
                      : `${displayCount("trash")} in Trash`}
          </p>
          {sideFilter === "invite" ? (
            <Button
              type="button"
              size="sm"
              onClick={() => setSendingWhatsApp(true)}
            >
              Send WhatsApp
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void undoLast()}
            disabled={busy || !undo}
          >
            Undo
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void redoLast()}
            disabled={busy || !redo}
          >
            Redo
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setAddingContact(true)}
          >
            Add contact
          </Button>
          <Link
            href={exportHref(searchParams)}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "no-underline",
            )}
          >
            Export
          </Link>
          <Link
            href="/import?mode=names"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "no-underline")}
          >
            Add a list
          </Link>
        </div>
      </div>
      {fromImport ? (
        <p className="mt-4 text-[15px] leading-6 text-ink" role="status">
          {addedCount === 0
            ? "Everyone in that file was already on the list."
            : addedCount === 1
              ? `Added 1 person to ${ownerLabel ? `${ownerLabel}’s list` : "Review"}.`
              : `Added ${addedCount} people to ${ownerLabel ? `${ownerLabel}’s list` : "Review"}.`}
          {addedCount > 0
            ? " Invite or Maybe moves them off this list. Whoever stays is not invited."
            : ""}
        </p>
      ) : null}
      {fromNames ? (
        <p className="mt-4 text-[15px] leading-6 text-ink" role="status">
          {sideFilter === "maybe"
            ? namesAdded === 1
              ? "Sent 1 person to Maybe from the list."
              : `Sent ${namesAdded} people to Maybe from the list.`
            : namesAdded === 1
              ? "Invited 1 person from the list."
              : `Invited ${namesAdded} people from the list.`}
        </p>
      ) : null}

      <div
        className="mt-6 flex snap-x snap-mandatory flex-nowrap gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] md:flex-wrap md:overflow-visible [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label="Lists"
      >
        {PEOPLE_FILTERS.map((item) => {
          const active = sideFilter === item;
          const dropTo =
            item === "invite"
              ? ("INVITE" as const)
              : item === "maybe"
                ? ("MAYBE" as const)
                : item === "trash"
                  ? ("EXCLUDE" as const)
                  : null;
          return (
            <Link
              key={item}
              href={sideHref(pathname, searchParams, item)}
              role="tab"
              aria-selected={active}
              onDragOver={(event) => {
                if (dropTo) {
                  event.preventDefault();
                }
              }}
              onDrop={(event) => {
                if (dropTo) {
                  void onDropTarget(event, dropTo);
                }
              }}
              className={cn(
                "inline-flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-md px-3 text-sm transition-colors",
                active
                  ? "bg-ink text-canvas"
                  : "bg-secondary text-ink-muted hover:text-ink",
              )}
            >
              {filterLabel(item, partnerAName, partnerBName)}
              <PeopleSeatCount
                people={displayCount(item)}
                seats={tabSeats(item)}
              />
            </Link>
          );
        })}
      </div>
      <div
        className="mt-3 flex snap-x snap-mandatory flex-nowrap gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] md:flex-wrap md:overflow-visible [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label="Whose list"
      >
        {(
          [
            { id: "all" as const, label: "All", count: ownerCounts.all },
            {
              id: "partner_a" as const,
              label: partnerAName,
              count: ownerCounts.partnerA,
            },
            {
              id: "partner_b" as const,
              label: partnerBName,
              count: ownerCounts.partnerB,
            },
            { id: "shared" as const, label: "Both", count: ownerCounts.shared },
          ]
        ).map((item) => {
          const active =
            item.id === "all"
              ? listOwner === "all" && !activeImportId
              : listOwner === item.id && !activeImportId;
          return (
            <Link
              key={item.id}
              href={listHref(pathname, searchParams, item.id)}
              aria-pressed={active}
              className={cn(
                "inline-flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-md px-3 text-sm transition-colors",
                active
                  ? "bg-ink text-canvas"
                  : "bg-transparent text-ink-muted ring-1 ring-inset ring-rule hover:text-ink",
              )}
            >
              {item.label}
              <PeopleSeatCount
                people={item.count.people}
                seats={showSeatCounts ? item.count.seats : undefined}
              />
            </Link>
          );
        })}
        {namedLists.map((list) => {
          const active = activeImportId === list.id;
          return (
            <Link
              key={list.id}
              href={namedListHref(pathname, searchParams, list.id)}
              aria-pressed={active}
              className={cn(
                "inline-flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-md px-3 text-sm transition-colors",
                active
                  ? "bg-ink text-canvas"
                  : "bg-transparent text-ink-muted ring-1 ring-inset ring-rule hover:text-ink",
              )}
            >
              {list.nickname}
              <PeopleSeatCount
                people={list.count.people}
                seats={showSeatCounts ? list.count.seats : undefined}
              />
            </Link>
          );
        })}
      </div>
      {sideFilter === "invite" ? (
        <div
          className="mt-3 flex snap-x snap-mandatory flex-nowrap gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] md:flex-wrap md:overflow-visible [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="RSVP"
        >
          {RSVP_FILTER_TABS.map((item) => {
            const active = rsvpFilter === item.id;
            return (
              <Link
                key={item.id}
                href={rsvpHref(pathname, searchParams, item.id)}
                role="tab"
                aria-selected={active}
                className={cn(
                  "inline-flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-md px-3 text-sm transition-colors",
                  active
                    ? "bg-ink text-canvas"
                    : "bg-transparent text-ink-muted ring-1 ring-inset ring-rule hover:text-ink",
                )}
              >
                {item.label}
                <span className="tabular-nums text-oxide">
                  {rsvpCounts[item.id]}
                </span>
              </Link>
            );
          })}
        </div>
      ) : null}
      <p className="mt-2 hidden text-sm text-ink-muted md:block">
        Invite or Maybe. Whoever stays on Review is not invited. 1 Invite · 2
        Maybe · 3 Trash · Z Undo · Shift+Z Redo.
      </p>
      <p className="mt-2 text-sm text-ink-muted md:hidden">
        Swipe right to Invite, left for Maybe. × is Trash.
      </p>

      {showBulk && selectedIds.length > 0 ? (
        <div className="mt-6 flex flex-col gap-3 rounded-md border border-rule bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm tabular-nums text-ink-muted">
            {selectedIds.length} selected
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void runBulk("INVITE")}
            >
              Invite
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void runBulk("MAYBE")}
            >
              Maybe
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void runBulk("EXCLUDE")}
            >
              Trash
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void runBulkList(GuestSide.PARTNER_A)}
            >
              {partnerAName}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void runBulkList(GuestSide.PARTNER_B)}
            >
              {partnerBName}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void runBulkList(GuestSide.SHARED)}
            >
              Both
            </Button>
            {namedLists.map((list) => (
              <Button
                key={list.id}
                size="sm"
                variant="ghost"
                onClick={() => void runBulkNamed(list.id, list.nickname)}
              >
                {list.nickname}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <div className="mt-10 rounded-md border border-dashed border-rule bg-surface px-6 py-10">
          <p className="text-lg font-medium">{emptyHeadline}</p>
          <p className="mt-2 max-w-sm text-[15px] leading-6 text-ink-muted">
            {emptyBody}
          </p>
          {query ? (
            <Link
              href="/guests"
              className={cn(buttonVariants({ variant: "outline" }), "mt-6 no-underline")}
            >
              Clear Search
            </Link>
          ) : rsvpFilter !== "all" ? (
            <Link
              href={rsvpHref(pathname, searchParams, "all")}
              className={cn(buttonVariants({ variant: "outline" }), "mt-6 no-underline")}
            >
              Show All RSVPs
            </Link>
          ) : ownerLabel ? (
            <Link
              href={listHref(pathname, searchParams, "all")}
              className={cn(buttonVariants({ variant: "outline" }), "mt-6 no-underline")}
            >
              Show All
            </Link>
          ) : isUnassigned ? (
            <div className="mt-6 flex flex-wrap gap-2">
              <Button type="button" onClick={() => setAddingContact(true)}>
                Add contact
              </Button>
              <Link
                href="/import"
                className={cn(buttonVariants({ variant: "outline" }), "no-underline")}
              >
                Import Guests
              </Link>
            </div>
          ) : null}
        </div>
      ) : (
        <ul className="mt-6 max-w-3xl overscroll-x-none border-t border-rule pb-8 [overflow-anchor:none]">
          {showBulk ? (
            <li className="flex min-h-8 items-center gap-1 border-b border-rule py-1.5 pe-2">
              <label className="flex size-8 shrink-0 items-center justify-center">
                <input
                  type="checkbox"
                  className="size-4 accent-ink"
                  checked={allSelected}
                  aria-label="Select all on this list"
                  onChange={(event) => {
                    const on = event.target.checked;
                    setSelectedIds(on ? rows.map((row) => row.id) : []);
                  }}
                />
              </label>
              <p className="text-sm text-ink-muted">Select all</p>
            </li>
          ) : null}
          <li
            ref={virtual.originRef}
            aria-hidden
            className="pointer-events-none border-0 p-0"
            style={{ height: virtual.paddingTop }}
          />
          {visibleRows.map((person) => {
            const active = person.id === (cursorId ?? selectedRow?.id);
            const checked = selectedIds.includes(person.id);
            const tags = tagsOf(person);
            const pipeline = pipelineOf(person);
            const groupMembers = person.householdId
              ? rows.filter((row) => row.householdId === person.householdId)
              : [];
            const groupFirst =
              Boolean(person.householdId) &&
              groupMembers[0]?.id === person.id;
            const groupLast =
              groupMembers.length > 1 &&
              groupMembers[groupMembers.length - 1]?.id === person.id;
            const inGroup = groupMembers.length > 1;
            const primaryMember =
              groupMembers.find(
                (row) => row.guestId === person.householdPrimaryGuestId,
              ) ?? groupMembers.find(personHasPhone);
            const groupSeats =
              person.householdSeats ??
              groupMembers.reduce(
                (sum, row) => sum + (row.allocatedSeats ?? 0),
                0,
              );
            const memberSeatSum = groupMembers.reduce(
              (sum, row) => sum + (row.allocatedSeats ?? 0),
              0,
            );
            const displayedSeats = person.householdId
              ? groupSeats
              : (person.allocatedSeats ?? 1);
            const minSeats = person.householdId
              ? Math.max(1, memberSeatSum)
              : 1;
            const showGroupControls = showRowGroup && Boolean(person.guestId);
            const mainPhone = primaryMember
              ? displayPhone(primaryMember)
              : "";
            const rowMeta = groupFirst
              ? [
                  person.householdName ?? "Group",
                  showGroupControls ? "" : seatsPhrase(groupSeats),
                  mainPhone,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : person.householdId
                ? displayPhone(person)
                : [
                    displayPhone(person),
                    showGroupControls
                      ? ""
                      : person.allocatedSeats
                        ? seatsPhrase(person.allocatedSeats)
                        : "",
                  ]
                    .filter(Boolean)
                    .join(" · ");
            return (
              <li
                key={person.id}
                className={cn(
                  "contact-row",
                  virtual.virtualized && "overflow-hidden",
                )}
                style={
                  virtual.virtualized ? { height: rowHeight } : undefined
                }
              >
              <SwipeRow
                enabled={swipeEnabled}
                onInvite={() => void onSetPipeline(person, "INVITE")}
                onMaybe={() => void onSetPipeline(person, "MAYBE")}
              >
                <div
                  draggable={!isMobile}
                  onDragStart={(event) => onDragStart(event, person)}
                  className={cn(
                    "relative flex min-h-0 w-full items-center gap-2 border-b border-rule py-1.5 pe-2",
                    swipeEnabled && "pe-8",
                    personRowToneClass(pipeline),
                    active ? "ring-1 ring-inset ring-ink/15" : "hover:brightness-[0.98]",
                  )}
                >
                  {inGroup ? (
                    <span
                      aria-hidden
                      className={cn(
                        "pointer-events-none absolute inset-0",
                        groupFrameShadow(groupFirst, groupLast),
                        groupFirst && "rounded-t-md",
                        groupLast && "rounded-b-md",
                      )}
                    />
                  ) : null}
                  {swipeEnabled ? (
                    <PersonRowDismiss
                      name={person.displayName}
                      disabled={busy}
                      onExclude={() => void exclude(person)}
                    />
                  ) : null}
                  {showBulk ? (
                    <label
                      className="flex size-8 shrink-0 items-center justify-center"
                    >
                      <input
                        type="checkbox"
                        className="size-4 accent-ink"
                        checked={checked}
                        aria-label={`Select ${person.displayName}`}
                        onChange={(event) => {
                          const on = event.target.checked;
                          setSelectedIds((current) =>
                            on
                              ? [...current, person.id]
                              : current.filter((id) => id !== person.id),
                          );
                        }}
                      />
                    </label>
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => openDrawer(person.id)}
                      onFocus={() => setCursorId(person.id)}
                      className="min-w-0 truncate text-start text-sm font-semibold text-ink"
                    >
                      {person.displayName}
                    </button>
                    <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-1">
                      {rowMeta ? (
                        <span className="truncate text-xs tabular-nums text-ink-muted">
                          {rowMeta}
                        </span>
                      ) : null}
                      {person.rsvpStatus &&
                      (pipeline === PipelineStatus.INVITE ||
                        pipeline === PipelineStatus.MAYBE) ? (
                        <span
                          className={cn(
                            "inline-flex h-6 min-h-6 items-center rounded-full px-2 text-[11px] font-medium leading-none",
                            rsvpChipClass(person.rsvpStatus),
                          )}
                        >
                          {coupleRsvpLabel(person.rsvpStatus)}
                        </span>
                      ) : null}
                      <PersonListBadge
                        tags={tags}
                        side={
                          namedLists.some(
                            (list) =>
                              person.importId === list.id &&
                              !tags.some((tag) => isListTag(tag)),
                          )
                            ? null
                            : sideOf(person)
                        }
                        listNames={namedLists
                          .filter((list) =>
                            personOnImport(
                              {
                                importId: person.importId,
                                heuristicTags: tags,
                              },
                              list.id,
                            ),
                          )
                          .map((list) => list.nickname)}
                        onSeveralLists={
                          listsOnPerson(
                            tags,
                            namedLists.some(
                              (list) =>
                                person.importId === list.id &&
                                !tags.some((tag) => isListTag(tag)),
                            )
                              ? null
                              : sideOf(person),
                            namedListIds,
                          ).length >= 2
                        }
                        partnerAName={partnerAName}
                        partnerBName={partnerBName}
                      />
                      <PersonTagCapsules
                        tags={tags}
                        canTag={Boolean(person.contactId)}
                        disabled={busy}
                        onToggleTag={(tag) => void onToggleTag(person, tag)}
                      />
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {showGroupControls ? (
                      <PersonRowGroupControls
                        person={person}
                        people={people}
                        seats={displayedSeats}
                        minSeats={minSeats}
                        disabled={busy}
                        onJoin={(otherGuestId) =>
                          void joinPerson(person, otherGuestId)
                        }
                        onSeats={(allocatedSeats) =>
                          void setSeats(person, allocatedSeats)
                        }
                      />
                    ) : null}
                    <div className="hidden md:block">
                      <PersonInviteToggles
                        pipeline={pipeline}
                        disabled={busy}
                        onSetPipeline={(next) => void onSetPipeline(person, next)}
                        onExclude={() => void exclude(person)}
                      />
                    </div>
                  </div>
                </div>
              </SwipeRow>
              </li>
            );
          })}
          {virtual.paddingBottom > 0 ? (
            <li
              aria-hidden
              className="pointer-events-none border-0 p-0"
              style={{ height: virtual.paddingBottom }}
            />
          ) : null}
        </ul>
      )}

      <p className="sr-only" aria-live="polite">
        {statusMessage}
      </p>

      {addingContact ? (
        <AddContactForm
          partnerAName={partnerAName}
          partnerBName={partnerBName}
          namedLists={namedLists}
          defaultList={defaultAddList()}
          onClose={() => setAddingContact(false)}
          onCreated={onContactCreated}
        />
      ) : sendingWhatsApp ? (
        <SendWhatsAppSheet
          rows={rows}
          template={whatsappTemplate}
          configured={whatsappConfigured}
          onClose={() => setSendingWhatsApp(false)}
          onSent={(message) => {
            setStatusMessage(message);
            setSendingWhatsApp(false);
            router.refresh();
          }}
        />
      ) : drawerPerson ? (
        <PersonDrawer
          key={drawerPerson.id}
          person={drawerPerson}
          people={people}
          listOwner={listOwner}
          whatsappTemplate={whatsappTemplate}
          whatsappConfigured={whatsappConfigured}
          onClose={closeDrawer}
          onKeepScroll={() => {
            const token = holdPageScroll();
            scrollHoldTokenRef.current = token;
            pinHeldScroll();
            return () => releasePageScroll(token);
          }}
          onAssigned={(message) => {
            setStatusMessage(message);
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
