// Sign-in lives in the Workspace now. Keep the old URL working for bookmarks and old links.
import { redirect } from "next/navigation";

export default function Page() {
  redirect("/auth/login");
}
