import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import FinancasManager from "@/components/financas/FinancasManager";

export default async function FinancasPage() {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles").select("role, is_active").eq("id", userId).maybeSingle();
  if (!profile?.is_active) redirect("/login");

  let hasAccess = profile.role === "administrator";
  if (profile.role === "manager") {
    const { data: permission } = await supabase
      .from("user_module_permissions").select("id")
      .eq("user_id", userId).eq("module_key", "financas").maybeSingle();
    hasAccess = Boolean(permission);
  }
  if (!hasAccess) redirect("/");
  return <FinancasManager />;
}
