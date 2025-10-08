import clientPromise from "@/lib/mongodb";
import { NextRequest, NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { saveLog } from "@/lib/logs";

// reset password by mobile number
export async function POST(req: NextRequest) {
  const body = await req.json();
  const { phone, password } = body;
  if (!phone || !password) {
    return NextResponse.json({ error: "Mobile number and password are required" }, { status: 400 });
  }
  try {
    const client = await clientPromise;
    const usersCollection = client.db().collection("users");
    const user = await usersCollection.findOne({ mobile: phone });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    user.password = await hash(password, 10);
    await usersCollection.updateOne({ mobile: phone }, { $set: user });
    // Log readable info (avoid sensitive fields)
    await saveLog("Password Reset", { by: "mobile", mobile: phone });
    return NextResponse.json({ success: true, message: "Password reset successfully", userName: user.userName });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

