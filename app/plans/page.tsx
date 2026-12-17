import Link from "next/link";
import { choosePlan, logout } from "@/app/actions";
import { PlanCards } from "@/components/PlanCards";
import { Logo } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export default async function PlansPage() {
  const user = await requireUser();
  return (
    <main className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6">
      <nav className="flex items-center justify-between">
        <Logo href={user.plan ? "/app" : "/"} />
        <div className="flex items-center gap-2 text-[13px]">
          {user.plan && (
            <Link href="/app" className="rounded-full px-4 py-2 hover:bg-white">
              Back to chat
            </Link>
          )}
          <form action={logout}>
            <button className="rounded-full px-4 py-2 text-muted hover:bg-white">Log out</button>
          </form>
        </div>
      </nav>
      <div className="py-14 text-center">
        <h1 className="font-serif text-5xl sm:text-6xl">
          {user.plan ? "Change your plan" : <>Choose your <em>plan</em>, {user.name.split(" ")[0]}</>}
        </h1>
        <p className="mx-auto mt-4 max-w-md text-[15px] text-muted">
          Start right away. Billing isn't switched on yet, so there's nothing to pay today.
        </p>
      </div>
      <PlanCards mode="choose" action={choosePlan} current={user.plan} />
    </main>
  );
}
