import { redirect } from "next/navigation";
import { signup } from "@/app/actions";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";
import { currentUser } from "@/lib/auth";

export default async function SignupPage() {
  const user = await currentUser();
  if (user) redirect(user.plan ? "/app" : "/plans");
  return (
    <AuthShell title={<>Create your <em>account</em></>} subtitle="It takes a minute. Then pick a plan and connect your accounts.">
      <AuthForm mode="signup" action={signup} />
    </AuthShell>
  );
}
