import { NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { ObjectId } from "mongodb";
import { deleteMegaFileByPath } from "@/lib/mega";
import { saveLog } from "@/lib/logs";
import { getCompName, getDb, assertAdminOnly } from "@/lib/api-helpers";

export const runtime = "nodejs";
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {

//export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const adminOnly = await assertAdminOnly();
    if ((adminOnly as any)?.error) {
      return NextResponse.json({ error: (adminOnly as any).error }, { status: (adminOnly as any).status || 403 });
    }
    const compName: any = await getCompName()

    const { id } = await ctx.params;
 
    //const id = params?.id;
    let _id: any = id;
    try { _id = new ObjectId(id); } catch {}

    const db = await getDb();
    const backupsCol = db.collection("backups");

    const doc = await backupsCol.findOne({ _id });
    if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (doc.compName && doc.compName !== compName)
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    // Try to delete from MEGA when we know the filename
    let megaDeleted = false;
    const filename = (doc as any).filename as string | undefined;
    const hasMega = !!(doc as any).megaFileUrl;
    if (hasMega && filename) {
      try {
        const folderPath = `Backups/${compName}`;
        megaDeleted = await deleteMegaFileByPath(folderPath, filename);
      } catch (_) {
        // ignore MEGA delete errors, continue to delete DB record
      }
    }

    await backupsCol.deleteOne({ _id });
    await saveLog("Backup Deleted",{megaDeleted , fileName: filename});
    return NextResponse.json({ ok: true, megaDeleted });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed to delete backup" }, { status: 500 });
  }
}