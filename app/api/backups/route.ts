import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import clientPromise from "@/lib/mongodb";
import { getCompName, getDb } from "@/lib/api-helpers";

export const runtime = "nodejs";

// GET /api/backups - list backup logs for current company
export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions as any);
    const { searchParams } = new URL(req.url);
    const override = searchParams.get("compNameOverride");
    const isSAdmin = (session as any)?.user?.userType === "superadmin";
    const compName: any = isSAdmin && override ? override : await getCompName();
    const limit = Math.min(Number(searchParams.get("limit") || 50), 200);
    const page = Math.max(Number(searchParams.get("page") || 1), 1);
    const status = searchParams.get("status");

    const db = await getDb();
    const col = db.collection("backups");

    const query: any = { compName };
    if (status) query.status = status;

    const cursor = col.find(query).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit);
    const [items, total] = await Promise.all([cursor.toArray(), col.countDocuments(query)]);

    return NextResponse.json({ items, total, page, limit });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed to list backups" }, { status: 500 });
  }
}
