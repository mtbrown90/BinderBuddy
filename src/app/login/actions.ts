"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function login(_prevState: { error?: string } | undefined, formData: FormData) {
  const supabase = await createClient();
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: error.message };

  // Visitors from the Unlimited plan go on to choose monthly or yearly.
  redirect(formData.get("plan") === "unlimited" ? "/upgrade" : "/");
}
