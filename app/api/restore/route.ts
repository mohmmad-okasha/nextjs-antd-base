import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import clientPromise from "@/lib/mongodb";
import JSZip from "jszip";
import path from "path";
import { downloadMegaPublicFile } from "@/lib/mega";
import { ObjectId } from "mongodb";
import { getCloudinary } from "@/lib/cloudinary";
import { assertAdminOnly } from "@/lib/api-helpers";
import { compare } from "bcryptjs";
import { saveLog } from "@/lib/logs";

export const runtime = "nodejs";

function toObjectId(x: any): any {
  if (!x) return x;
  try { return new ObjectId(String(x)); } catch { return x; }
}

export async function POST(req: Request) {
  try {
    const adminOnly = await assertAdminOnly();
    if ((adminOnly as any)?.error) {
      return NextResponse.json({ error: (adminOnly as any).error }, { status: (adminOnly as any).status || 403 });
    }
    const session = await getServerSession(authOptions as any);
    const user = (session as any)?.user;
    if (!user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const compName: string = (user as any).compName || "";

    const form = await req.formData();
    const file = form.get("file") as File | null;
    const source = ((form.get("source") as string) || "local").toLowerCase(); // local | mega
    const megaUrl = (form.get("megaUrl") as string) || "";
    const isPreview = String(form.get("preview") || "").toLowerCase() === "true" || String(form.get("preview") || "") === "1";
    const providedPassword = (form.get("password") as string) || "";
 
    let buf: Buffer;
    if (source === "mega") {
      if (!megaUrl) return NextResponse.json({ error: "Missing MEGA URL" }, { status: 400 });
      buf = await downloadMegaPublicFile(megaUrl);
    } else {
      if (!file) return NextResponse.json({ error: "No file" }, { status: 400 });
      buf = Buffer.from(await file.arrayBuffer());
    }
    const zip = await JSZip.loadAsync(buf);

    // Read manifest (optional)
    let manifest: any = null;
    const manifestEntry = zip.file(/manifest\.json$/)[0];
    if (manifestEntry) {
      const content = await manifestEntry.async("string");
      try { manifest = JSON.parse(content); } catch {}
    }

    const client = await clientPromise;
    const db = client.db();

    // Helper to compute preview counts from ZIP without writing anything
    async function computePreviewCounts(): Promise<{ users: number; files: number; departments: number; tables: Record<string, number> }> {
      const tables: Record<string, number> = {};
      const dataFiles = zip.file(/^data\/.+\.json$/);
      for (const df of dataFiles) {
        const name = df.name.replace(/^data\//, "").replace(/\.json$/, "");
        try {
          const jsonStr = await df.async("string");
          const docs = JSON.parse(jsonStr);
          tables[name] = Array.isArray(docs) ? docs.length : 0;
        } catch {
          tables[name] = 0;
        }
      }
      const users = tables["users"] ?? 0;
      const files = tables["files"] ?? 0;
      const departments = tables["departments"] ?? 0;
      return { users, files, departments, tables };
    }

    if (isPreview) {
      const counts = await computePreviewCounts();
      return NextResponse.json({ preview: counts, manifest: manifest || null });
    }

    // For actual restore, verify user's password first
    if (!providedPassword) {
      return NextResponse.json({ error: "Password is required" }, { status: 400 });
    }
    const usersCol = db.collection("users");
    const currentUser = await usersCol.findOne({ userName: (user as any).name });
    if (!currentUser) return NextResponse.json({ error: "User not found" }, { status: 404 });
    const ok = await compare(String(providedPassword), String(currentUser.password || ""));
    if (!ok) return NextResponse.json({ error: "Invalid password" }, { status: 400 });

    // empty files table in db
    await db.collection("files").deleteMany({ compName });

    // Import collections JSON under data/*.json
    const dataFiles = zip.file(/^data\/.+\.json$/);
    const summary: Record<string, any> = { imported: {}, filesUploaded: 0 };

    for (const df of dataFiles) {
      const name = df.name.replace(/^data\//, "").replace(/\.json$/, "");
      const jsonStr = await df.async("string");
      let docs: any[] = [];
      try { docs = JSON.parse(jsonStr); } catch { docs = []; }
      if (!Array.isArray(docs)) docs = [];

      // Normalize _id and compName
      const norm = docs.map((d) => {
        const copy = { ...d };
        if (copy._id) copy._id = toObjectId(copy._id);
        // force scoping to current company if compName exists on the doc
        if (Object.prototype.hasOwnProperty.call(copy, "compName")) copy.compName = compName;
        // common refs
        if (copy.departmentId) copy.departmentId = toObjectId(copy.departmentId);
        return copy;
      });

      const col = db.collection(name);
      let inserted = 0, updated = 0, skipped = 0;

        // replace by _id when present; otherwise insert
        const ops = norm.map((d) => {
          if (d._id) return { replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } };
          return { insertOne: { document: d } };
        });
        const res: any = await col.bulkWrite(ops, { ordered: false }).catch((e) => e.result || {});
        inserted = (res?.upsertedCount || 0) + (res?.insertedCount || 0);
        updated = (res?.modifiedCount || 0);
      

      summary.imported[name] = { inserted, updated, skipped };
    }

    // Re-upload files if ZIP includes files/*
    const fileEntries = zip.file(/^files\//);
    if (fileEntries.length > 0) {
      const cloud = getCloudinary();
      if (!cloud) return NextResponse.json({ error: "Cloudinary not configured" }, { status: 500 });
      const filesCol = db.collection("files");
      // remove all files from Cloudinary folder `${compName}` before re-uploading
      try {
        const resourceTypes: Array<"image" | "video" | "raw"> = ["image", "video", "raw"];
        for (const resourceType of resourceTypes) {
          // List resources by prefix and delete in batches
          let nextCursor: string | undefined = undefined;
          do {
            const list: any = await cloud.api.resources({
              type: "upload",
              resource_type: resourceType,
              prefix: `${compName}/files/`,
              max_results: 500,
              next_cursor: nextCursor,
            });
            const ids: string[] = (list?.resources || []).map((r: any) => r.public_id);
            if (ids.length > 0) {
              await cloud.api.delete_resources(ids, { resource_type: resourceType, type: "upload" });
            }
            nextCursor = list?.next_cursor;
          } while (nextCursor);
          // Attempt to delete the (now empty) folder for this resource type as well; ignore if it fails because of residual subfolders
          try {
            await cloud.api.delete_folder(compName + "/files", { resource_type: resourceType, type: "upload" });
          } catch {}
        }
      } catch (err: any) {
        return NextResponse.json({ error: "Failed to remove files from Cloudinary before restore", details: err?.message || String(err) }, { status: 500 });
      }
      
      for (const fe of fileEntries) {
        const content = await fe.async("nodebuffer");
        const baseName = fe.name.replace(/^files\//, "");
        const normalizedName = baseName.replace(/\\/g, "/");
        const ext = path.extname(normalizedName).toLowerCase();
        const nameWithoutExt = ext ? normalizedName.slice(0, -ext.length) : normalizedName;
        const resourceType = [".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".bmp", ".tif", ".tiff", ".heic", ".heif"].includes(ext)
            ? "image"
            : "raw";
        const publicId = `${nameWithoutExt}-${Date.now()}`.replace(/^\/+/, "");
        const uploaded: any = await new Promise((resolve, reject) => {
          const stream = cloud.uploader.upload_stream(
            {
              folder: compName+"/files",
              public_id: publicId,
              resource_type: resourceType,
              type: "upload",
              access_mode: "public",
              overwrite: true,
            },
            (err: any, res: any) => (err ? reject(err) : resolve(res))
          );
          stream.end(content);
        });
        // naive upsert by fileName + compName
        await filesCol.updateOne(
          { compName, fileName: baseName },
          {
            $set: {
              compName,
              fileName: baseName,
              publicId: uploaded.public_id,
              url: uploaded.secure_url,
              thumbnailUrl: uploaded.secure_url,
            },
            $setOnInsert: {
              uploadedAt: new Date().toISOString(),
            },
          },
          { upsert: true }
        );
        summary.filesUploaded += 1;
      }
    }

    // Log successful restore
    await saveLog("Backup Restore Completed", {
      backupFileName: form.get("fileName") as string,
      filesUploaded: summary.filesUploaded,
      }, user.name, compName);

    return NextResponse.json({ ok: true, summary });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed to restore" }, { status: 500 });
  }
}
