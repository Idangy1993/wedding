export type PlanTask = {
  id: string;
  title: string;
  status: "TODO" | "IN_PROGRESS" | "DONE";
  owner: "PARTNER_A" | "PARTNER_B" | "SHARED" | "VENDOR";
  sortOrder: number;
  notes: string | null;
  category: string | null;
  dueAt: string | null;
};
