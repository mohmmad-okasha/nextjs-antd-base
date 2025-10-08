import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import clientPromise from "@/lib/mongodb";
import archiver from "archiver";
import axios from "axios";
import { uploadBufferToMega } from "@/lib/mega";
import warning from "antd/es/_util/warning";
import { formatDate, formatDateTime } from "@/lib/datetime";
import { saveLog } from "@/lib/logs";
import { getCompanyData, getCompName, getDb, assertAdminOnly } from "@/lib/api-helpers";

export const runtime = "nodejs";

export async function GET() {
  try {
    const compName: any = await getCompName()

    const db = await getDb();
    const cols = await db.listCollections().toArray();
    const names = cols
      .map((c: any) => c.name)
      .filter(
        (n: string) =>
          !n.startsWith("system.") &&
          !n.startsWith("_") &&
          n !== "companies" &&
          n !== "notifications" &&
          n !== "backups" &&
          n !== "logs"
      );

    // optional: return counts for this compName when field exists
    const withCounts: any[] = [];
    for (const name of names) {
      const col = db.collection(name);
      let count = 0;
      try {
        // if compName field exists on any doc, count scoped; else total count
        const sample = await col.findOne(
          {},
          { projection: { compName: 1 } as any }
        );
        if (
          sample &&
          Object.prototype.hasOwnProperty.call(sample, "compName")
        ) {
          count = await col.countDocuments({ compName } as any);
        } else {
          count = await col.estimatedDocumentCount();
        }
      } catch {
        count = 0;
      }
      withCounts.push({ name, count });
    }

    return NextResponse.json({ collections: withCounts });
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message || "Failed to list collections" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const { notes, destination } = await req.json();

    const adminOnly = await assertAdminOnly();
    if ((adminOnly as any)?.error && notes !== "auto backup") {
      return NextResponse.json({ error: (adminOnly as any).error }, { status: (adminOnly as any).status || 403 });
    }
    const session = await getServerSession(authOptions as any);
    const user = (session as any)?.user;
    if (!user?.id)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const compName: string = (user as any).compName || "";
    const db = await getDb();

    //backups limit
    const company: any = await getCompanyData();
    const limits = await db
      .collection("limits")
      .findOne(
        { plan: company?.subscription?.plan || "Free" },
        { projection: { _id: 0, backupsLimit: 1 } as any }
      );

    if (notes === "auto backup") {
      const col = db.collection("backups");
      const lastBackup = await col.findOne(
        { compName: user.compName, destination: "cloud", notes: "auto backup" },
        { sort: { createdAt: -1 } }
      );
      const autoLimit = parseInt(limits?.backupsLimit?.auto);
      // skip if last backup is less than 24 hours ago and completed
      if (
        lastBackup &&
        lastBackup.createdAt >
          new Date(Date.now() - autoLimit * 24 * 60 * 60 * 1000) &&
        lastBackup.status === "completed"
      ) {
        return NextResponse.json(
          {
            warning: "Auto backup not needed " + autoLimit * 24 + " hours ago",
            last: lastBackup.createdAt,
          },
          { status: 200 }
        );
      }
    }

    //current backups count
    const currentCount = await db
      .collection("backups")
      .countDocuments({ compName });

    //check if current count is greater than limit then remove the oldest backup
    if (currentCount >= parseInt(limits?.backupsLimit?.count)) {
      await db
        .collection("backups")
        .deleteOne({
          _id: (
            await db
              .collection("backups")
              .findOne({ compName }, { sort: { createdAt: 1 } })
          )?._id,
        });
    }

    const selected: string[] = ["users", "files", "departments"];


    // Prepare archive
    const archive = archiver("zip", { zlib: { level: 9 } });
    archive.on("warning", () => {});

    // Build manifests
    const manifest: any = {
      version: 1,
      createdAt: new Date().toISOString(),
      compName,
      tables: selected,
      counts: {} as Record<string, number>,
    };

    // Prepare backup log document
    const ua = (req.headers.get("user-agent") || "").slice(0, 500);
    const filename = `backup_${compName}_${formatDateTime(Date.now())}.zip`;
    const start = Date.now();
    const backupsCol = db.collection("backups");
    const logDoc: any = {
      compName,
      userId: (user as any).id,
      userName: (user as any).name || "",
      createdAt: new Date(),
      tables: selected,
      destination,
      notes,
      status: "in_progress",
      counts: {},
      filename,
    };
    const { insertedId } = await backupsCol.insertOne(logDoc);

    // Export data collections
    for (const name of selected) {
      const col = db.collection(name);
      // If collection contains compName, filter by it; otherwise export all
      //const hasCompName = await col.indexExists("compName_1").catch(() => false);
      const query: any = { compName: compName };
      const docs = await col.find(query).toArray();
      manifest.counts[name] = docs.length;
      const json = JSON.stringify(docs, null, 2);
      archive.append(json, { name: `data/${name}.json` });
    }

    // If include files: download each file from files collection for that company
    const filesCol = db.collection("files");
    const files = await filesCol
      .find({ compName })
      .project({ url: 1, fileName: 1, _id: 1 })
      .toArray();
    manifest.counts["__files__"] = files.length;
    let i = 0;
    for (const f of files) {
      try {
        const response = await axios.get(f.url, { responseType: "stream" });
        const safeName = f.fileName || `file_${String(f._id)}_${i}`;
        archive.append(response.data, { name: `files/${safeName}` });
        i++;
      } catch (_) {
        // ignore individual download errors
      }
    }

    archive.append(JSON.stringify(manifest, null, 2), {
      name: "manifest.json",
    });

    // Common finish/error handlers
    const onFinish = async () => {
      try {
        const size = archive.pointer();
        await backupsCol.updateOne(
          { _id: insertedId },
          {
            $set: {
              status: "completed",
              counts: manifest.counts,
              finishedAt: new Date(),
              durationMs: Date.now() - start,
              archiveSize: size,
            },
          }
        );
      } catch {}
    };
    const onError = async (err: any) => {
      try {
        await backupsCol.updateOne(
          { _id: insertedId },
          {
            $set: {
              status: "failed",
              error: String(err?.message || err),
              finishedAt: new Date(),
              durationMs: Date.now() - start,
            },
          }
        );
      } catch {}
    };
    archive.on("error", onError);

    saveLog("Backup", { name: filename }, (user as any)?.name || "", compName);

    if (destination === "cloud") {
      // Gather archive into memory and then upload to MEGA
      const { PassThrough } = require("stream");
      const chunks: Buffer[] = [];
      const capture = new PassThrough();
      capture.on("data", (chunk: Buffer) => chunks.push(chunk));
      capture.on("end", async () => {
        try {
          const buffer = Buffer.concat(chunks);
          const folderPath = `Backups/${compName}`;
          const uploaded = await uploadBufferToMega(
            buffer,
            filename,
            folderPath
          );

          await backupsCol.updateOne(
            { _id: insertedId },
            { $set: { megaFileUrl: uploaded.url } }
          );

          await onFinish();
        } catch (e) {
          await onError(e);
        }
      });

      archive.pipe(capture);
      archive.finalize();

      // Respond JSON after upload completes by waiting for end via a Promise
      await new Promise<void>((resolve, reject) => {
        capture.once("end", () => resolve());
        capture.once("error", (e: any) => reject(e));
      });

      const updated = await (await clientPromise)
        .db()
        .collection("backups")
        .findOne({ _id: insertedId });
      return NextResponse.json({
        ok: true,
        limits: limits?.backupsLimit?.count,
        megaFileUrl: (updated as any)?.megaFileUrl,
      });
    } else {
      // Default: stream the zip as a downloadable response
      const passthrough = new (require("stream").PassThrough)();
      archive.pipe(passthrough);
      archive.on("finish", onFinish);
      archive.finalize();

      const headers = new Headers({
        "Content-Type": "application/zip",
        // Provide both quoted filename and RFC 5987 UTF-8 filename for better browser support
        "Content-Disposition": `attachment; filename="${filename.replace(
          /"/g,
          '\\"'
        )}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      });
      // @ts-ignore - Node Readable to web stream
      return new Response(passthrough as any, { headers });
    }
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message || "Failed to create backup" },
      { status: 500 }
    );
  }
}
