"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

function safeNextPath(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

export default function AuthCallbackPage() {
  const router = useRouter();
  const started = useRef(false);
  const [message, setMessage] = useState("A validar o convite...");

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    async function completeAuthentication() {
      const url = new URL(window.location.href);
      const query = url.searchParams;
      const fragment = new URLSearchParams(url.hash.replace(/^#/, ""));
      const next = safeNextPath(query.get("next"));
      const supabase = createClient();

      const authError = fragment.get("error_description") || fragment.get("error");
      if (authError) {
        router.replace("/login?error=link_invalid");
        return;
      }

      let error: Error | null = null;
      const code = query.get("code");
      const tokenHash = query.get("token_hash");
      const type = query.get("type") || fragment.get("type");

      if (code) {
        const result = await supabase.auth.exchangeCodeForSession(code);
        error = result.error;
      } else if (fragment.get("access_token") && fragment.get("refresh_token")) {
        const result = await supabase.auth.setSession({
          access_token: fragment.get("access_token")!,
          refresh_token: fragment.get("refresh_token")!,
        });
        error = result.error;
      } else if (tokenHash && type) {
        const allowedTypes: EmailOtpType[] = [
          "invite",
          "recovery",
          "signup",
          "email",
          "magiclink",
          "email_change",
        ];
        if (allowedTypes.includes(type as EmailOtpType)) {
          const result = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: type as EmailOtpType,
          });
          error = result.error;
        } else {
          error = new Error("Tipo de autenticação inválido.");
        }
      } else {
        error = new Error("Não foram encontrados dados de autenticação no link.");
      }

      if (error) {
        router.replace("/login?error=link_invalid");
        return;
      }

      const destination =
        type === "invite" || type === "recovery"
          ? "/auth/update-password"
          : next;
      router.replace(destination);
      router.refresh();
    }

    void completeAuthentication().catch(() => {
      router.replace("/login?error=link_invalid");
    });
  }, [router]);

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md items-center justify-center px-4">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
        <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-slate-800" />
        <h1 className="text-lg font-semibold text-slate-900">A autenticar</h1>
        <p className="mt-2 text-sm text-slate-500">{message}</p>
      </div>
    </main>
  );
}
