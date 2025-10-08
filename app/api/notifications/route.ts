import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import clientPromise from "@/lib/mongodb";
import { insertNotification, listNotificationsByUser, markNotificationRead } from "@/lib/notifications";
import { getDb } from "@/lib/api-helpers";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as any)?.id as string | undefined;
  if (!userId) return NextResponse.json({ notifications: [], unreadCount: 0 }, { status: 200 });

  const { searchParams } = new URL(req.url);
  const limit = Math.min(parseInt(searchParams.get("limit") || "20", 10), 100);

  try {
    const { notifications, unreadCount } = await listNotificationsByUser(userId, limit);
    return NextResponse.json({ notifications, unreadCount });
  } catch (e: any) {
    return NextResponse.json({ notifications: [], unreadCount: 0, error: e?.message || "Failed" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  // Only admin/superadmin can create notifications
  const session = await getServerSession(authOptions);
  const userType = (session?.user as any)?.userType;
  if (!(userType === "admin" || userType === "superadmin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { userId, userName, title, message, url, type, meta } = await req.json();
    if (!title) return NextResponse.json({ error: "Missing title" }, { status: 400 });

    const db = await getDb();

    let targetUserId: string | undefined = userId;
    let compName: string | undefined = (session?.user as any)?.compName;

    if (!targetUserId && userName) {
      const target = await db.collection("users").findOne({ userName });
      if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });
      targetUserId = (target as any)._id?.toString();
      compName = (target as any).compName || compName;
    }

    if (!targetUserId) return NextResponse.json({ error: "Missing userId" }, { status: 400 });

    const created = await insertNotification({ userId: targetUserId, compName, title, message, url, type, meta });
    return NextResponse.json({ ok: true, notification: created });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as any)?.id as string | undefined;
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { id } = await req.json();
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    await markNotificationRead(userId, id);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
