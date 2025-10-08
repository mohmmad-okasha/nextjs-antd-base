import { NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { hash } from "bcryptjs";
import { saveLog } from "@/lib/logs";
 
export async function POST(req: Request) {
  try {
    //console.log("req", req.json());
    const { userName, compName, email, mobile, password, repeatPassword , userType } = await req.json();
    if (password !== repeatPassword) {
      return NextResponse.json({ message: "Passwords do not match." }, { status: 400 });
    }

    const client = await clientPromise;
    const usersCollection = client.db().collection("users");
    const companiesCollection = client.db().collection("companies");
    
    
    // Check for existing mobile number
    const existingMobile = await usersCollection.findOne({ mobile });
    if (existingMobile) {
      return NextResponse.json({ message: "Mobile number already registered." }, { status: 400 });
    }
    const hashedPassword = await hash(password, 10);
    const result = await usersCollection.insertOne({
      userName:userName.toLowerCase(),
      compName,
      email,
      mobile,
      password: hashedPassword,
      createdAt: new Date(),
      userType:  userType || "admin",
    });
    const companyResult = await companiesCollection.insertOne({
      name: compName,
      mobile: mobile,
      email: email,
      usersCount: 1,
      filesCount: 0,
      ocrCountMonth: 0,
      createdAt: new Date(),
      subscription: {
        plan: "Free",
        periodStart: new Date() ,
        periodEnd: new Date().setMonth(new Date().getMonth() + 1),
        status: "active",
      },
    });
    // Log user and company creation
    await saveLog("User Created", {
      user: userName.toLowerCase(),
      userType: userType || "admin",
      company: compName,
    }, "system", compName);
    await saveLog("Company Created", {
      name: compName,
      plan: "Free",
    }, "system", compName);
    return NextResponse.json({ message: "User created successfully." }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ message: "Internal server error." }, { status: 500 });
  }
}
