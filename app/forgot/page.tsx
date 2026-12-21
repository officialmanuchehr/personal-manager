import { AuthShell } from "@/components/AuthShell";
import { ForgotForm } from "@/components/ResetForms";

export const metadata = { title: "Forgot password" };

export default function ForgotPage() {
  return (
    <AuthShell title={<>Forgot <em>password?</em></>} subtitle="We'll send a reset link to your Telegram.">
      <ForgotForm />
    </AuthShell>
  );
}
