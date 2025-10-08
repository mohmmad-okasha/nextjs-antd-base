import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import clientPromise from "@/lib/mongodb";
import { compare, hash } from "bcryptjs";
import type { Session } from "next-auth";
import { saveLog } from "@/lib/logs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const session = (await getServerSession(authOptions)) as Session | null;
    if (!session || !session.user?.name) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { currentPassword, newPassword } = await req.json();

    if (!currentPassword || !newPassword) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    if (typeof newPassword !== "string" || newPassword.length < 3) {
      return NextResponse.json({ error: "Password must be at least 3 characters" }, { status: 400 });
    }

    const client = await clientPromise;
    const usersCollection = client.db().collection("users");

    const user = await usersCollection.findOne({ userName: session.user.name });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const isValid = await compare(String(currentPassword), String(user.password));
    if (!isValid) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
    }

    const newHashed = await hash(String(newPassword), 10);
    await usersCollection.updateOne(
      { _id: user._id },
      { $set: { password: newHashed, updatedAt: new Date() } }
    );

    // Log password change
    await saveLog("Password Updated", {
      user: session.user.name,
    });

    return NextResponse.json({ message: "Password updated successfully" }, { status: 200 });
  } catch (error) {
    console.error("Update password error", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
