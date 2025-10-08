import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import clientPromise from "@/lib/mongodb";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/api-helpers";

// GET /api/admin/notifications?compName=ACME&page=1&pageSize=20&read=all|read|unread
export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  const userType = (session?.user as any)?.userType;
  const sessionComp = (session?.user as any)?.compName as string | undefined;

  if (!(userType === "admin" || userType === "superadmin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(req.url);
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(url.searchParams.get("pageSize") || "20", 10)));
  const read = (url.searchParams.get("read") || "all").toLowerCase();
  const compName = (url.searchParams.get("compName") || "").trim();

  try {
    const db = await getDb();
    const notificationsCol = db.collection("notifications");

    const filter: any = {};
    if (userType === "admin") {
      // Admins restricted to their company
      filter.compName = sessionComp || null;
    } else {
      // Superadmin: optional company filter
      if (compName) filter.compName = compName;
    }

    if (read === "read") {
      filter.readAt = { $ne: null };
    } else if (read === "unread") {
      filter.$or = [{ readAt: null }, { readAt: { $exists: false } }];
    }

    const total = await notificationsCol.countDocuments(filter);

    const pipeline: any[] = [
      { $match: filter },
      { $sort: { createdAt: -1 } },
      { $skip: (page - 1) * pageSize },
      { $limit: pageSize },
      // Lookup user to display userName
      { $addFields: { _uid: { $toObjectId: "$userId" } } },
      {
        $lookup: {
          from: "users",
          localField: "_uid",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _uid: 0,
          "user.password": 0,
          "user.hash": 0,
          "user.salt": 0,
        },
      },
    ];

    const items = await notificationsCol.aggregate(pipeline).toArray();

    return NextResponse.json({ items, total, page, pageSize });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

// PATCH /api/admin/notifications  body: { id: string, title?, message?, url?, type?, meta?, readAt? }
export async function PATCH(req: Request) {
  const session = await getServerSession(authOptions);
  const userType = (session?.user as any)?.userType;
  const sessionComp = (session?.user as any)?.compName as string | undefined;
  if (!(userType === "admin" || userType === "superadmin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { id, title, message, url, type, meta, readAt } = body || {};
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    const db = await getDb();
    const notificationsCol = db.collection("notifications");

    const _id = new ObjectId(id);
    const filter: any = { _id };
    if (userType === "admin") filter.compName = sessionComp || null;

    const update: any = { $set: { updatedAt: new Date() } };
    const allowed: any = {};
    if (typeof title !== "undefined") allowed.title = title;
    if (typeof message !== "undefined") allowed.message = message || undefined;
    if (typeof url !== "undefined") allowed.url = url || undefined;
    if (typeof type !== "undefined") allowed.type = type || undefined;
    if (typeof meta !== "undefined") allowed.meta = meta || null;
    if (typeof readAt !== "undefined") allowed.readAt = readAt ? new Date(readAt) : null;

    update.$set = { ...update.$set, ...allowed };

    const res = await notificationsCol.updateOne(filter, update);
    if (res.matchedCount === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

// DELETE /api/admin/notifications  body: { ids: string[] }
export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions);
  const userType = (session?.user as any)?.userType;
  const sessionComp = (session?.user as any)?.compName as string | undefined;
  if (!(userType === "admin" || userType === "superadmin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const ids: string[] = Array.isArray(body?.ids) ? body.ids : [];
    if (!ids.length) return NextResponse.json({ error: "ids is required" }, { status: 400 });

    const db = await getDb();
    const notificationsCol = db.collection("notifications");

    const objectIds = ids.filter((s) => typeof s === "string").map((s) => new ObjectId(s));
    const filter: any = { _id: { $in: objectIds } };
    if (userType === "admin") filter.compName = sessionComp || null;

    const res = await notificationsCol.deleteMany(filter);
    return NextResponse.json({ ok: true, deleted: res.deletedCount });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
