"use client";
import React, { useEffect, useState } from "react";
import {
  Table,
  Button,
  Typography,
  ConfigProvider,
  Card,
  Tooltip,
  Modal,
  Descriptions,
  Tag,
  Divider,
  Input,
  DatePicker,
  Row,
  Col,
  Select,
  Switch,
  Space,
  Empty,
} from "antd";
import { ReloadOutlined, SyncOutlined } from "@ant-design/icons";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLanguage } from "../context/languageContext";
import { useTheme } from "../context/themeContext";
import dayjs from "dayjs";
import notify from "@/lib/notify";
import { formatDateTime } from "@/lib/datetime";
import CompanySelect from "../components/CompanySelect";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

const { Title } = Typography;
const { RangePicker } = DatePicker;

export default function LogsPage() {
  const { data: session, status } = useSession();
  const { lang, t } = useLanguage();
  const { mode } = useTheme();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState([]);
  const isSuperAdmin = (session?.user as any)?.userType === "superadmin";
  const [selectedComp, setSelectedComp] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    userName: "",
    // default to last 30 days to avoid empty results when today's range has no logs
    dateRange: [dayjs().subtract(30, "day").startOf("day"), dayjs().endOf("day")],
    q: "",
    showTime: true,
  });
  const [logsByUser, setLogsByUser] = useState([] as any);
  const [logsByDate, setLogsByDate] = useState([] as any);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [selectedLog, setSelectedLog] = useState<any>(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(typeof window !== "undefined" && window.innerWidth <= 768);
    check();
    if (typeof window !== "undefined") {
      window.addEventListener("resize", check);
      return () => window.removeEventListener("resize", check);
    }
  }, []);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const toIso = (d: any) =>
        d
          ? (d.toDate ? d.toDate().toISOString() : new Date(d).toISOString())
          : undefined;
      const body: any = {
        requesterUserName: session?.user?.name,
        userName: filters.userName?.trim() || undefined,
        dateRange:
          filters.dateRange?.length === 2
            ? [toIso(filters.dateRange[0]), toIso(filters.dateRange[1])]
            : undefined,
        q: filters.q?.trim() || undefined,
      };
      if (isSuperAdmin && selectedComp) body.compNameOverride = selectedComp;
      const res = await fetch("/api/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.status === 403) {
        notify.fire({
          icon: "error",
          title:
            lang === "ar"
              ? "ليست لديك صلاحية لعرض هذه الصفحة"
              : "You do not have permission to view this page",
          showConfirmButton: false,
          timer: 2000,
        });
        router.replace("/");
        return;
      }
      const data = await res.json();
      setLogs(data.logs);
    } catch (err) {
      notify.fire({
        icon: "error",
        title: "Failed to fetch logs",
        showConfirmButton: true,

      });
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      if (isSuperAdmin) {
        if (!selectedComp) { setUsers([] as any); return; }
        const res = await fetch("/api/sadmin/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ compName: selectedComp }),
        });
        const data = await res.json();
        setUsers(Array.isArray(data.users) ? data.users : []);
      } else {
        const res = await fetch("/api/users", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ userName: session?.user?.name }),
        });
        const data = await res.json();
        // derive compName from current session username (format: comp.user)
        const compNameFromSession = (session?.user?.name || "").split(".")[0];
        const filtered = Array.isArray(data.users)
          ? data.users.filter((u: any) => u.compName === compNameFromSession)
          : [];
        setUsers(filtered);
      }
    } catch (err) {
      notify.fire({
        icon: "error",
        title: "Failed to fetch users",
        showConfirmButton: true,

      });
    }
  };

  useEffect(() => {
    if (status === "loading") return;
    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }
    if ((session?.user as any)?.userType !== "admin" && (session?.user as any)?.userType !== "superadmin") {
      notify.fire({
        icon: "error",
        title:
          lang === "ar"
            ? "ليست لديك صلاحية لعرض هذه الصفحة"
            : "You do not have permission to view this page",
        showConfirmButton: false,
        timer: 2000,
      });
      router.replace("/");
      return;
    }
    if (isSuperAdmin) {
      if (selectedComp) {
        fetchLogs();
        fetchUsers();
      }
    } else {
      fetchLogs();
      fetchUsers();
    }
  }, [session, status, router, isSuperAdmin, selectedComp]);

  // Prefill filters from URL (e.g., /logs?userName=comp.user)
  useEffect(() => {
    const qpUser = searchParams?.get("userName");
    if (qpUser) {
      setFilters((prev) => ({ ...prev, userName: qpUser }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [filters]);

  useEffect(() => {
    // Process data for charts
    const byUser = logs.reduce((acc: any, log: any) => {
      acc[log.userName] = (acc[log.userName] || 0) + 1;
      return acc;
    }, {});
    setLogsByUser(
      Object.entries(byUser).map(([name, count]) => ({ name, count }))
    );

    const byDate = logs.reduce((acc: any, log: any) => {
      const date = dayjs(log.timestamp).format("YYYY-MM-DD");
      acc[date] = (acc[date] || 0) + 1;
      return acc;
    }, {});
    setLogsByDate(
      Object.entries(byDate)
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    );
  }, [logs]);

  const handleFilterChange = (key: string, value: any) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const columns = [
    {
      title: t.userName || "Username",
      dataIndex: "userName",
      key: "userName",
    },
    {
      title: t.action || "Action",
      dataIndex: "action",
      key: "action",
    },
    // {
    //   title: t.details || "Details",
    //   dataIndex: "details",
    //   key: "details",
    //   render: (details: any) => <pre>{JSON.stringify(details, null, 2)}</pre>,
    // },
    {
      title: t.timestamp || "Timestamp",
      dataIndex: "timestamp",
      key: "timestamp",
      render: (timestamp: string) => formatDateTime(timestamp),
    },
  ];

  const formatTimestamp = (timestamp?: string) =>
    timestamp ? formatDateTime(timestamp) : "-";

  const getActionColor = (action?: string) => {
    const a = (action || "").toLowerCase();
    if (a.includes("create")) return "green";
    if (a.includes("update")) return "blue";
    if (a.includes("delete")) return "red";
    return "default";
  };

  const renderDetails = (log: any) => {
    const isIdKey = (k: string) => /(^|_)(id|ids)$/i.test(k) || /Id$/.test(k);
    const prettyVal = (v: any) => {
      if (v == null) return "-";
      if (typeof v === "object") {
        if (typeof v.name === "string") return v.name;
        if (typeof v.title === "string") return v.title;
        // avoid showing raw objectIds
        const s = JSON.stringify(v);
        if (s && s.length <= 120) return s;
        return (
          <pre style={{ whiteSpace: "pre-wrap", margin: 0 }}>{JSON.stringify(v, null, 2)}</pre>
        );
      }
      return String(v);
    };
    if (!log?.details) {
      return (
        <Descriptions size="small" column={1} bordered>
          <Descriptions.Item label={t.details || "Details"}>-</Descriptions.Item>
        </Descriptions>
      );
    }

    const d = log.details || {};
    const hasBeforeAfter = typeof d === "object" && ("before" in d || "after" in d);
    const hasChanges = typeof d === "object" && "changes" in d;

    if (hasBeforeAfter) {
      const before = d.before || {};
      const after = d.after || {};
      const keys = Array.from(new Set([
        ...Object.keys(before || {}),
        ...Object.keys(after || {}),
      ])).filter((k) => !isIdKey(k));
      return (
        <div>
          {/* <Title level={5}>{t.details || "Details"}</Title> */}
          <Descriptions size="small" column={1} bordered>
            {keys.map((k) => {
              const oldVal = before?.[k];
              const newVal = after?.[k];
              const changed = JSON.stringify(oldVal) !== JSON.stringify(newVal);
              return (
                <Descriptions.Item key={k} label={<code>{k}</code>}>
                  <span style={{ marginRight: 8 }}>{t.old || "Old"}:</span>
                  <Tag color="red">{prettyVal(oldVal)}</Tag>
                  <span style={{ margin: "0 8px" }}>→</span>
                  <span style={{ marginRight: 8 }}>{t.new || "New"}:</span>
                  <Tag color={changed ? "green" : "default"}>{prettyVal(newVal)}</Tag>
                </Descriptions.Item>
              );
            })}
          </Descriptions>
        </div>
      );
    }

    if (hasChanges) {
      const changes = d.changes || {};
      const keys = Object.keys(changes).filter((k) => !isIdKey(k));
      return (
        <div>
          {/* <Title level={5}>{t.details || "Details"}</Title> */}
          <Descriptions size="small" column={1} bordered>
            {keys.length === 0 ? (
              <Descriptions.Item label={t.details || "Details"}>-</Descriptions.Item>
            ) : (
              keys.map((k) => (
                <Descriptions.Item key={k} label={<code>{k}</code>}>
                  <span style={{ marginRight: 8 }}>{t.old || "Old"}:</span>
                  <Tag>-</Tag>
                  <span style={{ margin: "0 8px" }}>→</span>
                  <span style={{ marginRight: 8 }}>{t.new || "New"}:</span>
                  <Tag color="blue">{prettyVal(changes[k])}</Tag>
                </Descriptions.Item>
              ))
            )}
          </Descriptions>
        </div>
      );
    }

    // Fallback: show key/value or JSON
    if (typeof d === "object" && !Array.isArray(d)) {
      const keys = Object.keys(d).filter((k) => !isIdKey(k));
      return (
        <div>
          {/* <Title level={5}>{t.details || "Details"}</Title> */}
          <Descriptions size="small" column={1} bordered>
            {keys.length === 0 ? (
              <Descriptions.Item label={t.details || "Details"}>-</Descriptions.Item>
            ) : (
              keys.map((k) => (
                <Descriptions.Item key={k} label={<code>{k}</code>}>
                  {prettyVal(d[k])}
                </Descriptions.Item>
              ))
            )}
          </Descriptions>
        </div>
      );
    }

    return (
      <pre style={{ whiteSpace: "pre-wrap", margin: 0 }}>
        {JSON.stringify(d, null, 2)}
      </pre>
    );
  };

  return (
    <ConfigProvider>
      
        <Card
          title={t.logs || "Logs"}
          style={{ borderRadius: 15, /*maxHeight: "72%"*/ }}
          variant="borderless"
          extra={
            <>
              {isSuperAdmin && (
                <CompanySelect
                  value={selectedComp}
                  onChange={(v) => setSelectedComp(v)}
                  style={{ margin: 5 }}
                />
              )}
              <Tooltip title={t.refresh + " " + t.logs}>
                <Button
                  icon={<SyncOutlined />}
                  onClick={() => { fetchLogs(); fetchUsers(); }}
                  loading={loading}
                  type="default"
                  style={{ margin: 5 }}
                />
              </Tooltip>
            </>
          }
        >
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col style={{padding  : 8 }} xs={24} sm={12} md={8}>
              <Select
                showSearch
                placeholder={t.selectUser || "Select a user"}
                allowClear
                style={{ width: "100%" }}
                value={filters.userName || undefined}
                options={[
                  { label: (t as any).all || "الكل", value: "" },
                  ...users.map((u: any) => ({ label: u.userName, value: u.userName })),
                ]}
                onChange={(v) => handleFilterChange("userName", v || "")}
              />
            </Col>

            <Col style={{padding  : 8 }} xs={24} sm={12} md={6}>
              <Input.Search
                allowClear
                placeholder={t.search || "Search in logs"}
                value={filters.q}
                onChange={(e) => handleFilterChange("q", e.target.value)}
                onSearch={(v) => { handleFilterChange("q", v); fetchLogs(); }}
              />
            </Col>

            <Col style={{padding  : 8 }} xs={24} sm={24} md={10}>
              {isMobile ? (
                <div style={{ width: "100%" }}>
                  <Space.Compact style={{ width: "100%" }}>
                    <Input
                      className='date-input'
                      style={{ flex: 1 }}
                      type={filters.showTime ? "datetime-local" : "date"}
                      value={
                        filters.dateRange?.[0]
                          ? dayjs(filters.dateRange[0]).format(
                              filters.showTime ? "YYYY-MM-DDTHH:mm" : "YYYY-MM-DD"
                            )
                          : ""
                      }
                      onChange={(e) => {
                        const v = e.target.value;
                        const start = v
                          ? filters.showTime
                            ? dayjs(v)
                            : dayjs(v).startOf("day")
                          : undefined;
                        const end = filters.dateRange?.[1];
                        handleFilterChange("dateRange", [start, end]);
                      }}
                      aria-label="from-date"
                    />
                    <Input
                      className='date-input'
                      style={{ flex: 1 }}
                      type={filters.showTime ? "datetime-local" : "date"}
                      value={
                        filters.dateRange?.[1]
                          ? dayjs(filters.dateRange[1]).format(
                              filters.showTime ? "YYYY-MM-DDTHH:mm" : "YYYY-MM-DD"
                            )
                          : ""
                      }
                      onChange={(e) => {
                        const v = e.target.value;
                        const start = filters.dateRange?.[0];
                        const end = v
                          ? filters.showTime
                            ? dayjs(v)
                            : dayjs(v).endOf("day")
                          : undefined;
                        handleFilterChange("dateRange", [start, end]);
                      }}
                      aria-label="to-date"
                    />
                  </Space.Compact>
                  <Space size={6} align='center' style={{ marginTop: 8 }}>
                    <Typography.Text type='secondary'>
                      {t.showTime || "Show Time"}
                    </Typography.Text>
                    <Switch
                      size='small'
                      checked={!!filters.showTime}
                      onChange={(v) => {
                        const dr = filters.dateRange;
                        const normalized = dr && dr.length === 2
                          ? [
                              v ? dr[0] : dayjs(dr[0]).startOf("day"),
                              v ? dr[1] : dayjs(dr[1]).endOf("day"),
                            ]
                          : dr;
                        setFilters({ ...filters, showTime: v, dateRange: normalized as any });
                      }}
                    />
                  </Space>
                </div>
              ) : (
                <RangePicker
                  style={{ width: "100%" }}
                  showTime={filters.showTime}
                  value={filters.dateRange as any}
                  format={filters.showTime ? "DD/MM/YYYY HH:mm" : "DD/MM/YYYY"}
                  inputReadOnly={isMobile}
                  placement={"bottomLeft"}
                  hourStep={1}
                  minuteStep={5}
                  placeholder={[t.uploadDate || "Date", t.uploadDate || "Date"]}
                  presets={[
                    { label: t.today || "Today", value: [dayjs().startOf("day"), dayjs().endOf("day")] },
                    { label: t.last7Days || "Last 7 days", value: [dayjs().subtract(6, "day").startOf("day"), dayjs().endOf("day")] },
                    { label: t.thisMonth || "This month", value: [dayjs().startOf("month"), dayjs().endOf("month")] },
                  ]}
                  onChange={(vals) => {
                    if (!vals) {
                      handleFilterChange("dateRange", undefined as any);
                      return;
                    }
                    const [start, end] = vals as any;
                    const useStart = !filters.showTime && start?.startOf ? start.startOf("day") : start;
                    const useEnd = !filters.showTime && end?.endOf ? end.endOf("day") : end;
                    handleFilterChange("dateRange", [useStart, useEnd]);
                  }}
                  renderExtraFooter={() => (
                    <Space size={6} align='center'>
                      <Typography.Text type='secondary'>
                        {t.showTime || "Show Time"}
                      </Typography.Text>
                      <Switch
                        size='small'
                        checked={!!filters.showTime}
                        onChange={(v) => {
                          const dr = filters.dateRange;
                          const normalized = dr && dr.length === 2
                            ? [
                                v ? dr[0] : dayjs(dr[0]).startOf("day"),
                                v ? dr[1] : dayjs(dr[1]).endOf("day"),
                              ]
                            : dr;
                          setFilters({ ...filters, showTime: v, dateRange: normalized as any });
                        }}
                      />
                    </Space>
                  )}
                />
              )}
            </Col>
          </Row>
          <Table
            className='thin-scrollbar'
            size="small"
            rowKey={(record: any) => record._id}
            columns={columns}
            dataSource={logs}
            loading={loading}
            pagination={{ pageSize: 10 }}
            locale={{
              emptyText: <Empty
                description={t.noData}
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />,
            }}
            scroll={{ x: "max-content" }}
            style={{ minHeight: 300 }}
            onRow={(record) => ({
              onClick: () => {
                setSelectedLog(record);
                setDetailsOpen(true);
              },
              style: { cursor: "pointer" },
            })}

          />

          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} md={12}>
              <Card title={t.logsByUser || "Logs by User"}>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={logsByUser}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <RechartsTooltip />
                    <Legend />
                    <Bar dataKey="count" fill="#8884d8" />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            </Col>
            <Col xs={24} md={12}>
              <Card title={t.logsByDate || "Logs by Date"}>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={logsByDate}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <RechartsTooltip />
                    <Legend />
                    <Line type="monotone" dataKey="count" stroke="#82ca9d" />
                  </LineChart>
                </ResponsiveContainer>
              </Card>
            </Col>
          </Row>

          <Modal
            open={detailsOpen}
            onCancel={() => setDetailsOpen(false)}
            footer={null}
            title={t.details || "Log Details"}
            width={800}
          >
            {selectedLog && (
              <>
                <Descriptions size="small" column={1} bordered>
                  <Descriptions.Item label={t.userName || "Username"}>
                    {selectedLog.userName}
                  </Descriptions.Item>
                  <Descriptions.Item label={t.action || "Action"}>
                    <Tag color={getActionColor(selectedLog.action)}>
                      {selectedLog.action}
                    </Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label={t.timestamp || "Timestamp"}>
                    {formatTimestamp(selectedLog.timestamp)}
                  </Descriptions.Item>
                </Descriptions>
                <Divider style={{ margin: "12px 0" }} />
                {renderDetails(selectedLog)}
              </>
            )}
          </Modal>
        </Card>
      
    </ConfigProvider>
  );
}
