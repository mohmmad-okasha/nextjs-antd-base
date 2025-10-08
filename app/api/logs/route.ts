import { NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { saveLog } from "@/lib/logs";
import { getDb, getUserType } from "@/lib/api-helpers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

// Helper moved to '@/lib/logs'

export async function POST(req: Request) {
  try {
    // allow admin or superadmin
    const role = await getUserType();
    if (role !== "admin" && role !== "superadmin") {
      return NextResponse.json({ logs: [], error: "Forbidden" }, { status: 403 });
    }

    const db = await getDb();
    const logsCollection = db.collection("logs");
    const usersCollection = db.collection("users");
    const { userName, dateRange, requesterUserName, q, limit, compNameOverride } = await req.json();

    // derive company context
    let compName: string | undefined;
    if (role === "superadmin" && compNameOverride) {
      compName = String(compNameOverride);
    } else {
      if (!requesterUserName) {
        return NextResponse.json({ logs: [], error: "Missing requester" }, { status: 400 });
      }
      const requester = await usersCollection.findOne(
        { userName: requesterUserName },
        { projection: { _id: 0, compName: 1, userType: 1 } }
      );
      if (!requester) {
        return NextResponse.json({ logs: [], error: "Requester not found" }, { status: 400 });
      }
      if (requester.userType !== "admin" && requester.userType !== "superadmin") {
        return NextResponse.json({ logs: [], error: "Forbidden" }, { status: 403 });
      }
      compName = requester.compName;
      if (!compName) {
        return NextResponse.json({ logs: [], error: "Requester has no company" }, { status: 400 });
      }
    }
    

    const query: any = { compName };
    // Build allowed usernames list for this company to avoid regex mismatch issues
    // const companyUsers = await usersCollection
    //   .find({ compName }, { projection: { _id: 0, userName: 1 } })
    //   .toArray();
    // const allowedUsernames = companyUsers.map((u: any) => u.userName);

    // Restrict to same company; if a user is specified, normalize and match exactly
    if (userName) {
      query.userName = userName
    } 
    // else {
    //   query.userName = { $in: allowedUsernames };
    // }
    if (dateRange && dateRange.length === 2) {
      query.timestamp = {
        $gte: new Date(dateRange[0]),
        $lte: new Date(dateRange[1]),
      };
    }

    let logs : any[] = [];
    if (limit) {
      //get only limit logs and except logs with action "Login" or "Logout"
      logs = await logsCollection.find({ ...query, action: { $nin: ["Login", "Logout"] } }).sort({ timestamp: -1 }).limit(limit).toArray();
    }else{
    logs = await logsCollection.find (query).sort({ timestamp: -1 }).toArray();
    }
    // Optional keyword filter (simple in-memory filter for flexibility)
    if (q && typeof q === "string" && q.trim()) {
      const needle = q.trim().toLowerCase();
      logs = logs.filter((log: any) => {
        try {
          const hay = JSON.stringify({
            userName: log.userName,
            action: log.action,
            details: log.details,
            timestamp: log.timestamp,
          }).toLowerCase();
          return hay.includes(needle);
        } catch {
          return false;
        }
      });
    }
    return NextResponse.json({ logs });
  } catch (error: any) {
    return NextResponse.json(
      { logs: [], error: error.message },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const {action, details } = await req.json();
    if (!action) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }
    await saveLog(action, details);
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to save log" },
      { status: 500 }
    );
  }
}
