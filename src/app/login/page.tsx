import LoginForm from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;

  return (
    <LoginForm
      initialError={params.error === "account_unavailable"
        ? "Esta conta não está ativa ou ainda não tem um perfil autorizado. Contacta o Administrador."
        : params.error === "link_invalid"
          ? "O link expirou ou já foi utilizado. Solicita um novo link."
          : ""}
      nextPath={params.next ?? "/"}
    />
  );
}
