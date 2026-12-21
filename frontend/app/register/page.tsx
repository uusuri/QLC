import { AccountAuthShell } from "@/components/AccountAuthShell";
import { AuthForm } from "@/components/AuthForm";
import { RedirectIfAuthenticated } from "@/components/RedirectIfAuthenticated";

export default async function AuthPage({ searchParams }: { searchParams?: Promise<{ redirectTo?: string }> }) {
  const params = await searchParams;
  return <>
    <RedirectIfAuthenticated redirectTo={params?.redirectTo} />
    <AccountAuthShell><AuthForm mode="register" redirectTo={params?.redirectTo} /></AccountAuthShell>
  </>;
}
