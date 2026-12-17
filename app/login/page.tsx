import { redirect } from "next/navigation";
import { login } from "@/app/actions";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";
import { currentUser } from "@/lib/auth";

export default async function LoginPage() {
  const user = await currentUser();
  if (user) redirect(user.plan ? "/app" : "/plans");
  return (
    <AuthShell title={<>Welcome <em>back</em></>} subtitle="Log in to talk to your manager.">
      <AuthForm mode="login" action={login} />
    </AuthShell>
  );
}
