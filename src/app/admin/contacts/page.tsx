import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ExternalContactsManager from "./external-contacts-manager";

export const dynamic = "force-dynamic";

export default async function ExternalContactsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/admin/contacts");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active || !["administrator", "manager"].includes(profile.role || "")) {
    redirect("/");
  }

  return <ExternalContactsManager />;
}
