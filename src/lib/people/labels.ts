import { PipelineStatus } from "@prisma/client";
import {
  QUICK_TAGS,
  type QuickTag,
} from "@/lib/contacts/import-label";

export { QUICK_TAGS, type QuickTag };

export function personRowToneClass(pipeline: PipelineStatus): string {
  switch (pipeline) {
    case PipelineStatus.INVITE:
      return "border-s-4 border-oxide bg-[#F8E4D8]";
    case PipelineStatus.MAYBE:
      return "border-s-4 border-[#C4A035] bg-[#F7EDD4]";
    case PipelineStatus.EXCLUDE:
      return "border-s-4 border-danger bg-[#F3D6D6]";
    case PipelineStatus.INBOX:
      return "border-s-4 border-transparent";
  }
}

export const TAG_CHIP: Record<
  QuickTag,
  { on: string; off: string }
> = {
  Family: {
    on: "bg-[#C24E1D] text-[#FFFEFC]",
    off: "bg-[#F6D9CC] text-[#8B3A1C] hover:bg-[#EFC4B0]",
  },
  Work: {
    on: "bg-[#2F5F8A] text-[#FFFEFC]",
    off: "bg-[#D3E4F4] text-[#1D4A73] hover:bg-[#B9D2EA]",
  },
  Friend: {
    on: "bg-[#2F5A45] text-[#FFFEFC]",
    off: "bg-[#D5EBD3] text-[#2F5A45] hover:bg-[#BFE0BB]",
  },
  Other: {
    on: "bg-[#5C5668] text-[#FFFEFC]",
    off: "bg-[#E4E1E8] text-[#5C5668] hover:bg-[#D4D0DA]",
  },
};
