import { NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ObjectId } from "mongodb";
import { getCompName, getDb, getUserType } from "@/lib/api-helpers";
import { saveLog } from "@/lib/logs";

export async function PUT(req: Request) {

  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = (session.user as any).id as string | undefined;
  const compName = await getCompName();
  const userType = await getUserType();
  if (!userId || !compName) {
    return NextResponse.json({ error: "Invalid session" }, { status: 400 });
  }

  try {
    const { language, sessionTimeout, organizationName, logoUrl, logoPublicId, mobile, theme } = await req.json();
    const db = await getDb();

    // Reflect language/theme changes on users table by userName
    const userSet: any = {};
    if (language) userSet.language = String(language);
    if (theme === "light" || theme === "dark") userSet.theme = theme;
    if (Object.keys(userSet).length > 0) {
      await db.collection("users").updateOne(
        { userName: session?.user?.name },
        { $set: userSet },
        { upsert: false }
      );
    }

    // Always allow user to save their personal prefs
    const userUpdates: any = {};
    if (language) userUpdates.language = String(language);
    if (typeof sessionTimeout === "number") userUpdates.sessionTimeout = sessionTimeout;
    if (theme === "light" || theme === "dark") userUpdates.theme = theme;
    // Optional: update mobile after client-side OTP verification (Firebase on client)
    if (mobile && typeof mobile === "string") {
      // ensure unique across users
      const exists = await db
        .collection("companies")
        .findOne({ mobile, _id: { $ne: new ObjectId(userId) } }, { projection: { _id: 1 } });
      if (exists) {
        return NextResponse.json({ error: "Phone already in use" }, { status: 409 });
      }
      userUpdates.mobile = mobile;
    }

    if (Object.keys(userUpdates).length > 0) {
      await db.collection("companies").updateOne({ name: compName }, { $set: userUpdates });
    }

    saveLog("Settings Updated", {
      user: session?.user?.name,
      userUpdates,
    });

    // Company-level settings for admins only
    if (userType === "admin") {
      const compUpdates: any = {};
      if (organizationName && typeof organizationName === "string" && organizationName.trim()) {
        // Do NOT rename the canonical company name used across the system to avoid breaking userName/paths.
        // Store an editable display name instead.
        compUpdates.displayName = organizationName.trim();
      }
      if (language) compUpdates.language = String(language);
      if (typeof sessionTimeout === "number") compUpdates.sessionTimeout = sessionTimeout;
      if (logoUrl) compUpdates.logoUrl = String(logoUrl);
      if (logoPublicId) compUpdates.logoPublicId = String(logoPublicId);

      if (Object.keys(compUpdates).length > 0) {
        await db.collection("companies").updateOne({ name: compName }, { $set: compUpdates }, { upsert: false });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to save settings" }, { status: 500 });
  }
}
