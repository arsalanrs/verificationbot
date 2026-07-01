import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { VerificationWorkspace } from "@/components/VerificationWorkspace";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from("users")
    .select("role,full_name")
    .eq("id", user.id)
    .maybeSingle();

  const role = profile?.role ?? "";
  if (role !== "processor" && role !== "executive" && role !== "admin") {
    redirect("/login?error=access_denied");
  }

  return (
    <VerificationWorkspace
      userName={profile?.full_name ?? user.email ?? ""}
      userRole={role}
    />
  );
}
