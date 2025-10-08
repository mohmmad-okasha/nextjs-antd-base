"use client";

import React, { useEffect, useState } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import { LanguageProvider } from "./context/languageContext";
import { ThemeProvider } from "./context/themeContext";
import ThemeConsumer from "./components/ThemeConsumer";
import SessionProvider from "./components/SessionProvider";
import { useSession } from "next-auth/react";
import {
  ConfigProvider,
  theme as antdTheme,
  Layout,
  Menu,
  Flex,
  Typography,
  Switch,
  Dropdown,
  Avatar,
  Button,
  Drawer,
  MenuProps,
  Modal,
  FloatButton,
  Divider,
} from "antd";
import {
  DashboardOutlined,
  UserOutlined,
  SettingOutlined,
  LogoutOutlined,
  MenuOutlined,
  PieChartOutlined,
  UnorderedListOutlined,
  EyeOutlined,
  FileOutlined,
  DeleteOutlined,
  BellOutlined,
  FileZipOutlined,
  UploadOutlined,
  CloudUploadOutlined,
  PlusOutlined,
  ThunderboltOutlined,
  MoonOutlined,
  SunOutlined,
  DatabaseOutlined,
} from "@ant-design/icons";
import { signOut } from "next-auth/react";
import styles from "./page.module.css";
import { useLanguage } from "./context/languageContext";
import { useTheme } from "./context/themeContext";
import LoginPage from "./login/page";
import Signup from "./signup/page";
import { usePathname } from "next/navigation";
import { useRouter } from "next/navigation";
import ResetPassword from "./reset-password/page";
import NotificationBell from "./components/NotificationBell";
import notify from "@/lib/notify";
import { getCompStatus } from "@/lib/api-helpers";
import { formatDateTime } from "@/lib/datetime";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const { Header, Sider, Content } = Layout;

function RootLayoutContent({ children }: { children: React.ReactNode }) {
  // ملاحظة: هذه المكوّن مسؤول عن إطار التطبيق العام (Side / Header / Content)
  // ويُطبّق السلوك المتجاوب (Responsive) واللغة (RTL/LTR) والوضع الليلي/النهاري.
  const { data: session, status } = useSession();
  const { lang, setLang, t } = useLanguage();
  const [collapsed, setCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);

  const { mode, setMode } = useTheme();
  const { token } = antdTheme.useToken();
  const pathname = usePathname();
  const router = useRouter();
  const [logoUrl, setLogoUrl] = useState<string>("");
  const [modal, contextHolder] = Modal.useModal();
  const [lastBackup, setLastBackup] = useState<{
    createdAt: string;
    status: string;
  } | null>(null);

  // Persist user preferences (language/theme) to backend
  //const saveUserPrefs = async (payload: Partial<{ language: string; theme: "light" | "dark" }>) => {
  //   try {
  //     await fetch("/api/account/settings", {
  //       method: "PUT",
  //       headers: { "Content-Type": "application/json" },
  //       body: JSON.stringify(payload),
  //     });
  //   } catch {
  //     // ignore persistence errors to avoid blocking UI
  //   }
  // };

  // Fetch last backup information
  useEffect(() => {
    const fetchLastBackup = async () => {
      try {
        const response = await fetch("/api/backups/last");
        const data = await response.json();
        if (data.lastBackup) {
          setLastBackup(data.lastBackup);
        }
      } catch (error) {
        console.error("Error fetching last backup:", error);
      }
    };

    if (session) {
      fetchLastBackup();
    }
  }, [session]);

  // Check company subscription status and force logout if not active
  useEffect(() => {
    if (!session) return;
    const checkSubscription = async () => {
      try {
        const res = await fetch("/api/account/subscription", { method: "GET" });
        const data = await res.json().catch(() => ({}));
        const status = String(data?.status || "")
          .trim()
          .toLowerCase();
        if (status && status !== "active") {
          //stop all elements
          document.body.style.overflow = "hidden";
          const message =
            lang === "ar"
              ? "اشتراك الشركة غير مفعل يرجى التواصل مع الدعم الفني. سيتم تسجيل خروجك الآن."
              : "Your company subscription is not active. Please contact support. You will be logged out.";
          notify.error(message, { showConfirmButton: false, timer: 3000 });
          setTimeout(() => signOut(), 2500);
        }
      } catch (e) {
        // Silently ignore subscription check failures so as not to block UI
      }
    };
    checkSubscription();
  }, [session, lang]);

  // Auto logout if the browser was closed for longer than sessionTimeout
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    const checkLastClosed = async () => {
      try {
        // Fetch user/company settings to read sessionTimeout (in minutes)
        const res = await fetch("/api/account/me", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ q: "all" }),
        });
        const data = await res.json().catch(() => ({} as any));
        if (cancelled) return;
        const company = (data as any)?.company || {};
        const timeoutMinutesRaw = Number(company?.sessionTimeout);
        // Default timeout if not configured: 60 minutes
        const timeoutMinutes =
          Number.isFinite(timeoutMinutesRaw) && timeoutMinutesRaw > 0
            ? timeoutMinutesRaw
            : 60;
        const lastClosedStr = localStorage.getItem("lastClosedAt");
        const lastClosedAt = lastClosedStr ? parseInt(lastClosedStr, 10) : NaN;
        if (!Number.isFinite(lastClosedAt)) return;
        const elapsedMs = Date.now() - lastClosedAt;
        //auto logout
        if (elapsedMs > /*timeoutMinutes*/ 60 * 30 * 1000) {
          const msg =
            lang === "ar"
              ? "لقد تم إغلاق المتصفح لفترة طويلة. سيتم تسجيل خروجك الآن."
              : "The app was closed for too long. You will be logged out now.";
          notify.info(msg, { showConfirmButton: false, timer: 4000 });
          setTimeout(() => signOut(), 4000);
        }
      } catch {
        // ignore
      }
    };
    checkLastClosed();
    return () => {
      cancelled = true;
    };
  }, [session, lang]);

  // Track when the tab/window is closed or hidden to record lastClosedAt
  useEffect(() => {
    const saveTimestamp = () => {
      try {
        localStorage.setItem("lastClosedAt", String(Date.now()));
      } catch {}
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        saveTimestamp();
      }
    };
    window.addEventListener("beforeunload", saveTimestamp);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("beforeunload", saveTimestamp);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  // Fetch company logo
  useEffect(() => {
    const fetchLogo = async () => {
      try {
        const response = await fetch("/api/account/me", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ q: "logo" }),
        });
        const data = await response.json();
        if (data.logo) {
          setLogoUrl(data.logo);
        }
      } catch (error) {
        console.error("Error fetching logo:", error);
      }
    };

    if (session) {
      fetchLogo();
    }
  }, [session]);
  // Widths used by Ant Design Sider (default width 200, collapsed 80)
  const siderWidth = collapsed ? 80 : 200;

  // اكتشاف حجم الشاشة لتفعيل السلوك المتجاوب: يعرض Drawer في الموبايل وSider في الشاشات الكبيرة
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768); // Mobile threshold
    };
    window.addEventListener("resize", handleResize);
    handleResize(); // Run on mount
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const preventRightClick = (e: any) => {
      e.preventDefault();
    };

    document.addEventListener("contextmenu", preventRightClick);

    return () => {
      document.removeEventListener("contextmenu", preventRightClick);
    };
  }, []);

  if (status === "loading") {
    return null; // أثناء فحص الجلسة: يمكن عرض مؤقّت تحميل (Spinner) إن لزم
  }
  if (pathname === "/signup") {
    return <Signup />;
  }
  if (pathname === "/reset-password") {
    return <ResetPassword />;
  }
  if (!session || pathname === "/login") {
    // منطق المصادقة: إذا لم توجد جلسة أو كنا في /login، نعرض صفحة تسجيل الدخول
    return <LoginPage />;
  }

  type MenuItem = Required<MenuProps>["items"][number];
  // عناصر القائمة الجانبية: يتم توليدها ديناميكيًا حسب نوع المستخدم والصلاحيات
  const role = (session?.user as any)?.userType as string | undefined;
  const isAdmin = role === "admin" || role === "superadmin";
  const isViewer = role === "viewer";
  const items: MenuItem[] = [
    {
      key: "/",
      icon: <PieChartOutlined />,
      label: t.dashboard,
      onClick: () => router.push("/"),
    },
    {
      key: "/backups",
      icon: <FileZipOutlined />,
      label: t.backups,
      onClick: () => router.push("/backups"),
    },

    // only admins can access admin-only pages
    ...(isAdmin
      ? [
          {
            key: "/users",
            icon: <UserOutlined />,
            label: t.users,
            onClick: () => router.push("/users"),
          },
          {
            key: "/logs",
            icon: <EyeOutlined />,
            label: t.logs,
            onClick: () => router.push("/logs"),
          },
          {
            key: "/settings",
            icon: <SettingOutlined />,
            label: t.settings,
            onClick: () => router.push("/settings"),
          },
        ]
      : []),
    // owner admin: show Admin panel
    ...((session?.user as any)?.userType === "superadmin"
      ? [
          {
            key: "/admin",
            icon: <SettingOutlined />,
            label: "Admin",
            onClick: () => router.push("/admin"),
          },
          {
            key: "/admin/notifications",
            icon: <BellOutlined />,
            label: t.notifications || "Notifications",
            onClick: () => router.push("/admin/notifications"),
          },
        ]
      : []),
    {
      key: "/logout",
      icon: <LogoutOutlined />,
      label: t.logout,
      onClick: () => {
        modal.confirm({
          title: t.logout || "Logout",
          okText: t.yes || "نعم",
          cancelText: t.no || "لا",
          zIndex: 2000,
          onOk: () => signOut(),
        });
      },
    },
    {
      key: "/backups/last",
      //if lastBackup is older than 24 hours, color is red else green
      icon: (
        <DatabaseOutlined
          style={{
            color:
              new Date(lastBackup?.createdAt || "").getTime() <
              new Date().getTime() - 24 * 60 * 60 * 1000
                ? "red"
                : "green",
          }}
        />
      ),
      label: (
        <div style={{ textAlign: "center" }}>
          <br />
          <div style={{ cursor: "default", fontSize: "11px" }}>{t.lastBackup}</div> <br />
          <div style={{ cursor: "default", fontSize: "11px" }}>
            {" "}
            {formatDateTime(lastBackup?.createdAt)}
          </div>
        </div>
      ),
      disabled: true,
      style: {
        //move to bottom of the menu
        marginTop: "60px",
        cursor: "default",
        fontSize: "11px",
        height: "auto",
        lineHeight: "1",
        // padding: "0",
      },
    },
  ];

  // Dropdown menu items (use items API instead of deprecated children)
  // قائمة المستخدم المنسدلة في الـ Header: تبديل الوضع واللغة وتسجيل الخروج
  const dropdownItems: MenuProps["items"] = [
    {
      //user name
      key: "user",
      icon: <UserOutlined />,
      label: session?.user?.name,
    },
    // Settings only for admin
    ...(isAdmin
      ? [
          {
            key: "settings",
            icon: <SettingOutlined />,
            label: t.settings,
            onClick: () => router.push("/settings"),
          } as any,
        ]
      : []),
    {
      key: "lang",
      icon: (
        <span role='img' aria-label='lang'>
          🌐
        </span>
      ),
      label: t.switchTo,
      onClick: async () => {
        const newLang = lang === "en" ? "ar" : "en";
        setLang(newLang);
        //await saveUserPrefs({ language: newLang });
      },
    },
    { type: "divider" },
    {
      key: "logout",
      icon: <LogoutOutlined />,
      label: <span style={{ color: "#ff4d4f" }}>{t.logout}</span>,
      onClick: () => {
        modal.confirm({
          title: t.logout || "Logout",
          okText: t.yes || "نعم",
          cancelText: t.no || "لا",
          zIndex: 2000,
          onOk: () => signOut(),
        });
      },
    },
  ];

  const handleQuickAddDept = () => {
    // Navigate to Departments and auto-open Add modal
    try {
      router.push("/departments?action=add");
    } catch {
      window.location.href = "/departments?action=add";
    }
  };

  const handleQuickBackup = async () => {
    try {
      notify.info(t.inProgress || "In Progress");
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: "quick backup", destination: "cloud" }),
      });
      if (res.headers.get("content-type")?.includes("application/zip")) {
        // If server streamed a ZIP (local), trigger download
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `backup_${Date.now()}.zip`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        notify.success(t.saved || "Saved successfully");
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Backup failed");
      notify.success(t.saved || "Saved successfully");
      try {
        router.push("/backups");
      } catch {
        window.location.href = "/backups";
      }
    } catch (e: any) {
      notify.error(e?.message || t.error || "Error");
    }
  };

  return (
    // تطبيق اتجاه الصفحة (RTL/LTR) على مستوى Ant Design حسب اللغة المختارة
    <ConfigProvider direction={lang === "ar" ? "rtl" : "ltr"}>
      {contextHolder}
      <Layout
        // تغطية كامل ارتفاع الشاشة واستخدام نفس الاتجاه في عناصر الـ Layout
        style={{
          direction: lang === "ar" ? "rtl" : "ltr",
          minHeight: "100dvh",
        }}>
        {isMobile ? (
          <>
            <Button
              icon={<MenuOutlined />}
              onClick={() => setDrawerVisible(true)}
              style={{
                width: 40,
                height: 40,
                position: "fixed",
                opacity: 0.8,
                top: 10,
                // تبديل موضع زر القائمة حسب اتجاه اللغة
                left: lang === "en" ? 15 : "auto",
                right: lang === "ar" ? 15 : "auto",
                zIndex: 1000,
                //background: "#098290",
                border: "none",
              }}
            />
            <Drawer
              title={
                <div style={{ textAlign: "center" }}>
                  <Typography.Title level={3} style={{ margin: 0 }}></Typography.Title>
                  {/*<Image src={logo} alt="Logo" width={80} height={40} />*/}
                </div>
              }
              placement={lang === "en" ? "left" : "right"}
              closable
              onClose={() => setDrawerVisible(false)}
              open={drawerVisible}
              width={"100vw"}
              style={{
                background: "linear-gradient(180deg, #0a97a1, #056b7b)",
              }}>
              <Menu
                theme='dark'
                mode='inline'
                items={items}
                defaultSelectedKeys={[pathname]}
                style={{
                  background: "transparent",
                  color: "#fff",
                }}
                //on click on menu item close the drawer
                onClick={() => setDrawerVisible(false)}
              />
            </Drawer>
          </>
        ) : (
          <Sider
            collapsible
            theme={mode === "dark" ? "dark" : "light"}
            collapsed={collapsed}
            onCollapse={setCollapsed}
            style={{
              paddingTop: "20px",
              padding: 0,
              direction: lang === "ar" ? "rtl" : "ltr",
              background: token.colorBgContainer,
              height: "100dvh",
              position: "fixed",
              top: 0,
              bottom: 0,
              left: lang === "en" ? 0 : "auto",
              right: lang === "ar" ? 0 : "auto",
              zIndex: 100,
              overflow: "hidden",
              // ملاحظة تصميمية: تدوير الزوايا يختلف حسب اتجاه اللغة ليتماشى بصرياً مع الحواف
              borderTopLeftRadius: lang === "ar" ? 25 : 0,
              borderBottomLeftRadius: lang === "ar" ? 25 : 0,
              borderTopRightRadius: lang === "en" ? 25 : 0,
              borderBottomRightRadius: lang === "en" ? 25 : 0,
            }}>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                height: "100%",
                overflow: "hidden",
              }}>
              {/* Logo Container */}
              <div
                style={{
                  padding: "16px",
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  minHeight: "64px",
                }}>
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt='Company Logo'
                    style={{
                      maxHeight: "40px",
                      maxWidth: "80%",
                      objectFit: "contain",
                    }}
                  />
                ) : (
                  <div style={{ height: "40px" }} />
                )}
              </div>

              {/* Menu */}
              <div style={{ flex: 1, overflowY: "auto" }}>
                <Menu
                  mode='inline'
                  items={items}
                  defaultSelectedKeys={[pathname]}
                  style={{
                    padding: "8px 0",
                    background: token.colorBgContainer,
                    color: token.colorText,
                    borderRight: 0,
                  }}
                  theme={mode === "dark" ? "dark" : "light"}
                />
              </div>
            </div>
          </Sider>
        )}

        <Layout
          // تعويض مساحة القائمة الجانبية بتغيير الهوامش حسب اتجاه اللغة وحالة الطيّ
          style={{
            marginLeft: !isMobile && lang === "en" ? siderWidth : 0,
            marginRight: !isMobile && lang === "ar" ? siderWidth : 0,
            transition: "margin 0.2s ease",
          }}>
          <Header
            style={{
              background: "#0000",
              padding: 0,
              height: 55,
              textAlign: "right",
            }}>
            <Flex
              justify='space-between'
              align='center'
              style={{ paddingInline: isMobile ? 12 : 24, minHeight: 64 }}>
              <Typography.Title level={3} style={{ margin: 0 }}></Typography.Title>
              {/* قائمة المستخدم: تبديل الثيم، تغيير اللغة، وتسجيل الخروج */}
              <Flex align='center' gap={12}>
                {/* <Switch
                  size='small'
                  checkedChildren='🌙'
                  unCheckedChildren='🔆'
                  checked={mode === "dark"}
                  onChange={(checked) => setMode(checked ? "dark" : "light")}
                  //style={{ marginLeft: 8 }}
                /> */}
                <Flex gap={8} align='center'>
                  {mode === "dark" ? (
                    <MoonOutlined
                      onClick={async () => {
                        setMode("light");
                        //await saveUserPrefs({ theme: "light" });
                      }}
                      style={{ fontSize: 18, cursor: "pointer" }}
                    />
                  ) : (
                    <SunOutlined
                      onClick={async () => {
                        setMode("dark");
                        //await saveUserPrefs({ theme: "dark" });
                      }}
                      style={{ fontSize: 18, cursor: "pointer" }}
                    />
                  )}
                </Flex>

                <NotificationBell />
                <Dropdown
                  menu={{ items: dropdownItems }}
                  trigger={["click"]}
                  placement='bottomRight'>
                  <Avatar
                    style={{
                      backgroundColor: token.colorPrimary,
                      cursor: "pointer",
                    }}
                    size='large'>
                    <UserOutlined />
                  </Avatar>
                </Dropdown>
              </Flex>
            </Flex>
          </Header>
          {/* منطقة المحتوى الرئيسية: هوامش وتباعد متغيّر حسب الموبايل/السطح المكتبي */}
          <Content style={{ margin: isMobile ? "8px" : "16px" /* maxHeight: "73%"*/ }}>
            <div
              style={{
                padding: isMobile ? 12 : 24,
                minHeight: 360,
                background: token.colorBgContainer,
                borderRadius: isMobile ? 8 : 15,
                height: "100%", // ارتفاع المحتوى بالنسبة للعنصر الحاوي
              }}>
              {children}
            </div>
          </Content>

          {/* FloatButton Group for Quick Actions (respect RBAC) */}
          {!isViewer && (
            <FloatButton.Group
              trigger='click'
              type='primary'
              style={{ left: lang === "ar" ? 10 : "auto", bottom: 10, opacity: 0.8 }}
              icon={<ThunderboltOutlined />}>
              {/* Add Department: admin & entry */}
              <FloatButton
                tooltip={<div>{t.addDepartment || "Add Department"}</div>}
                icon={<PlusOutlined />}
                onClick={handleQuickAddDept}
              />
              {/* Backup: admin only */}
              {isAdmin && (
                <FloatButton
                  tooltip={<div>{t.createBackup || "Create Backup"}</div>}
                  icon={<CloudUploadOutlined />}
                  onClick={handleQuickBackup}
                />
              )}
            </FloatButton.Group>
          )}
        </Layout>
      </Layout>
    </ConfigProvider>
  );
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang='en'>
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        <AntdRegistry>
          {/* ترتيب المزوّدات (Providers): جلسة المستخدم ثم الثيم ثم اللغة،
              و"ThemeConsumer" لتطبيق إعدادات Ant Design على مستوى التطبيق */}
          <SessionProvider>
            <ThemeProvider>
              <LanguageProvider>
                <ThemeConsumer>
                  <RootLayoutContent>{children}</RootLayoutContent>
                </ThemeConsumer>
              </LanguageProvider>
            </ThemeProvider>
          </SessionProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
