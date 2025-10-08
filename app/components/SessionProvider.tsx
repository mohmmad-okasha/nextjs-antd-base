"use client";
import { SessionProvider as NextAuthSessionProvider } from "next-auth/react";

export default function SessionProvider({ children }: { children: React.ReactNode }) {
  // مكوّن غلاف بسيط يوفّر سياق جلسة NextAuth لكامل التطبيق
  return <NextAuthSessionProvider>{children}</NextAuthSessionProvider>;
}
