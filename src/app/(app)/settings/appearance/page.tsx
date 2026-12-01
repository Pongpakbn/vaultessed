import { redirect } from "next/navigation";

// The theme moved to the sidebar button; keep old links working.
export default function AppearanceSettingsPage() {
  redirect("/settings");
}
