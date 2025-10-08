"use client";
import { useLanguage } from "../context/languageContext";
import { useTheme } from "../context/themeContext";
import { theme as antdTheme } from "antd";
import { UserOutlined, LockOutlined, MoonOutlined, SunOutlined } from "@ant-design/icons";
import {
  Button,
  ConfigProvider,
  Flex,
  Form,
  Input,
  Layout,
  Typography,
  Switch,
} from "antd";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import notify from "@/lib/notify";
import type { InputRef } from "antd";

export default function LoginPage() {
  const { lang, setLang, t } = useLanguage();
  const router = useRouter();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rememberMe, setRememberMe] = useState(false);

  // Refs for Enter navigation
  const userRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);

  //load local language
  useEffect(() => {
    const storedLang = localStorage.getItem("lang");
    if (storedLang && (storedLang === "en" || storedLang === "ar")) {
      setLang(storedLang);
    }
  }, []);

  const createBackup = async () => {
    const res = await fetch("/api/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        notes: "auto backup",
        destination: "cloud",
      }),
    });
    console.log(res);
  }

  const handleSubmit = async (values: any) => {
    setLoading(true);
    setError(null);
    // NextAuth expects 'email' for credentials, but your form uses 'userName'. Adjust as needed.
    //sign in with userName and password
    const res = await signIn("credentials", {
      redirect: false,
      userName: values.userName.toLowerCase(),
      password: values.password,
      remember: rememberMe,
    });
    setLoading(false);
    if (res?.error) {
      notify.fire({
        text: res.error === "CredentialsSignin" ? t.loginFailed : res.error,
        icon: "error",
        showConfirmButton: true,
      });
      setError(
        res.error === "CredentialsSignin"
          ? t.requiredUsername + " / " + t.requiredPassword
          : res.error
      );
    } else if (res?.ok) {
      // Trigger backup on server; server can decide whether to skip or proceed
      await createBackup();

      try {
        localStorage.setItem("lastClosedAt", String(Date.now()));
      } catch {}

      // Redirect to home/dashboard
      router.replace("/");
    }
  };

  const { mode, setMode } = useTheme();
  return (
    <ConfigProvider
      direction={lang === "ar" ? "rtl" : "ltr"}
      theme={{
        algorithm:
          mode === "dark"
            ? antdTheme.darkAlgorithm
            : antdTheme.defaultAlgorithm,
      }}
    >
      <Layout
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "100vh",

        }}
      >
        <Flex
          justify="space-between"
          align="center"
          style={{ marginBottom: 16 }}
        >
          <Typography.Title level={3} style={{ margin: 0 }}>
            {t.title}
          </Typography.Title>

        </Flex>
        <Form
          className="responsive-card"
          layout="vertical"
          style={{
            maxWidth: "350px",
            padding: 20,
            direction: lang === "ar" ? "rtl" : "ltr",
          }}
          form={form}
          onFinish={handleSubmit}
        >
          {error && (
            <Form.Item>
              <Typography.Text type="danger">{error}</Typography.Text>
            </Form.Item>
          )}
          <Form.Item
            label={t.userName}
            name="userName"
            rules={[{ required: true, message: t.requiredUsername }]}
          >
            <Input
              ref={userRef}
              prefix={<UserOutlined />}
              placeholder={t.userName}
              onPressEnter={(e) => {
                e.preventDefault();
                passwordRef.current?.focus();
              }}
            />
          </Form.Item>
          <Form.Item
            label={t.password}
            name="password"
            rules={[{ required: true, message: t.requiredPassword }]}
          >
            <Input.Password
              ref={passwordRef}
              prefix={<LockOutlined />}
              placeholder={t.password}
              onPressEnter={(e) => {
                e.preventDefault();
                form.submit();
              }}
            />
          </Form.Item>
          <Flex justify="center" align="center" style={{ margin: 18 }}>
            <Typography.Text>
              <Link href="/reset-password">{t.goToResetPassword}</Link>
            </Typography.Text>
          </Flex>

          <Button
            type="primary"
            htmlType="submit"
            block
            loading={loading}
            disabled={loading}
          >
            {t.login}
          </Button>
        </Form>
        <Flex justify="center" align="center" style={{ marginTop: 18 }}>
          <Typography.Text>
            {t.noAccount} <Link href="/signup">{t.goToSignup}</Link>
          </Typography.Text>
        </Flex>

        <Flex style={{ padding: 16, fontSize: 14 }} gap={8} align='center'>
            {mode === "dark" ? (
              <MoonOutlined
                onClick={async () => {
                  setMode("light");
                }}
                style={{ color: "gray", fontSize: 14, cursor: "pointer" }}
              />
            ) : (
              <SunOutlined
                onClick={async () => {
                  setMode("dark");
                  //await saveUserPrefs({ theme: "dark" });
                }}
                style={{ color: "gray", fontSize: 14, cursor: "pointer" }}
              />
            )}
            <Button
              type="text"
              size="small"
              onClick={() => setLang(lang === "ar" ? "en" : "ar")}
              aria-label="toggle-language"
              style={{ fontSize: 14 }}
            >
              {t.switchTo}
            </Button>
        </Flex>

      </Layout>
    </ConfigProvider>
  );
}
