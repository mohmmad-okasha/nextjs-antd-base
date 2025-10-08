"use client";
import React from "react";
import { ConfigProvider, theme as antdTheme } from "antd";
import { useTheme } from "../context/themeContext";
import { LanguageProvider } from "../context/languageContext";

export default function ThemeConsumer({ children }: { children: React.ReactNode }) {
  const { mode } = useTheme();
  return (
    <ConfigProvider
      theme={{
        algorithm: mode === "dark" ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
      }}
    >
      <LanguageProvider>{children}</LanguageProvider>
    </ConfigProvider>
  );
}
