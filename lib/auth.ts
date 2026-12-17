import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { authSecret } from "./crypto";
import { db, type User } from "./db";

const COOKIE = "session";
const MAX_AGE = 60 * 60 * 24 * 30;

const secretKey = () => new TextEncoder().encode(authSecret());

export async function startSession(userId: string) {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secretKey());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    return payload.sub ? await db().getUserById(payload.sub) : null;
  } catch {
    return null;
  }
}

/** For pages: signed-in user, or redirect to login. */
export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

/** For app pages: signed-in user with a plan, or redirect to the right step. */
export async function requirePlanUser(): Promise<User> {
  const user = await requireUser();
  if (!user.plan) redirect("/plans");
  return user;
}
