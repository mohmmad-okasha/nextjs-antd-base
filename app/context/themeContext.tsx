"use client";
import React, { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { ConfigProvider, theme as antdTheme } from "antd";
import { useSession } from "next-auth/react";

// سياق السمة (الثيم): يتحكم في الوضع الفاتح/الداكن ويطبّق ثيم Ant Design
export type ThemeMode = "light" | "dark";

interface ThemeContextType {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
}

// سياق افتراضي بالقيم الابتدائية
const ThemeContext = createContext<ThemeContextType>({
  mode: "light",
  setMode: () => {},
  toggleMode: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>("light");
  const { data: session } = useSession();

  // تحميل الوضع:
  // - إذا كان المستخدم مسجلاً: اجلب من الخادم
  // - إن لم يكن: استخدم localStorage وإلا تفضيل النظام
  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        if (session) {
          const res = await fetch("/api/account/me", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ q: "theme" }),
          });
          const data = await res.json().catch(() => ({}));
          const serverTheme = data.theme;
          if (!cancelled && (serverTheme === "light" || serverTheme === "dark")) {
            setModeState(serverTheme);
            localStorage.setItem("theme", serverTheme);
            return;
          }
        }
      } catch {}
      // fallback for guests or on error
      const stored = localStorage.getItem("theme");
      if (stored === "light" || stored === "dark") {
        if (!cancelled) setModeState(stored);
      } else {
        const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        if (!cancelled) setModeState(prefersDark ? "dark" : "light");
      }
    };
    init();
    return () => {
      cancelled = true;
    };
  }, [session]);

  // حفظ الوضع الحالي في localStorage
  const persistTheme = async (newMode: ThemeMode) => {
    try {
      if (session) {
        await fetch("/api/account/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ theme: newMode }),
        });
      }
    } catch {}
  };

  const setMode = (newMode: ThemeMode) => {
    setModeState(newMode);
    localStorage.setItem("theme", newMode);
    // حفظ في الخادم إذا كان مسجلاً
    persistTheme(newMode);
  };

  // تبديل سريع بين الوضعين
  const toggleMode = () => {
    setModeState((prev: ThemeMode) => {
      const next: ThemeMode = prev === "light" ? "dark" : "light";
      localStorage.setItem("theme", next);
      // حفظ في الخادم إذا كان مسجلاً
      persistTheme(next);
      return next;
    });
  };

  // عكس الوضع الحالي على عنصر <html> لتسهيل الاستهداف عبر CSS
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-theme", mode);
    }
  }, [mode]);

  return (
    <ThemeContext.Provider value={{ mode, setMode, toggleMode }}>
      <ConfigProvider
        theme={{
          algorithm: mode === "dark" ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
          token: {
            //colorBgBase: "#ebebeb",
            colorPrimary: "#098290", // اللون الأساسي ثابت
            colorLink: "#098290",
            colorText: "#858796",
            //input radius
            borderRadius: 10,
            //btn shadow
            boxShadow: "none",
          },
        }}
      >
        {children}
      </ConfigProvider>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  // Hook مساعد لاستهلاك سياق الثيم داخل المكونات
  return useContext(ThemeContext);
}

const isMobile = () => {
  return window.innerWidth <= 768;
}

export const formStyle = () => {
  return {
      marginLeft: isMobile() ? 0 : 25,
      marginRight: isMobile() ? 0 : 25,
      marginBottom: 25,
      marginTop: 25,
  };
}

export const modalSpaceStyle = () => {
  return {
    width: "100%",
      paddingLeft: isMobile() ? 0 : 25,
      paddingRight: isMobile() ? 0 : 25,
      paddingBottom: 25,
      paddingTop: 25,
  };
}

