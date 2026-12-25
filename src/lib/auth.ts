import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { queryOne } from "@/lib/db";
import type { Profile, UserRole } from "@/types/database";

export const SESSION_COOKIE = "icse_session";

function getSecretKey() {
  const secret = process.env.AUTH_SECRET || "dev-only-icse-prep-secret-change-in-prod";
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export interface SessionPayload {
  sub: string;
  role: UserRole;
  display_name: string;
}

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ role: payload.role, display_name: payload.display_name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.sub || !payload.role) return null;
    return {
      sub: String(payload.sub),
      role: String(payload.role) as UserRole,
      display_name: String(payload.display_name || "")
    };
  } catch {
    return null;
  }
}

export async function getCurrentProfile(): Promise<Profile | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await verifySessionToken(token);
  if (!session) return null;

  const user = await queryOne<Profile>(
    `select id, role, display_name, target_exam_year from public.users where id = $1`,
    [session.sub]
  );
  return user;
}

export async function requireAdmin(): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "admin") {
    throw new Error("FORBIDDEN_ADMIN_ONLY");
  }
  return profile;
}
