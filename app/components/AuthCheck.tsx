"use client";
import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Flex, Spin } from "antd";

export default function AuthCheck({ children }: { children: React.ReactNode }) {
  // مكوّن حارس للمسارات: يتحقق من جلسة المستخدم ويوجّه لصفحة الدخول إذا لزم
  const { data: session, status } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    // إذا لم يكن هناك مصادقة (بعد انتهاء التحميل) ولم تكن الصفحة الحالية هي login/signup → إعادة توجيه
    if (status === "unauthenticated" && pathname !== "/login" && pathname !== "/signup") {
      router.replace("/login");
    }
  }, [status, router, pathname]);

  // عرض مؤشر التحميل أثناء التحقق من الجلسة
  if (status === "loading") {
    return (
      <Flex justify="center" align="center" style={{ height: "100vh" }}>
      <Spin size='large' />
    </Flex>
    );
  }

  return <>{children}</>;
}
