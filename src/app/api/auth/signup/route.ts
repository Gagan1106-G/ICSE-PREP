import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { createSessionToken, hashPassword, SESSION_COOKIE } from "@/lib/auth";
import type { UserRole } from "@/types/database";

const VALID_ROLES: UserRole[] = ["student", "admin", "parent", "teacher"];

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const displayName = String(body.display_name || "").trim() || email.split("@")[0];
    const role = (VALID_ROLES.includes(body.role) ? body.role : "student") as UserRole;
    const adminCode = String(body.admin_code || "").trim();

    if (!email || password.length < 6) {
      return NextResponse.json(
        { error: "Valid email and password (min 6 characters) are required." },
        { status: 400 }
      );
    }

    const requiredAdminCode = process.env.ADMIN_ACCESS_CODE?.trim();
    if (role === "admin" && requiredAdminCode && adminCode !== requiredAdminCode) {
      return NextResponse.json({ error: "Invalid Admin access code." }, { status: 403 });
    }

    const existing = await queryOne<{ id: string }>(
      `select id from public.users where email = $1`,
      [email]
    );
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please sign in." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const created = await queryOne<{
      id: string;
      role: UserRole;
      display_name: string;
      target_exam_year: number;
    }>(
      `insert into public.users (email, password_hash, role, display_name, target_exam_year)
       values ($1, $2, $3, $4, 2027)
       returning id, role, display_name, target_exam_year`,
      [email, passwordHash, role, displayName]
    );

    if (!created) throw new Error("Failed to create account");

    const token = await createSessionToken({
      sub: created.id,
      role: created.role,
      display_name: created.display_name
    });

    const response = NextResponse.json({ profile: created }, { status: 201 });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7
    });

    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sign up failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
