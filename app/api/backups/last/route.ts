import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import clientPromise from "@/lib/mongodb";
import { getCompName, getDb } from "@/lib/api-helpers";

export const runtime = "nodejs";

// GET /api/backups/last - get the most recent successful backup for current company
export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const compName: any = await getCompName();
    const db = await getDb();
    const col = db.collection("backups");

    // Find the most recent completed backup
    const lastBackup = await col.findOne(
      { compName, status: "completed" },
      { sort: { createdAt: -1 } }
    );

    if (!lastBackup) {
      return NextResponse.json({ lastBackup: null });
    }

    return NextResponse.json({ lastBackup });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed to get last backup" }, { status: 500 });
  }
}
