import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import {
  createSessionToken,
  SESSION_COOKIE,
  verifyPassword
} from "@/lib/auth";
import type { UserRole } from "@/types/database";

const VALID_ROLES: UserRole[] = ["student", "admin", "parent", "teacher"];

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const requestedRole = String(body.role || "") as UserRole;
    const adminCode = String(body.admin_code || "").trim();

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
    }

    const user = await queryOne<{
      id: string;
      email: string;
      password_hash: string;
      role: UserRole;
      display_name: string;
      target_exam_year: number;
    }>(`select * from public.users where email = $1`, [email]);

    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    let effectiveRole: UserRole = user.role;
    if (requestedRole && VALID_ROLES.includes(requestedRole) && requestedRole !== user.role) {
      const requiredAdminCode = process.env.ADMIN_ACCESS_CODE?.trim();
      if (requestedRole === "admin" && requiredAdminCode && adminCode !== requiredAdminCode) {
        return NextResponse.json({ error: "Invalid Admin access code." }, { status: 403 });
      }
      await queryOne(
        `update public.users set role = $1, updated_at = now() where id = $2 returning id`,
        [requestedRole, user.id]
      );
      effectiveRole = requestedRole;
    }

    const token = await createSessionToken({
      sub: user.id,
      role: effectiveRole,
      display_name: user.display_name
    });

    const response = NextResponse.json({
      profile: {
        id: user.id,
        role: effectiveRole,
        display_name: user.display_name,
        target_exam_year: user.target_exam_year
      }
    });

    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7
    });

    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sign in failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
