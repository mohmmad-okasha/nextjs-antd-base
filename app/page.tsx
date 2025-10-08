"use client";
import React, { useEffect, useState, useCallback, useRef } from "react";
import { useTheme } from "./context/themeContext";
import {
  ConfigProvider,
  theme as antdTheme,
  Card,
  Row,
  Col,
  Typography,
  Tag,
  Flex,
  Spin,
  Alert,
  Button,
  Result,
  Space,
  List,
  Avatar,
  Empty,
  Timeline,
  Modal,
  Input,
  FloatButton,
} from "antd";
import {
  ReloadOutlined,
  CalendarOutlined,
  FileTextOutlined,
  ClockCircleOutlined,
  UploadOutlined,
  EditOutlined,
  DeleteOutlined,
  PlusOutlined,
  SafetyOutlined,
} from "@ant-design/icons";
import { useSession } from "next-auth/react";
import dayjs from "dayjs";
import { DatePicker } from "antd";
const { RangePicker } = DatePicker;
import {
  ResponsiveContainer,
  RadialBarChart,
  RadialBar,
  PolarAngleAxis,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from "recharts";
import { useLanguage } from "./context/languageContext";
import { formatDateTime } from "@/lib/datetime";
import notify from "@/lib/notify";
import { useRouter } from "next/navigation";

interface UploadStats {
  day: string;
  files: number;
  date: Date;
}

interface RecentActivityItem {
  id: string;
  type: "upload" | "edit" | "delete" | "other";
  title: string;
  user?: string;
  when: string; // ISO string
  details?: string;
}

export default function Home() {
  const [modal, contextHolder] = Modal.useModal();
  const [uploadsOverTime, setUploadsOverTime] = useState<UploadStats[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState([
    dayjs().subtract(7, "day").startOf("day"),
    dayjs().endOf("day"),
  ]);

  const handleDateRangeChange = (dates: any) => {
    if (dates && dates[0] && dates[1]) {
      setDateRange([dates[0], dates[1]]);
    }
  };
  // لوحة التحكم الرئيسية: تعرض إحصائيات الشركة (الخطة/المستخدمين/الملفات)
  // مع مؤشرات ورسوم بيانية بسيطة. لا تغييرات وظيفية هنا، فقط توثيق.
  const { mode } = useTheme();
  const { token } = antdTheme.useToken();
  const { data: session } = useSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<{
    plan: string;
    users: { used: number; limit: number };
    name?: string;
  } | null>(null);
  const { lang, t } = useLanguage();
  const router = useRouter();

  const users = stats?.users || { used: 0, limit: 0 };

  const plan = { name: stats?.plan || "Free", color: token.colorPrimary };

  // منطق الجلب: يجلب الإحصائيات من واجهة /api/company/stats عند التحميل أو تغيّر المستخدم
  // يتعامل مع أخطاء الاستجابة (بما فيها رد غير JSON) ويضبط حالات التحميل والخطأ
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const userName = (session?.user as any)?.name as string | undefined;
        const url = userName
          ? `/api/company/stats?userName=${encodeURIComponent(userName)}`
          : "/api/company/stats";
        const res = await fetch(url, {
          cache: "no-store",
          credentials: "include",
        });
        let data: any = null;
        try {
          data = await res.json();
        } catch {
          throw new Error("Non-JSON response from stats API");
        }
        if (!res.ok) throw new Error(data?.error || "Failed to load stats");
        if (mounted) {
          setStats(data);
          setError(null);
        }
      } catch (e: any) {
        if (mounted) setError(e?.message || "Failed to load stats");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [session?.user]);

  // بيانات الرسم لمؤشر المستخدمين: قطاع مستخدم مقابل المتبقي
  const usersData = [
    {
      name: " " + t.used + " " + users.used,
      value: users.used,
      fill: token.colorError,
    },
    {
      name: " " + t.remaining + " " + Math.max(users.limit - users.used, 0),
      value: Math.max(users.limit - users.used, 0),
      fill: token.colorPrimary,
    },
  ];

  const pieColors = [
    token.colorPrimary,
    token.colorSuccess,
    token.colorWarning,
    token.colorInfo,
    token.colorError,
    token.colorTextSecondary,
  ];

  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  // Recent Activity state and fetcher (fix: previously missing)
  const [recentActivities, setRecentActivities] = useState<RecentActivityItem[]>([]);
  const [recentLoading, setRecentLoading] = useState<boolean>(false);
  const [recentError, setRecentError] = useState<string | null>(null);

  // Helpers to detect file types
  const isPdfType = (type?: string) => {
    const t = String(type || "").toLowerCase();
    return t === "application/pdf" || t.includes("pdf");
  };
  const isWordType = (type?: string) => {
    const t = String(type || "").toLowerCase();
    return (
      t.includes("word") ||
      t === "application/msword" ||
      t === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
  };

  const fetchRecentActivities = useCallback(async () => {
    try {
      setRecentLoading(true);
      setRecentError(null);
      const requesterUserName = (session?.user as any)?.compName as string | undefined;
      const res = await fetch("/api/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({ requesterUserName, limit: 8 }),
      });
      if (!res.ok) {
        if (res.status === 404) {
          setRecentActivities([]);
          return;
        }
        if (res.status === 400 || res.status === 403) {
          const err = await res.json().catch(() => ({}));
          setRecentActivities([]);
          throw new Error(err?.error || "غير مصرح بعرض السجلات");
        }
        throw new Error("Failed to load recent activity");
      }
      const data = await res.json();
      const raw: any[] = Array.isArray(data?.logs) ? data.logs : [];
      const items: RecentActivityItem[] = raw.slice(0, 8).map((it: any, idx: number) => ({
        id: String(it.id ?? it._id ?? idx),
        type:
          (it.type as RecentActivityItem["type"]) ??
          (typeof it.action === "string" && it.action.toLowerCase().includes("delete")
            ? "delete"
            : typeof it.action === "string" && it.action.toLowerCase().includes("edit")
            ? "edit"
            : typeof it.action === "string" && it.action.toLowerCase().includes("upload")
            ? "upload"
            : "other"),
        title: String(it.title ?? it.message ?? it.action ?? "عملية"),
        user: it.user ?? it.userName ?? it.performedBy ?? undefined,
        when: String(it.when ?? it.createdAt ?? it.timestamp ?? new Date().toISOString()),
        details: it.details ?? it.meta ?? it.description ?? undefined,
      }));
      setRecentActivities(items);
    } catch (e: any) {
      setRecentError(e?.message || "تعذر تحميل آخر الأنشطة");
    } finally {
      setRecentLoading(false);
    }
  }, [session?.user]);

  useEffect(() => {
    fetchRecentActivities();
  }, [fetchRecentActivities]);

  return (
    // يمكن تغليف الصفحة بـ ConfigProvider لمواءمة الثيم والألوان من Ant Design
    <ConfigProvider>
      {contextHolder}
      {/* في حال وجود خطأ */}
      {error && (
        <Alert
          type='error'
          message='Failed to load stats'
          description={error}
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}
      {/* مؤشر تحميل أثناء جلب البيانات */}
      {loading ? (
        <Flex align='center' justify='center' style={{ height: 300 }}>
          <Spin size='large' />
        </Flex>
      ) : (
        <Card
          style={{ borderRadius: 15, margin: -18 /*maxHeight: "72%"*/ }}
          variant='borderless'>
          <Flex wrap gap='small' justify='space-between'>
            {/* مخطط RadialBar لاستهلاك المستخدمين */}
            <Card
              style={{ width: isMobile ? "100%" : "24%" }}
              title={<Typography.Text strong>{t.users}</Typography.Text>}
              extra={
                <Typography.Text type='secondary'>
                  {users.used}/{users.limit}
                </Typography.Text>
              }
              bodyStyle={{ height: 180 }}
              variant='borderless'>
              <Flex vertical gap={8} style={{ height: "100%" }}>
                <div style={{ flex: 1, paddingBottom: 8 }}>
                  <ResponsiveContainer width='100%' height='100%'>
                    <RadialBarChart
                      innerRadius='40%'
                      outerRadius='95%'
                      data={usersData}
                      startAngle={90}
                      endAngle={-270}
                      margin={{ top: 0, right: 0, bottom: -10, left: 0 }}>
                      <PolarAngleAxis
                        type='number'
                        domain={[0, users.limit]}
                        tick={false}
                      />
                      <RadialBar dataKey='value' cornerRadius={8} />
                      <Legend
                        verticalAlign='bottom'
                        align='center'
                        iconType='circle'
                        wrapperStyle={{ paddingTop: 8 }}
                      />
                    </RadialBarChart>
                  </ResponsiveContainer>
                </div>
                {/* <Typography.Text type='secondary'>{t.usersUsage}</Typography.Text> */}
              </Flex>
            </Card>

            {/* Recent Activity */}
            <Card
              variant='borderless'
              style={{ width: isMobile ? "100%" : "45%" }}
              title={<Typography.Text strong>{t.recentActivities}</Typography.Text>}
              extra={
                <Button
                  type='text'
                  onClick={fetchRecentActivities}
                  icon={<ReloadOutlined spin={recentLoading} />}
                />
              }>
              {recentLoading ? (
                <Flex align='center' justify='center' style={{ height: 160 }}>
                  <Spin />
                </Flex>
              ) : recentError ? (
                <Result
                  status='warning'
                  title={t.logsErrorTitle}
                  subTitle={recentError}
                />
              ) : recentActivities.length === 0 ? (
                <Empty description={t.noRecentActivities} />
              ) : (
                <Timeline
                  mode='left'
                  items={recentActivities.map((item) => {
                    const typeColorMap: Record<string, string> = {
                      upload: token.colorSuccess,
                      edit: token.colorWarning,
                      delete: token.colorError,
                      other: token.colorPrimary,
                    };
                    const when = formatDateTime(dayjs(item.when).toDate());

                    // جملة وصفية بسيطة بناءً على نوع النشاط
                    const actionDescription = (() => {
                      switch (item.type) {
                        case "upload":
                          return t.uploadActivity;
                        case "edit":
                          return t.editActivity;
                        case "delete":
                          return t.deleteActivity;
                        default:
                          return t.otherActivity;
                      }
                    })();

                    // الأيقونة
                    const icon =
                      item.type === "upload" ? (
                        <UploadOutlined />
                      ) : item.type === "edit" ? (
                        <EditOutlined />
                      ) : item.type === "delete" ? (
                        <DeleteOutlined />
                      ) : (
                        <FileTextOutlined />
                      );

                    return {
                      key: item.id,
                      color: typeColorMap[item.type],
                      dot: icon,
                      children: (
                        <>
                          <Typography.Text strong>{item.user}</Typography.Text>{" "}
                          <Typography.Text>
                            {actionDescription} ({item.title}){" "}
                            {(item.details as any)?.fileName}{" "}
                            {(item.details as any)?.name}
                          </Typography.Text>
                          <br />
                          <Typography.Text type='secondary' style={{ fontSize: "12px" }}>
                            <ClockCircleOutlined /> {when}
                          </Typography.Text>
                        </>
                      ),
                    };
                  })}
                />
              )}
            </Card>
          </Flex>
        </Card>
      )}
    </ConfigProvider>
  );
}
