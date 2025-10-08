import clientPromise from "@/lib/mongodb";
import { formatDateTime } from "./datetime";
import { getCompanyData, getDb } from "./api-helpers";

/**
 * Scans active files with exDate within [now .. now+days] for a company and creates notifications
 * for all users in that company. Avoids duplicates based on meta.kind=expiry + meta.fileId per user.
 * Returns { considered, inserted }.
 */
export async function scanAndNotifyExpiringFilesForCompany(compName: string, days: number = 7) {
  if (!compName) return { considered: 0, inserted: 0 };
  const daysClamped = Math.max(1, Math.min(90, Number.isFinite(Number(days)) ? Number(days) : 7));

  const db = await getDb();
  const filesCol = db.collection("files");
  const usersCol = db.collection("users");
  const notifsCol = db.collection("notifications");

  const now = new Date();
  const max = new Date(now.getTime() + daysClamped * 24 * 60 * 60 * 1000);
  const nowIso = now.toISOString();
  const maxIso = max.toISOString();

  const files = await filesCol
    .find({
      compName,
      deletedAt: { $exists: false },
      exDate: { $exists: true, $ne: null, $gte: nowIso, $lte: maxIso },
    })
    .project({ _id: 1, fileName: 1, exDate: 1 })
    .toArray();

  if (!files.length) return { considered: 0, inserted: 0 };

  // Load users with their preferred language to localize notifications
  const users = await usersCol
    .find({ compName }, { projection: { _id: 1, language: 1 } })
    .toArray();
  const userIds = users.map((u: any) => String(u._id));
  if (!userIds.length) return { considered: files.length, inserted: 0 };

  // Try to read company default language to use as a fallback
  let companyLang: string | undefined;
  try {
    const companiesCol = db.collection("companies");
    const compDoc = await getCompanyData('language');
    companyLang = compDoc.language;
 
  } catch {}

  let inserted = 0;
  for (const f of files) {
    const fileId = String((f as any)._id);
    const exDate = (f as any).exDate;
    const fileName = (f as any).fileName;
    const makeTitle = (lang?: string) => {
      const l = (lang || companyLang || "ar").toLowerCase();
      return l === "ar" ? "ملف إقترب من تاريخ الانتهاء" : "File expiry approaching";
    };
    const makeMessage = (lang?: string) => {
      const l = (lang || companyLang || "ar").toLowerCase();
      return l === "ar"
        ? `"${fileName}" سينتهي في ${formatDateTime(exDate)} `
        : `"${fileName}" will expire on ${formatDateTime(exDate)}`;
    };
    const urlToOpen = `/files?open=${fileId}`;

    const existing = await notifsCol
      .find(
        { userId: { $in: userIds }, "meta.kind": "expiry", "meta.fileId": fileId },
        { projection: { userId: 1 } }
      )
      .toArray();
    const existingSet = new Set(existing.map((e: any) => String(e.userId)));

    const docs = users
      .filter((u: any) => !existingSet.has(String(u._id)))
      .map((u: any) => ({
        userId: String(u._id),
        compName,
        title: makeTitle(u.language),
        message: makeMessage(u.language),
        url: urlToOpen,
        type: "warning",
        createdAt: new Date(),
        readAt: null,
        meta: { kind: "expiry", fileId, repeat: "once" },
      }));

    if (docs.length) {
      const res = await notifsCol.insertMany(docs as any);
      inserted += res.insertedCount || docs.length;
    }
  }

  return { considered: files.length, inserted };
}
