import { AuthShell } from "@/components/AuthShell";
import { ResetForm } from "@/components/ResetForms";

export const metadata = { title: "New password" };

export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <AuthShell title={<>New <em>password</em></>} subtitle="Choose a new password for your account.">
      <ResetForm token={token} />
    </AuthShell>
  );
}
