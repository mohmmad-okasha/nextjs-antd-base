import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import clientPromise from "@/lib/mongodb";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/api-helpers";

// POST /api/notifications/bulk
// Admin or Superadmin only
// Body: {
//   targetType: 'users' | 'company',
//   users?: string[]; // userIds
//   compName?: string; // when targetType === 'company'
//   title: string;
//   message?: string;
//   url?: string;
//   type?: 'info' | 'success' | 'warning' | 'error';
//   meta?: { color?: string; icon?: string; repeat?: 'once' | 'daily' | 'always' | string };
// }
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  const userType = (session?.user as any)?.userType;
  const sessionComp = (session?.user as any)?.compName as string | undefined;
  if (!(userType === "admin" || userType === "superadmin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { targetType, users, compName, title, message, url, type, meta } = body || {};

    if (!title) return NextResponse.json({ error: "Missing title" }, { status: 400 });
    if (!targetType || !["users", "company"].includes(targetType)) {
      return NextResponse.json({ error: "Invalid targetType" }, { status: 400 });
    }

    const db = await getDb(); 
    const usersCol = db.collection("users");
    const notificationsCol = db.collection("notifications");

    let targetUserIds: string[] = [];
    // For users target, keep a map of userId -> compName for accurate comp tagging
    const userCompanyMap = new Map<string, string | undefined>();
    let targetCompanyForAll: string | undefined = undefined;

    if (targetType === "users") {
      if (!Array.isArray(users) || users.length === 0) {
        return NextResponse.json({ error: "users is required (array of userIds)" }, { status: 400 });
      }
      // Validate users and enforce company scope for admin
      const objectIds = users
        .filter((id: any) => typeof id === "string")
        .map((id: string) => new ObjectId(id));
      const foundUsers = await usersCol
        .find({ _id: { $in: objectIds } }, { projection: { _id: 1, compName: 1 } })
        .toArray();
      if (foundUsers.length === 0) {
        return NextResponse.json({ error: "No valid users found" }, { status: 400 });
      }
      if (userType === "admin") {
        const allSameCompany = foundUsers.every((u: any) => u.compName === sessionComp);
        if (!allSameCompany) {
          return NextResponse.json({ error: "Admins can only target users in their company" }, { status: 403 });
        }
      }
      targetUserIds = foundUsers.map((u: any) => {
        const id = u._id.toString();
        userCompanyMap.set(id, (u as any)?.compName);
        return id;
      });
    } else if (targetType === "company") {
      const targetComp = (compName || sessionComp || "").trim();
      if (!targetComp) return NextResponse.json({ error: "compName is required" }, { status: 400 });
      if (userType === "admin" && targetComp !== sessionComp) {
        return NextResponse.json({ error: "Admins can only target their own company" }, { status: 403 });
      }
      const foundUsers = await usersCol
        .find({ compName: targetComp }, { projection: { _id: 1 } })
        .toArray();
      targetUserIds = foundUsers.map((u: any) => u._id.toString());
      if (targetUserIds.length === 0) {
        return NextResponse.json({ error: "No users found for company" }, { status: 404 });
      }
      targetCompanyForAll = targetComp;
    }

    const now = new Date();
    const docs = targetUserIds.map((uid) => ({
      userId: uid,
      compName: targetCompanyForAll ?? userCompanyMap.get(uid) ?? sessionComp ?? undefined,
      title,
      message: message || undefined,
      url: url || undefined,
      type: type || undefined,
      createdAt: now,
      readAt: null,
      meta: meta || null,
    }));

    if (docs.length === 0) return NextResponse.json({ error: "No targets" }, { status: 400 });

    const res = await notificationsCol.insertMany(docs as any);
    return NextResponse.json({ ok: true, inserted: res.insertedCount });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
