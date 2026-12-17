import { StatCard as WdsStatCard, StatGrid as WdsStatGrid, type StatCardProps, type StatGridProps } from "@pongpakbn/ui";

/**
 * The design system's StatCard. The one project addition: the inverse (hero) card carries `data-hero-card`, which
 * globals.css uses to keep it dark in the dark theme too.
 */
export function StatCard(props: StatCardProps) {
  return <WdsStatCard data-hero-card={props.tone === "inverse" ? "" : undefined} {...props} />;
}

/** The design system's StatGrid; `label` names the region (it is the `aria-label`). */
export function StatGrid({ label, ...props }: Omit<StatGridProps, "aria-label"> & { label?: string }) {
  return <WdsStatGrid aria-label={label} {...props} />;
}
