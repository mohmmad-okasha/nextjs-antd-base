import { NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

import { hash } from "bcryptjs";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/api-helpers";
import { saveLog } from "@/lib/logs";

export async function POST(req: Request) {
  // a super admin should be able to get users for any company
  const session = await getServerSession(authOptions);
  if ((session?.user as any)?.userType !== "superadmin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { companyId } = await req.json();
    if (!companyId) {
      return NextResponse.json({ error: "companyId is required" }, { status: 400 });
    }

    const db = await getDb();
    const companies = await db.collection("companies").find({}).toArray();
    const company = companies.find(c => c._id.toString() === companyId);
    if (!company) {
        return NextResponse.json({ error: "Company not found" }, { status: 404 });
    }

    const users = await db.collection("users").find({ compName: company.name }).toArray();

    return NextResponse.json({ users });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(req: Request) {
     const session = await getServerSession(authOptions);
     if ((session?.user as any)?.userType !== "superadmin") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const { companyId, newUser } = await req.json();
        if (!companyId || !newUser?.userName || !newUser?.password) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const db = await getDb();
        const companiesCollection = db.collection("companies");
        const usersCollection = db.collection("users");

        const company = await companiesCollection.findOne({ _id: new ObjectId(companyId) });
        if (!company) {
            return NextResponse.json({ error: "Company not found" }, { status: 404 });
        }

        const hashedPassword = await hash(newUser.password, 10);
        const doc = {
            compName: company.name,
            userName: `${company.name}.${newUser.userName}`,
            password: hashedPassword,
            userType: newUser.userType || "entry",
            createdAt: new Date(),
        };

        await usersCollection.insertOne(doc as any);
        await companiesCollection.updateOne({ _id: new ObjectId(companyId) }, { $inc: { usersCount: 1 } });

        // Log admin user creation
        await saveLog("User Created", {
          user: doc.userName,
          userType: doc.userType,
          company: company.name,
        }, "system", company.name);

        return NextResponse.json({ ok: true });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function PATCH(req: Request) {
     const session = await getServerSession(authOptions);
     if ((session?.user as any)?.userType !== "superadmin") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const { id, update } = await req.json();
        if (!id || !update) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const db = await getDb();
        const usersCollection = db.collection("users");

        const setDoc: any = {};
        if (update.userType) setDoc.userType = update.userType;
        if (update.password) {
            const hashed = await hash(update.password, 10);
            setDoc.password = hashed;
        }

        const res = await usersCollection.updateOne({ _id: new ObjectId(id) }, { $set: setDoc });
        if (res.matchedCount === 0) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        // Log admin user update
        await saveLog("User Updated", {
          id,
          update: setDoc,
        }, "system");

        return NextResponse.json({ ok: true });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function DELETE(req: Request) {
     const session = await getServerSession(authOptions);
     if ((session?.user as any)?.userType !== "superadmin") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const { id } = await req.json();
        if (!id) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const db = await getDb();
        const usersCollection = db.collection("users");
        const companiesCollection = db.collection("companies");

        const user = await usersCollection.findOne({_id: new ObjectId(id)});
        if (!user) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        const res = await usersCollection.deleteOne({ _id: new ObjectId(id) });
        if (res.deletedCount === 0) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        await companiesCollection.updateOne({ name: user.compName }, { $inc: { usersCount: -1 } });
        // Log admin user deletion
        await saveLog("User Deleted", {
          id,
          user: user.userName,
          company: user.compName,
        }, "system", user.compName);

        return NextResponse.json({ ok: true });

    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}