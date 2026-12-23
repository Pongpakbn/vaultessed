import Link from "next/link";
import { PageHeader as WdsPageHeader, type PageHeaderProps } from "@pongpakbn/ui";

/** The design system's PageHeader, with the back link routed through next/link so it navigates client-side. */
export function PageHeader({ back, ...props }: PageHeaderProps) {
  return <WdsPageHeader back={back ? { ...back, as: Link } : undefined} {...props} />;
}
