import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import clientPromise from "@/lib/mongodb";
import { ObjectId } from "mongodb";
import { saveLog } from "@/lib/logs";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCompanyData, getLimitsByPlan } from "@/lib/api-helpers";

export async function GET() {
  try {
    const client = await clientPromise;
    const usersCollection = client.db().collection("users");
    const companiesCollection = client.db().collection("companies");
    // Only select needed fields for performance
    const users = await usersCollection.find({}, {
      projection: {
        _id: 0,
        compName: 1,
        userName: 1,
        mobile: 1,
        email: 1,
        userType: 1,
        createdAt: 1,
      }
    }).toArray();
    return NextResponse.json({ users });
  } catch (error: any) {
    return NextResponse.json({ users: [], error: error.message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const client = await clientPromise;
    const usersCollection = client.db().collection("users");
    const { id, creatorUserName, update } = await req.json();

    if (!id || !creatorUserName || !update) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // derive company from creator
    const creator = await usersCollection.findOne(
      { userName: creatorUserName },
      { projection: { _id: 0, compName: 1, userType: 1 } }
    );

    
    if (!creator) {
      return NextResponse.json({ error: "Creator not found" }, { status: 400 });
    }
    if (creator.userType !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const compName = creator?.compName;
    if (!compName) {
      return NextResponse.json({ error: "Creator not found or has no company" }, { status: 400 });
    }

    const userToUpdate = await usersCollection.findOne(
      { _id: new ObjectId(id), compName },
      { projection: { password: 0 } }
    );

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

    if (Object.keys(setDoc).length === 0) {
      return NextResponse.json({ error: "No changes provided" }, { status: 400 });
    }

    const res = await usersCollection.updateOne(
      { _id: new ObjectId(id), compName },
      { $set: setDoc }
    );
    if (res.matchedCount === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    // Build readable before/after for non-sensitive fields
    const before: any = {};
    const after: any = {};
    for (const key of Object.keys(setDoc)) {
      if (key === "password") continue; // don't log passwords
      before[key] = (userToUpdate as any)?.[key];
      after[key] = (setDoc as any)[key];
    }
    await saveLog("User Updated", {
      user: userToUpdate?.userName,
      before,
      after,
    });
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to update user" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const client = await clientPromise;
    const usersCollection = client.db().collection("users");
    const companiesCollection = client.db().collection("companies");
    const { id, creatorUserName } = await req.json();

    if (!id || !creatorUserName) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // find creator's company
    const creator = await usersCollection.findOne(
      { userName: creatorUserName },
      { projection: { _id: 0, compName: 1, userType: 1 } }
    );
    if (!creator) {
      return NextResponse.json({ error: "Creator not found" }, { status: 400 });
    }
    if (creator.userType !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const compName = creator?.compName;
    if (!compName) {
      return NextResponse.json({ error: "Creator not found or has no company" }, { status: 400 });
    }

    // Read the user first to get readable info for logs
    const userToDelete = await usersCollection.findOne({ _id: new ObjectId(id), compName }, { projection: { _id: 1, userName: 1, userType: 1 } });
    // Ensure we delete only from same company
    const res = await usersCollection.deleteOne({ _id: new ObjectId(id), compName });
    if (res.deletedCount === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    await companiesCollection.updateOne({ name: compName }, { $inc: { usersCount: -1 } });
    // Log deletion with readable username
    await saveLog("User Deleted", {
      user: userToDelete?.userName,
      userType: userToDelete?.userType,
    });
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to delete user" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const client = await clientPromise;
    const usersCollection = client.db().collection("users");
    const companiesCollection = client.db().collection("companies");
    const { creatorUserName, newUser } = await req.json();

    const session: any = await getServerSession(authOptions as any);
    const compName = session?.user?.compName as string | undefined;
    const company = await getCompanyData('subscription');
    if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });

    const usersCount = await client.db().collection("users").countDocuments({ compName });
    const limits = await getLimitsByPlan(company.subscription.plan, { usersLimit: 1 });
    if(usersCount >= limits?.usersLimit){
      return NextResponse.json({ error: "Users limit reached - وصلت الحد الاعلى لعدد المستخدمين" }, { status: 400 });
    }


    if (!creatorUserName || !newUser?.userName || !newUser?.password || !newUser?.repeatPassword) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    if (newUser.password !== newUser.repeatPassword) {
      return NextResponse.json(
        { error: "Passwords do not match" },
        { status: 400 }
      );
    }

    // Find the creator to infer company
    const creator = await usersCollection.findOne(
      { userName: creatorUserName },
      { projection: { _id: 0, compName: 1, userType: 1 } }
    );

    if (!creator?.compName) {
      return NextResponse.json(
        { error: "Creator not found or has no company" },
        { status: 400 }
      );
    }
    if (creator.userType !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    //const compName = creator.compName;

    // Basic uniqueness within same company
    const usernameExists = await usersCollection.findOne({ compName, userName: compName+"."+newUser.userName });
    if (usernameExists) {
      return NextResponse.json(
        { error: "Username already exists in this company" },
        { status: 409 }
      );
    }

    const hashedPassword = await hash(newUser.password, 10);

    const doc = {
      compName,
      userName: compName+"."+newUser.userName,
      password: hashedPassword,
      userType: newUser.userType || "entry",
      createdAt: new Date(),
    };

    await usersCollection.insertOne(doc as any);
    // Update company usersCount
    await companiesCollection.updateOne(
      { name: compName },
      { $inc: { usersCount: 1 } }
    );
    // Log creation with readable info (no passwords)
    await saveLog("User Created", {
      user: doc.userName,
      userType: doc.userType,
    });
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to create user" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const client = await clientPromise;
    const usersCollection = client.db().collection("users");
    const { userName } = await req.json();
    // get userData from userName
    const userData = await usersCollection.findOne({ userName }, {
      projection: {
        _id: 0,
        compName: 1,
        userType: 1,
      }
    });
    if (!userData) {
      return NextResponse.json({ users: [], error: "User not found" }, { status: 400 });
    }
    if (userData.userType !== "admin") {
      return NextResponse.json({ users: [], error: "Forbidden" }, { status: 403 });
    }
    const users = await usersCollection.find({ compName: userData?.compName /*, userName: { $ne: userName } */ }, {
      projection: {
        _id: 1,
        compName: 1,
        userName: 1,
        mobile: 1,
        email: 1,
        userType: 1,
        createdAt: 1,
      }
    }).toArray();
    return NextResponse.json({ users });
  } catch (error: any) {
    return NextResponse.json({ users: [], error: error.message }, { status: 500 });
  }
}
