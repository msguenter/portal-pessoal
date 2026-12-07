"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

function safeNextPath(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

type CallbackDiagnostic = {
  stage: string;
  message: string;
  code?: string;
  status?: number;
};

export default function AuthCallbackPage() {
  const router = useRouter();
  const started = useRef(false);
  const [diagnostic, setDiagnostic] = useState<CallbackDiagnostic | null>(null);
  const message = "A validar o convite...";

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    async function completeAuthentication() {
      const url = new URL(window.location.href);
      const query = url.searchParams;
      const fragment = new URLSearchParams(url.hash.replace(/^#/, ""));
      const next = safeNextPath(query.get("next"));
      const supabase = createClient();

      const isInviteFlow =
        query.get("flow") === "invite" ||
        query.get("type") === "invite" ||
        fragment.get("type") === "invite";

      if (isInviteFlow) {
        const { data: { user: existingUser } } = await supabase.auth.getUser();
        if (existingUser) {
          const proceed = window.confirm(
            `Este navegador já tem uma sessão iniciada${existingUser.email ? ` como ${existingUser.email}` : ""}. Para aceitar o convite, será necessário terminar essa sessão neste navegador. Queres continuar?`
          );

          if (!proceed) return;

          const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
          if (signOutError) {
            setDiagnostic({
              stage: "Limpeza da sessão anterior",
              message: signOutError.message || "Não foi possível terminar a sessão anterior.",
            });
            return;
          }
        }
      }

      let stage = "Leitura do link";
      const authError = fragment.get("error_description") || fragment.get("error");
      if (authError) {
        setDiagnostic({
          stage,
          message: authError,
          code: fragment.get("error") || undefined,
        });
        return;
      }

      let error: Error | null = null;
      const code = query.get("code");
      const tokenHash = query.get("token_hash");
      const type = query.get("type") || fragment.get("type");
      const isInviteFlow = query.get("flow") === "invite" || type === "invite";

      // Always discard an existing browser session before processing an invitation,
      // regardless of whether Supabase returns a PKCE code or tokens in the URL fragment.
      if (isInviteFlow) {
        stage = "Preparação da sessão para o convite";
        const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
        if (signOutError) {
          setDiagnostic({ stage, message: "Não foi possível terminar a sessão anterior antes de validar o convite." });
          return;
        }
      }

      if (code) {
        stage = "Troca do código PKCE por sessão";
        const result = await supabase.auth.exchangeCodeForSession(code);
        error = result.error;
      } else if (fragment.get("access_token") && fragment.get("refresh_token")) {
        stage = "Validação da sessão recebida";
        const result = await supabase.auth.setSession({
          access_token: fragment.get("access_token")!,
          refresh_token: fragment.get("refresh_token")!,
        });
        error = result.error;
      } else if (tokenHash && type) {
        stage = "Validação do token de email";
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
        const authError = error as Error & { code?: string; status?: number };
        setDiagnostic({
          stage,
          message: authError.message || "Erro sem mensagem devolvida pelo serviço.",
          code: authError.code,
          status: authError.status,
        });
        return;
      }

      const destination =
        isInviteFlow || type === "recovery"
          ? "/auth/update-password"
          : next;
      router.replace(destination);
      router.refresh();
    }

    void completeAuthentication().catch((caught: unknown) => {
      const error = caught instanceof Error ? caught : new Error("Erro inesperado no callback.");
      setDiagnostic({
        stage: "Execução do callback",
        message: error.message,
      });
    });
  }, [router]);

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md items-center justify-center px-4">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
        {diagnostic ? (
          <>
            <h1 className="text-lg font-semibold text-red-700">Não foi possível validar o link</h1>
            <p className="mt-3 text-sm font-medium text-slate-700">{diagnostic.stage}</p>
            <p className="mt-2 break-words text-sm text-slate-600">{diagnostic.message}</p>
            {(diagnostic.code || diagnostic.status) && (
              <p className="mt-3 text-xs text-slate-500">
                {diagnostic.code ? `Código: ${diagnostic.code}` : ""}
                {diagnostic.code && diagnostic.status ? " · " : ""}
                {diagnostic.status ? `HTTP: ${diagnostic.status}` : ""}
              </p>
            )}
            <p className="mt-4 text-xs text-slate-500">
              Envia-nos esta mensagem de erro. Não partilhes o link completo nem tokens.
            </p>
            <button
              type="button"
              onClick={() => router.replace("/login")}
              className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
            >
              Voltar ao início de sessão
            </button>
          </>
        ) : (
          <>
            <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-slate-800" />
            <h1 className="text-lg font-semibold text-slate-900">A autenticar</h1>
            <p className="mt-2 text-sm text-slate-500">{message}</p>
          </>
        )}
      </div>
    </main>
  );
}
