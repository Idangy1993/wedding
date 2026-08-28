import Link from "next/link";
import { BrandLockup, PRODUCT_NAME } from "@/components/brand-mark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

function Swatch({ name, className }: { name: string; className: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className={`size-10 rounded-md border border-rule ${className}`} />
      <p className="text-sm text-ink">{name}</p>
    </div>
  );
}

export default function TokensPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-12 px-6 py-16">
      <header className="flex flex-col gap-3">
        <Link href="/guests" aria-label={PRODUCT_NAME}>
          <BrandLockup />
        </Link>
        <h1 className="font-display text-[40px] italic leading-[0.95] tracking-tight md:text-[52px]">
          Can’t Sit tokens
        </h1>
        <p className="max-w-md text-[15px] leading-6 text-ink-muted">
          Internal preview only. Couple workspace language — not the guest ceremony.
        </p>
      </header>

      <section className="flex flex-col gap-4">
        <h2 className="text-sm text-ink-muted">Color</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Swatch name="Canvas" className="bg-canvas" />
          <Swatch name="Surface" className="bg-surface" />
          <Swatch name="Ink" className="bg-ink" />
          <Swatch name="Muted" className="bg-ink-muted" />
          <Swatch name="Rule" className="bg-rule" />
          <Swatch name="Pulse (lipstick)" className="bg-oxide" />
          <Swatch name="Success" className="bg-success" />
          <Swatch name="Danger" className="bg-danger" />
        </div>
      </section>

      <Separator />

      <section className="flex flex-col gap-4">
        <h2 className="text-sm text-ink-muted">Type</h2>
        <p className="font-display text-[40px] italic leading-[0.95] tracking-tight md:text-[52px]">
          You can’t sit with us.
        </p>
        <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-oxide">
          Eyebrow 11 / lipstick
        </p>
        <p className="text-[15px] leading-6 text-ink">
          Body 15 / 24 — invited, seated, confirmed.
        </p>
        <p className="text-sm text-ink-muted">Muted caption for metadata.</p>
        <p className="tabular-nums text-sm text-ink">12 left in inbox</p>
      </section>

      <Separator />

      <section className="flex flex-col gap-4">
        <h2 className="text-sm text-ink-muted">Buttons</h2>
        <div className="flex flex-wrap gap-3">
          <Button>Save Changes</Button>
          <Button variant="accent">Invite</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Remove</Button>
        </div>
        <Button className="w-fit">Focus this control</Button>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-sm text-ink-muted">Badges</h2>
        <div className="flex flex-wrap gap-2">
          <Badge variant="inbox">Inbox</Badge>
          <Badge variant="invite">Invite</Badge>
          <Badge variant="maybe">Maybe</Badge>
          <Badge variant="exclude">Exclude</Badge>
          <Badge variant="success">Attending</Badge>
          <Badge variant="danger">Declined</Badge>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm text-ink-muted">List row</h2>
        <div className="flex h-12 items-baseline justify-between gap-6 border-b border-rule">
          <div className="min-w-0">
            <p className="truncate text-[15px] text-ink">Dana Levi</p>
            <p className="truncate text-sm text-ink-muted">+972521112233</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-sm text-ink-muted">Family</span>
            <Badge variant="invite">Invite</Badge>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm text-ink-muted">Empty</h2>
        <div className="rounded-md border border-dashed border-rule bg-surface px-6 py-10">
          <p className="text-lg font-medium">No one on the list yet</p>
          <p className="mt-2 max-w-sm text-[15px] leading-6 text-ink-muted">
            Import a vCard or CSV to start triaging.
          </p>
          <Button className="mt-6" asChild>
            <Link href="/import">Import Guests</Link>
          </Button>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm text-ink-muted">Alert</h2>
        <p className="text-sm text-danger" role="alert">
          Choose a .vcf or .csv file.
        </p>
        <p className="text-sm text-ink" role="status">
          Added 12 · 3 already on the list.
        </p>
      </section>

      <section className="flex max-w-sm flex-col gap-2">
        <Label htmlFor="guest-name">Display name</Label>
        <Input id="guest-name" placeholder="Dana Levi…" autoComplete="off" />
      </section>
    </div>
  );
}
