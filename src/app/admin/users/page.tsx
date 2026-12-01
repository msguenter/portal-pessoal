import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import UsersManager from "./users-manager";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/admin/users");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active || profile.role !== "administrator") {
    redirect("/");
  }

  return <UsersManager currentUserId={user.id} />;
}
