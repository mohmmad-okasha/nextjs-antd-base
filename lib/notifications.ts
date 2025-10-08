import clientPromise from "@/lib/mongodb";
import { ObjectId } from "mongodb";
import { NotificationDoc } from "@/types/notifications";
import { getDb } from "./api-helpers";

export async function insertNotification(n: Omit<NotificationDoc, "_id" | "createdAt" | "readAt"> & { createdAt?: Date; readAt?: Date | null }) {
  const db = await getDb();
  const doc: NotificationDoc = {
    ...n,
    createdAt: n.createdAt ?? new Date(),
    readAt: n.readAt ?? null,
  };
  const res = await db.collection("notifications").insertOne(doc as any);
  return { ...doc, _id: res.insertedId };
}

export async function listNotificationsByUser(userId: string, limit = 20) {
  const db = await getDb();
  const notifications = await db
    .collection("notifications")
    .find({ userId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();
  const unreadCount = await db.collection("notifications").countDocuments({ userId, readAt: null });
  return { notifications, unreadCount };
}

export async function markNotificationRead(userId: string, id: string) {
  const db = await getDb();
  await db
    .collection("notifications")
    .updateOne({ _id: new ObjectId(id), userId }, { $set: { readAt: new Date() } });
}

export async function markAllNotificationsRead(userId: string) {
  const db = await getDb();
  await db.collection("notifications").updateMany({ userId, readAt: null }, { $set: { readAt: new Date() } });
}
