import { NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ObjectId } from "mongodb";
import { hash } from "bcryptjs";
import { saveLog } from "@/lib/logs";

// SuperAdmin users management per company

export async function POST(req: Request) {
  try {
    const session: any = await getServerSession(authOptions as any);
    if ((session?.user as any)?.userType !== "superadmin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { compName } = await req.json();
    if (!compName) return NextResponse.json({ users: [], error: "Missing compName" }, { status: 400 });

    const client = await clientPromise;
    const users = await client.db().collection("users").find({ compName }, {
      projection: {
        compName: 1,
        userName: 1,
        mobile: 1,
        email: 1,
        userType: 1,
        createdAt: 1,
      }
    }).toArray();
    return NextResponse.json({ users });
  } catch (e: any) {
    return NextResponse.json({ users: [], error: e.message || "Failed" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const session: any = await getServerSession(authOptions as any);
    if ((session?.user as any)?.userType !== "superadmin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { compName, newUser } = await req.json();
    if (!compName || !newUser?.userName || !newUser?.password || !newUser?.repeatPassword) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }
    if (newUser.password !== newUser.repeatPassword) {
      return NextResponse.json({ error: "Passwords do not match" }, { status: 400 });
    }

    const client = await clientPromise;
    const usersCollection = client.db().collection("users");
    const companiesCollection = client.db().collection("companies");

    const username = `${compName}.${newUser.userName}`;
    const exists = await usersCollection.findOne({ compName, userName: username });
    if (exists) return NextResponse.json({ error: "Username already exists in this company" }, { status: 409 });

    const hashed = await hash(newUser.password, 10);
    const doc = {
      compName,
      userName: username,
      password: hashed,
      userType: newUser.userType || "entry",
      createdAt: new Date(),
    };
    await usersCollection.insertOne(doc as any);
    await companiesCollection.updateOne({ name: compName }, { $inc: { usersCount: 1 } });
    await saveLog("User Created (SAdmin)", { user: username, userType: doc.userType });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session: any = await getServerSession(authOptions as any);
    if ((session?.user as any)?.userType !== "superadmin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { compName, id, update } = await req.json();
    if (!compName || !id || !update) return NextResponse.json({ error: "Missing fields" }, { status: 400 });

    const client = await clientPromise;
    const usersCollection = client.db().collection("users");

    const _id = (() => { try { return new ObjectId(id); } catch { return null; } })();
    if (!_id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

    const setDoc: any = {};
    if (update.userType) setDoc.userType = update.userType;
    if (update.password || update.repeatPassword) {
      if (!update.password || !update.repeatPassword) {
        return NextResponse.json({ error: "Missing password fields" }, { status: 400 });
      }
      if (update.password !== update.repeatPassword) {
        return NextResponse.json({ error: "Passwords do not match" }, { status: 400 });
      }
      const hashed = await hash(update.password, 10);
      setDoc.password = hashed;
    }
    if (Object.keys(setDoc).length === 0) return NextResponse.json({ error: "No changes provided" }, { status: 400 });

    const before = await usersCollection.findOne({ _id, compName }, { projection: { userName: 1, userType: 1 } });
    const res = await usersCollection.updateOne({ _id, compName }, { $set: setDoc });
    if (res.matchedCount === 0) return NextResponse.json({ error: "User not found" }, { status: 404 });

    await saveLog("User Updated (SAdmin)", { user: before?.userName, before: { userType: before?.userType }, after: { userType: setDoc.userType } });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const session: any = await getServerSession(authOptions as any);
    if ((session?.user as any)?.userType !== "superadmin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { compName, id } = await req.json();
    if (!compName || !id) return NextResponse.json({ error: "Missing fields" }, { status: 400 });

    const client = await clientPromise;
    const usersCollection = client.db().collection("users");
    const companiesCollection = client.db().collection("companies");

    const _id = (() => { try { return new ObjectId(id); } catch { return null; } })();
    if (!_id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

    const before = await usersCollection.findOne({ _id, compName }, { projection: { userName: 1, userType: 1 } });
    const res = await usersCollection.deleteOne({ _id, compName });
    if (res.deletedCount === 0) return NextResponse.json({ error: "User not found" }, { status: 404 });

    await companiesCollection.updateOne({ name: compName }, { $inc: { usersCount: -1 } });
    await saveLog("User Deleted (SAdmin)", { user: before?.userName, userType: before?.userType });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed" }, { status: 500 });
  }
}
