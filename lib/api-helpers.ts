import { getServerSession } from "next-auth";
import { authOptions } from "./auth";
import clientPromise from "./mongodb";
import { ObjectId } from "mongodb";

// Helper: get company by compName from session
// Usage:
// - getCompanyData() => returns full company doc
// - getCompanyData('subscription') => returns only { subscription }
// - getCompanyData(['subscription','name']) => returns only specified fields
export async function getCompanyData(fields?: string | string[] | Record<string, 0 | 1>) {
  const compName = await getCompName();

  const buildProjection = (sel?: string | string[] | Record<string, 0 | 1>) => {
    if (!sel) return undefined as undefined | Record<string, 0 | 1>;
    if (typeof sel === "string") return { [sel]: 1, _id: 0 } as Record<string, 0 | 1>;
    if (Array.isArray(sel)) {
      const proj: Record<string, 0 | 1> = { _id: 0 };
      for (const k of sel) proj[k] = 1;
      return proj;
    }
    // object projection; ensure _id excluded unless explicitly provided
    return { _id: 0, ...sel } as Record<string, 0 | 1>;
  };

  const client = await clientPromise;
  const company = await client
    .db()
    .collection("companies")
    .findOne({ name: compName }, fields ? { projection: buildProjection(fields) } : undefined);
  if (!company) return { error: "Company not found", status: 404 } as const;
  return company;
}

export async function getCompStatus(){
  const company = await getCompanyData();
  return company.subscription?.status;
}

export async function getUserTheme(){
   const user =await getUserData();
  return (user as any).theme;
 }

export async function getUserLanguage(){
   const user =await getUserData();
  return (user as any).language;
}

// get compName by session
export async function getCompName() {
  const session: any = await getServerSession(authOptions as any);
  const compName = session?.user?.compName as string | undefined;
  if (!compName)
    return { error: "Unauthorized: missing company", status: 401 } as const;
  return compName;
}

// get userData by session
export async function getUserData() {
  const session: any = await getServerSession(authOptions as any);
  const db = await getDb();
  const userData = await db
    .collection("users")
    .findOne({ userName: session?.user?.name });
  if (!userData)
    return { error: "Unauthorized: missing user data", status: 401 } as const;
  return userData;
}

// get usertype by session
export async function getUserType() {
  const session: any = await getServerSession(authOptions as any);
  const userType = session?.user?.userType as string | undefined;
  if (!userType)
    return { error: "Unauthorized: missing user type", status: 401 } as const;
  return userType;
}

// ---------- RBAC helpers ----------
// Admin only actions (e.g., manage users, settings, logs, delete operations)
export async function assertAdminOnly() {
  const ut = await getUserType();
  if ((ut as any)?.error) return ut as any;
  if (ut !== "admin") return { error: "Forbidden", status: 403 } as const;
  return true as const;
}

// Actions that require modification rights (admin or entry); viewer is read-only
export async function assertCanModify() {
  const ut = await getUserType();
  if ((ut as any)?.error) return ut as any;
  if (ut === "viewer") return { error: "Forbidden: read-only user", status: 403 } as const;
  return true as const;
}

// Delete operations are restricted to admin only
export async function assertCanDelete() {
  return await assertAdminOnly();
}

// get company limits
export async function getCompanyLimits() {
  // Get company subscription data using getCompanyData
  const company: any = await getCompanyData('subscription');
  if (company?.error) return company;
  
  const companyPlan = company.subscription?.plan;
  if (!companyPlan) return { error: "Company plan not found", status: 404 } as const;
  
  // Use the new helper function to get limits
  return await getLimitsByPlan(companyPlan);
}

// ---------- Simple & clear reusable helpers ----------

// get Mongo DB instance (easy & safe)
export async function getDb() {
  const client = await clientPromise;
  return client.db();
}

// get session (returns error when missing)
export async function getSessionSafe() {
  const session: any = await getServerSession(authOptions as any);
  if (!session) return { error: "Unauthorized", status: 401 } as const;
  return session;
}

// get company doc with subscription plan only
export async function getCompanyWithPlan() {
  // Backward compatible helper; now implemented via getCompanyData
  return await getCompanyData('subscription');
}

// get files limit number for current company
export async function getFilesLimitNumber() {
  const company: any = await getCompanyWithPlan();
  if (company?.error) return company;
  
  // Use the new helper function to get limits with specific field
  const limits: any = await getLimitsByPlan(company.subscription?.plan, 'filesLimit');
  if (limits?.error) return limits;
  
  return limits.filesLimit as number;
}

// ensure current company is under files limit
export async function assertUnderFilesLimit() {
  const compName = await getCompName();
  if ((compName as any)?.error) return compName as any;
  const db = await getDb();
  const filesCount = await db
    .collection("files")
    .countDocuments({ compName, deletedAt: null });
  const filesLimit: any = await getFilesLimitNumber();
  if (filesLimit?.error) return filesLimit;
  if (typeof filesLimit === "number" && filesCount >= filesLimit)
    return { error: "Files limit reached - وصلت الحد الاعلى لعدد الملفات", status: 400 } as const;
  return true as const;
}

// check if request is multipart/form-data
export function isMultipartRequest(req: Request) {
  const contentType = req.headers.get("content-type") || "";
  return contentType.includes("multipart/form-data");
}

// get formData only if multipart, else return error
export async function getFormDataIfMultipart(req: Request) {
  if (!isMultipartRequest(req))
    return { error: "Expected multipart/form-data", status: 400 } as const;
  return await req.formData();
}

// parse a JSON array form field into string[] (easy & tolerant)
export function parseJsonArrayField(value: unknown): string[] | undefined {
  if (value == null) return undefined;
  try {
    const parsed = JSON.parse(String(value));
    if (Array.isArray(parsed)) return parsed.map((x) => String(x));
  } catch {}
  return undefined;
}

// convert a File/Blob to Buffer (Node runtime)
export async function fileToBuffer(file: File | Blob): Promise<Buffer> {
  const anyFile: any = file as any;
  if (typeof anyFile?.arrayBuffer === "function") {
    return Buffer.from(await anyFile.arrayBuffer());
  }
  return Buffer.from(await new Response(file as any).arrayBuffer());
}

// ---------- Additional reusable helpers for common patterns ----------

// get limits by plan name with specific fields
export async function getLimitsByPlan(plan: string, fields?: string | string[] | Record<string, 0 | 1>) {
  const db = await getDb();
  const buildProjection = (sel?: string | string[] | Record<string, 0 | 1>) => {
    if (!sel) return undefined as undefined | Record<string, 0 | 1>;
    if (typeof sel === "string") return { [sel]: 1, _id: 0 } as Record<string, 0 | 1>;
    if (Array.isArray(sel)) {
      const proj: Record<string, 0 | 1> = { _id: 0 };
      for (const k of sel) proj[k] = 1;
      return proj;
    }
    // object projection; ensure _id excluded unless explicitly provided
    return { _id: 0, ...sel } as Record<string, 0 | 1>;
  };

  const limits = await db
    .collection("limits")
    .findOne(
      { plan },
      fields ? { projection: buildProjection(fields) } : undefined
    );
  if (!limits) return { error: "Limits not found", status: 404 } as const;
  return limits;
}

// get user by specific field and value with projection
export async function getUserByField(field: string, value: any, fields?: string | string[] | Record<string, 0 | 1>) {
  const db = await getDb();
  const buildProjection = (sel?: string | string[] | Record<string, 0 | 1>) => {
    if (!sel) return undefined as undefined | Record<string, 0 | 1>;
    if (typeof sel === "string") return { [sel]: 1, _id: 1 } as Record<string, 0 | 1>;
    if (Array.isArray(sel)) {
      const proj: Record<string, 0 | 1> = { _id: 1 };
      for (const k of sel) proj[k] = 1;
      return proj;
    }
    // object projection; include _id by default
    return { _id: 1, ...sel } as Record<string, 0 | 1>;
  };

  const user = await db
    .collection("users")
    .findOne(
      { [field]: value },
      fields ? { projection: buildProjection(fields) } : undefined
    );
  if (!user) return { error: "User not found", status: 404 } as const;
  return user;
}

// get department by id with specific fields
export async function getDepartmentById(id: string, fields?: string | string[] | Record<string, 0 | 1>) {
  const db = await getDb();
  const buildProjection = (sel?: string | string[] | Record<string, 0 | 1>) => {
    if (!sel) return undefined as undefined | Record<string, 0 | 1>;
    if (typeof sel === "string") return { [sel]: 1, _id: 1 } as Record<string, 0 | 1>;
    if (Array.isArray(sel)) {
      const proj: Record<string, 0 | 1> = { _id: 1 };
      for (const k of sel) proj[k] = 1;
      return proj;
    }
    // object projection; include _id by default
    return { _id: 1, ...sel } as Record<string, 0 | 1>;
  };

  try {
    const department = await db
      .collection("departments")
      .findOne(
        { _id: typeof id === 'string' ? new ObjectId(id) : id },
        fields ? { projection: buildProjection(fields) } : undefined
      );
    if (!department) return { error: "Department not found", status: 404 } as const;
    return department;
  } catch (error) {
    return { error: "Invalid department ID", status: 400 } as const;
  }
}
