"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Card,
  Table,
  Button,
  Space,
  Tag,
  Typography,
  Drawer,
  Descriptions,
  Modal,
  Checkbox,
  Row,
  Col,
  Spin,
  Alert,
  message,
  Radio,
  Input,
  Switch,
  ConfigProvider,
  Tooltip,
  Collapse,
  Dropdown,
  Popconfirm,
  Flex,
  Upload,
  Divider,
  Empty,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  SyncOutlined,
  PlusOutlined,
  ReloadOutlined,
  FileZipOutlined,
  InfoCircleOutlined,
  MoreOutlined,
  EyeOutlined,
  CloudUploadOutlined,
  FolderOpenOutlined,
  ExpandAltOutlined,
  DeleteOutlined,
  LaptopOutlined,
  CloudOutlined,
  CheckOutlined,
  CloseOutlined,
  CloudFilled,
  DatabaseFilled,
  UploadOutlined,
  CloudServerOutlined,
  LoadingOutlined,
  SaveOutlined,
  FieldTimeOutlined,
} from "@ant-design/icons";
import { useLanguage } from "../context/languageContext";
import { useSession } from "next-auth/react";
import { formatDate, formatDateTime } from "@/lib/datetime";
import notify from "@/lib/notify";
import { Span } from "next/dist/trace";
import { formStyle, modalSpaceStyle } from "../context/themeContext";
import CompanySelect from "../components/CompanySelect";

const { Title, Text } = Typography;

interface BackupLog {
  _id: string;
  compName: string;
  userId: string;
  userName?: string;
  createdAt: string;
  finishedAt?: string;
  durationMs?: number;
  destination: "local" | "cloud";
  status: "in_progress" | "completed" | "failed";
  notes?: string;
  tables: string[];
  archiveSize?: number;
  filename?: string;
  error?: string;
  megaFileId?: string;
  megaFileUrl?: string;
}

export default function BackupsPage() {
  const { t, lang } = useLanguage();
  const { data: session } = useSession();
  const role = (session?.user as any)?.userType as string | undefined;
  const isAdmin = role === "admin";
  const isSuperAdmin = role === "superadmin";
  const [selectedComp, setSelectedComp] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<BackupLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [detail, setDetail] = useState<BackupLog | null>(null);

  const [destination, setDestination] = useState("cloud");

  const [newVisible, setNewVisible] = useState(false);
  const [collections, setCollections] = useState<
    Array<{ name: string; count: number }>
  >([]);
  const [collectionsLoading, setCollectionsLoading] = useState(false);
   const [creating, setCreating] = useState(false);
  const [notes, setNotes] = useState<string>("");
  const [isMobile, setIsMobile] = useState(false);

  // Restore state
  const [restoreVisible, setRestoreVisible] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreSource, setRestoreSource] = useState<"local" | "mega">("local");
  const [restoreMegaUrl, setRestoreMegaUrl] = useState<string>("");
  const [restorePassword, setRestorePassword] = useState<string>("");
  const [currentCounts, setCurrentCounts] = useState<{ users: number; files: number; departments: number } | null>(null);
  const [previewCounts, setPreviewCounts] = useState<{ users: number; files: number; departments: number } | null>(null);
  const [countsLoading, setCountsLoading] = useState<{ current: boolean; preview: boolean }>({ current: false, preview: false });
  const [selectedFileName, setSelectedFileName] = useState<string>("");

  useEffect(() => {
    const check = () =>
      setIsMobile(typeof window !== "undefined" && window.innerWidth <= 768);
    check();
    if (typeof window !== "undefined") {
      window.addEventListener("resize", check);
      return () => window.removeEventListener("resize", check);
    }
    if (!isSuperAdmin) fetchData();
  }, [isSuperAdmin]);

  //if db change, refresh

  useEffect(() => {
    if (isSuperAdmin) {
      if (selectedComp) fetchData();
    } else {
      fetchData();
    }
  }, [page, pageSize, detail, isSuperAdmin, selectedComp]);

  const fetchData = async (_page = page, _pageSize = pageSize) => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: String(_page),
        limit: String(_pageSize),
      });
      if (isSuperAdmin && selectedComp) params.set("compNameOverride", selectedComp);
      const res = await fetch(`/api/backups?${params.toString()}`);
      const data = await res.json();
      if (!res.ok)
        throw new Error(
          data.error || (lang === "ar" ? "فشل تحميل السجلات" : "Failed to load records")
        );
      setItems(data.items || []);
      setTotal(data.total || 0);
      setPage(data.page || 1);
      setPageSize(data.limit || 20);
    } catch (e: any) {
      message.error(e.message || (lang === "ar" ? "تعذر تحميل السجلات" : "Unable to load records"));
    } finally {
      setLoading(false);
    }
  };

  const loadCollections = async () => {
    try {
      setCollectionsLoading(true);
      const res = await fetch("/api/backup");
      const data = await res.json();
      if (!res.ok)
        notify.error(data.error || (lang === "ar" ? "فشل تحميل القوائم" : "Failed to load lists"));
      setCollections(data.collections || []);
     } catch (e: any) {
      notify.error(e.message || (lang === "ar" ? "تعذر تحميل الجداول" : "Unable to load tables"));
    } finally {
      setCollectionsLoading(false);
    }
  };

  const openNew = async () => {
    setNewVisible(true);
    await loadCollections();
  };

  const handleCreate = async () => {
    try {
      setCreating(true);
      // For local destination, the API streams a ZIP. We must download the blob and trigger a save.
      if (destination === "local") {
        const res = await fetch("/api/backup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
             notes,
            destination,
          }),
        });

        if (!res.ok) {
          // Try to parse error JSON if any; otherwise use a generic message
          let errMsg = lang === "ar" ? "فشل إنشاء النسخة الاحتياطية" : "Failed to create backup";
          try {
            const data = await res.json();
            errMsg = data.error || errMsg;
          } catch {}
          throw new Error(errMsg);
        }

        // Read as Blob and trigger download
        const blob = await res.blob();
        const cd = res.headers.get("content-disposition") || "";
        // Try to extract filename from header
        let filename = "backup.zip";
        const match = cd.match(
          /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i
        );
        if (match) {
          filename = decodeURIComponent(match[1] || match[2] || filename);
        }

        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);

        notify.success(lang === "ar" ? "تم إنشاء النسخة بنجاح" : "Backup created successfully");
        setNewVisible(false);
        setNotes("");
        fetchData();
      } else {
        // Cloud destination: API returns JSON after upload completes
        const res = await fetch("/api/backup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            notes,
            destination,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok)
          notify.error(data.error || (lang === "ar" ? "فشل إنشاء النسخة الاحتياطية" : "Failed to create backup"));
        notify.success(lang === "ar" ? "تم إنشاء النسخة بنجاح" : "Backup created successfully");
        setNewVisible(false);
        setNotes("");
        fetchData();
      }
    } catch (e: any) {
      notify.error(e.message || (lang === "ar" ? "خطأ أثناء إنشاء النسخة" : "Error while creating backup"));
    } finally {
      setCreating(false);
    }
  };

  const columns: ColumnsType<BackupLog> = [
    {
      title: t?.place || "المكان",
      dataIndex: "destination",
      key: "destination",
      render: (v) => {
        return v === "local" ? <LaptopOutlined /> : <CloudOutlined />;
      },
    },
    {
      title: t?.time || "الوقت",
      dataIndex: "createdAt",
      key: "createdAt",
      render: (v: string, r) => <Text>{formatDateTime(v)}</Text>,
    },
    {
      title: t?.status || "الحالة",
      dataIndex: "status",
      key: "status",
      render: (s: BackupLog["status"]) => {
        const color =
          s === "completed" ? "green" : s === "failed" ? "red" : "blue";
        const text =
          s === "completed" ? (
            <CheckOutlined />
          ) : s === "failed" ? (
            <CloseOutlined />
          ) : (
            <SyncOutlined spin />
          );
        return <Tag color={color}>{text}</Tag>;
      },
    },
    {
      title: t?.user || "المستخدم",
      key: "user",
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Text>{r.userName || r.userId}</Text>
        </Space>
      ),
    },
    {
      title: t?.notes || "الملاحظات",
      key: "notes",
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Text>{r.notes}</Text>
        </Space>
      ),
    },
    {
      title: t?.size || "الحجم",
      key: "size",
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Text>
            {r.archiveSize
              ? `${(r.archiveSize / (1024 * 1024)).toFixed(2)} MB`
              : "-"}
          </Text>
        </Space>
      ),
    },
    {
      title: t?.actions || "إجراءات",
      key: "actions",
      render: (_, r) => (
        <Space>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: (() => {
                const items: any[] = [];
                // Admin: restore, open (if cloud), delete
                if (isAdmin) {
                  items.push({ disabled: r.status !== "completed", key: "restore", label: t?.restore || (lang === "ar" ? "استرجاع" : "Restore"), icon: <CloudUploadOutlined /> });
                  items.push({ disabled: r.status !== "completed", key: "details", label: t?.details || (lang === "ar" ? "تفاصيل" : "Details"), icon: <FolderOpenOutlined /> });
                  //items.push({ disabled: r.destination == "local" || r.status !== "completed", key: "open", label: t?.view || (lang === "ar" ? "عرض" : "View"), icon: <FolderOpenOutlined /> });
                  items.push({ key: "delete", label: (
                    <Popconfirm
                      title={t.delete}
                      description={`${t.deleteConfirm} `}
                      onConfirm={async () => {
                        try {
                          const res = await fetch(`/api/backups/${r._id}`, { method: "DELETE" });
                          const data = await res.json().catch(() => ({}));
                          if (!res.ok) notify.error(data.error || (lang === "ar" ? "فشل الحذف" : "Delete failed"));
                          notify.fire({ timer: 1500, showConfirmButton:false, icon: "success", title: t?.deletedSuccessfully || "تم الحذف بنجاح" });
                          fetchData();
                        } catch (e: any) {
                          notify.error(e.message || (lang === "ar" ? "حدث خطأ أثناء الحذف" : "An error occurred while deleting"));
                        }
                      }}
                      okText={t.yes}
                      cancelText={t.no}
                    >
                      <div>
                        <DeleteOutlined style={{ color: "#ff4d4f" }} /> {t.remove}
                      </div>
                    </Popconfirm>
                  ) });
                } else {
                  // Non-admin: only open link if available
                  // if (r.destination !== "local" && r.status === "completed" && r.megaFileUrl) {
                  //   items.push({ key: "open", label: t?.view || (lang === "ar" ? "عرض" : "View"), icon: <FolderOpenOutlined /> });
                  // }
                }
                return items;
              })(),
              onClick: ({ key }) => {
                if (key === "restore" && isAdmin) {
                  setSelectedFileName(r.filename || "");
                  if (r.destination == "local") {
                    setRestoreSource("local");
                    setRestoreFile(null);
                  } else {
                    setRestoreSource("mega");
                    setRestoreMegaUrl(r.megaFileUrl || "");
                  }
                  // Reset and open
                  setRestorePassword("");
                  setPreviewCounts(null);
                  setCurrentCounts(null);
                  setRestoreVisible(true);
                  // Load current counts and, if mega, load preview
                  setTimeout(() => {
                    fetchCurrentCounts();
                    if (r.destination !== "local" && (r.megaFileUrl || "").length > 0) {
                      loadPreview("mega", r.megaFileUrl || "");
                    }
                  }, 0);
                } else if (key === "open") {
                  if (r.megaFileUrl) window.open(r.megaFileUrl, "_blank");
                }
                else if (key === "details") {
                  setDetail(r);
                }
              },
            }}
          >
            <Button type="text">
              <MoreOutlined />
            </Button>
          </Dropdown>
        </Space>
      ),
    },
  ];

  const pagination = useMemo(
    () => ({
      current: page,
      pageSize,
      total,
      showSizeChanger: true,
      onChange: (p: number, s?: number) => {
        setPage(p);
        if (s) setPageSize(s);
        fetchData(p, s || pageSize);
      },
    }),
    [page, pageSize, total]
  );

  // Helpers: load current counts from DB
  const fetchCurrentCounts = async () => {
    try {
      setCountsLoading((s) => ({ ...s, current: true }));
      const res = await fetch("/api/backup");
      const data = await res.json();
      if (!res.ok) notify.error(data.error || (lang === "ar" ? "تعذر تحميل الإحصائيات الحالية" : "Unable to load current stats"));
      const cols: Array<{ name: string; count: number }> = data.collections || [];
      const get = (name: string) => cols.find((c) => c.name === name)?.count || 0;
      const users = get("users");
      const files = get("files");
      const departments = get("departments") || get("sections");
      setCurrentCounts({ users, files, departments });
    } catch (e: any) {
      notify.error(e.message || (lang === "ar" ? "تعذر تحميل الإحصائيات الحالية" : "Unable to load current stats"));
      setCurrentCounts(null);
    } finally {
      setCountsLoading((s) => ({ ...s, current: false }));
    }
  };

  // Helpers: request preview counts from restore API without applying
  const loadPreview = async (source: "local" | "mega", megaUrl?: string, file?: File | null) => {
    try {
      setCountsLoading((s) => ({ ...s, preview: true }));
      const fd = new FormData();
      fd.append("source", source);
      fd.append("preview", "true");
      if (source === "mega" && megaUrl) fd.append("megaUrl", megaUrl);
      if (source === "local" && file) fd.append("file", file);
      const res = await fetch("/api/restore", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) notify.error(data.error || (lang === "ar" ? "تعذر قراءة النسخة المحددة" : "Unable to read selected backup"));
      const p = data.preview || {};
      setPreviewCounts({ users: p.users || 0, files: p.files || 0, departments: p.departments || 0 });
    } catch (e: any) {
      notify.error(e.message || (lang === "ar" ? "تعذر قراءة النسخة المحددة" : "Unable to read selected backup"));
      setPreviewCounts(null);
    } finally {
      setCountsLoading((s) => ({ ...s, preview: false }));
    }
  };

  return (
    <ConfigProvider>
      <Card
        id="maincard"
        variant="borderless"
        title={t?.backups || "إدارة النسخ الاحتياطية"}
        headStyle={{ padding: isMobile ? "8px 12px" : undefined }}
        bodyStyle={{
          padding: isMobile ? 12 : 15,
          display: "flex",
          flexDirection: "column",
          gap: isMobile ? 8 : 12,
          height: "100%",
          overflow: "hidden",
        }}
        style={{
          height: !isMobile ? "calc(100vh - 170px)" : "",
          maxHeight: !isMobile ? "calc(100vh - 170px)" : "",
        }}
        extra={
          <Space>
            {isSuperAdmin && (
              <CompanySelect value={selectedComp} onChange={setSelectedComp} />
            )}
            <Tooltip title={t?.refresh || "تحديث"}>
              <Button
                icon={<SyncOutlined />}
                loading={loading}
                onClick={() => fetchData()}
              />
            </Tooltip>
            {isAdmin && !isSuperAdmin && (
              <>
                <Tooltip title={t?.restorebackup }>
                  <Button
                    icon={<CloudUploadOutlined />}
                    onClick={() => {setRestoreVisible(true);
                      setRestoreFile(null);
                      setRestoreSource("local");
                      setRestorePassword("");
                      setPreviewCounts(null);
                      setCurrentCounts(null);
                      fetchCurrentCounts();}}
                  />
                </Tooltip>
                <Tooltip title={t?.createBackup || "نسخة جديدة"}>
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={openNew}
                  />
                </Tooltip>
              </>
            )}
          </Space>
        }
      >
        {/* <Collapse
          size='small'
          defaultActiveKey={["1"]}
          style={{ border: "none" }}
          items={[
            {
              key: "1",
              label: t?.searchOptions || "خيارات البحث",
              children: (
                <Row gutter={isMobile ? [8, 8] : [12, 12]} style={{ marginBottom: 12 }}>
                </Row>
              ),
            },
          ]}
        /> */}

        <div className='thin-scrollbar' style={{ flex: 1, minHeight: 0, overflow: "auto" }}>
          <Table
          size="small"
            rowKey={(r) => r._id}
            columns={columns}
            dataSource={items}
            loading={loading}
            pagination={pagination}
            locale={{
              emptyText: <Empty
                description={t.noData}
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />,
            }}
          />
        </div>
      </Card>

      {/* backup details modal */}    
      <Modal
        title=
        {
          <Divider orientation={lang === "ar" ? "right" : "left"}>
            {t?.backupDetails || (lang === "ar" ? "تفاصيل النسخة" : "Backup Details")}
          </Divider>
        }
        width={640}
        open={!!detail}
        onCancel={() => setDetail(null)}
        footer={null}
      >
        {detail && (
          <Descriptions style={ lang === "ar" ? { direction: "rtl" } : { direction: "ltr" }} column={1} bordered size="default">
            <Descriptions.Item
              style={{ width: !isMobile ? "3vw" : "20vw" }}
              label={t?.status || (lang === "ar" ? "الحالة" : "Status")}
            >
              <Space>
                <Tag
                  color={
                    detail.status === "completed"
                      ? "green"
                      : detail.status === "failed"
                      ? "red"
                      : "blue"
                  }
                >
                  {detail.status === "completed"
                    ? (t?.completed || (lang === "ar" ? "مكتمل" : "Completed"))
                    : detail.status === "failed"
                    ? (t?.failed || (lang === "ar" ? "فشل" : "Failed"))
                    : (t?.inProgress || (lang === "ar" ? "قيد التنفيذ" : "In Progress"))}
                </Tag>
                {detail.error && <Text type="danger">{detail.error}</Text>}
              </Space>
            </Descriptions.Item>
            <Descriptions.Item label={t?.time || (lang === "ar" ? "الوقت" : "Time")}>
              {new Date(detail.createdAt).toLocaleString()}
            </Descriptions.Item>
            {detail.finishedAt && (
              <Descriptions.Item label={t?.finishedAt || (lang === "ar" ? "انتهى" : "Finished At")}>
                {new Date(detail.finishedAt).toLocaleString()}
              </Descriptions.Item>
            )}
            <Descriptions.Item label={t?.user || (lang === "ar" ? "المستخدم" : "User")}>
              {detail.userName || detail.userId}
            </Descriptions.Item>
            <Descriptions.Item label={t?.notes || (lang === "ar" ? "الملاحظات" : "Notes")}>
              {detail.notes || "-"}
            </Descriptions.Item>

            {/* {detail.megaFileUrl && (
              <Descriptions.Item label="MEGA">
                <a href={detail.megaFileUrl} target="_blank" rel="noreferrer">
                  {t?.open || (lang === "ar" ? "فتح" : "Open")}
                </a>
              </Descriptions.Item>
            )} */}

            <Descriptions.Item label={t?.size || (lang === "ar" ? "الحجم" : "Size")}>
              {detail.archiveSize
                ? `${(detail.archiveSize / (1024 * 1024)).toFixed(2)} MB`
                : "-"}
            </Descriptions.Item>
            <Descriptions.Item label={lang === "ar" ? "المدة" : "Duration"}>
              {detail.durationMs
                ? `${Math.round(detail.durationMs / 1000)} ${lang === "ar" ? "ثانية" : "sec"}`
                : "-"}
            </Descriptions.Item>
            <Descriptions.Item label={t?.fileName || (lang === "ar" ? "اسم الملف" : "File Name")}>
              {detail.filename || "-"}
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>

      {/* Create Backup Modal */}
      <Modal
        title={
         
          <Divider orientation={lang === "ar" ? "right" : "left"}>
            {t?.createBackup || "إنشاء نسخة احتياطية"}
          </Divider>
        }
        open={newVisible}
        onCancel={() => setNewVisible(false)}
        onOk={handleCreate}
        okText={t?.create || "إنشاء"}
        okButtonProps={{icon: creating ? <LoadingOutlined /> : <SaveOutlined /> }}
        cancelButtonProps={{ icon: <CloseOutlined /> }}
        cancelText={t?.cancel || "إلغاء"}
        loading={creating}
        width={isMobile ? "100%" : "30vw"}
        centered
        maskClosable={false}
        destroyOnHidden
        closable={!creating}
      >
        <Space
          direction="vertical"
          style={modalSpaceStyle()}
          size="large"
        >
          {/* إدخال الاسم */}
          <Input
            placeholder={
              lang === "ar"
                ? "ملاحظات مثلاً: مكان حفظ النسخة"
                : "Enter notes like backup location"
            }
            value={notes}
            onChange={(e) =>{if(e.target.value !='auto backup') setNotes(e.target.value)}}
          />
 

          {/* الوجهة */}
          <Row gutter={16} justify="center">
            <Col xs={24} sm={12}>
              <Card
                hoverable
                onClick={() => setDestination("local")}
                style={{
                  textAlign: "center",
                  borderColor:
                    destination === "local" ? "darkgreen" : undefined,
                }}
                bodyStyle={{ padding: 24 }}
              >
                <LaptopOutlined
                  style={{
                    fontSize: 36,
                    color: destination === "local" ? "darkgreen" : "#666",
                  }}
                />
                <Title level={5} style={{ marginTop: 12 }}>
                  {t?.local || "محلي"}
                </Title>
              </Card>
            </Col>

            <Col xs={24} sm={12}>
              <Card
                hoverable
                onClick={() => setDestination("cloud")}
                style={{
                  textAlign: "center",
                  borderColor:
                    destination === "cloud" ? "darkgreen" : undefined,
                }}
                bodyStyle={{ padding: 24 }}
              >
                <CloudUploadOutlined
                  style={{
                    fontSize: 36,
                    color: destination === "cloud" ? "darkgreen" : "#666",
                  }}
                />
                <Title level={5} style={{ marginTop: 12 }}>
                  {t?.cloud || "سحابة"}
                </Title>
              </Card>
            </Col>
          </Row>
        </Space>
      </Modal>

      {/* استعادة */}
      <Modal
        title={
          <Divider orientation={lang === "ar" ? "right" : "left"}>
            {t?.restorebackup || "استعادة النسخة"}
          </Divider>
        }
        open={restoreVisible}
        onCancel={() => {
          setRestoreVisible(false);
          setRestoreFile(null);
          setRestoreSource("local");
          setRestoreMegaUrl("");
          setRestorePassword("");
          setPreviewCounts(null);
          setCurrentCounts(null);
        }}
        onOk={async () => {
          if (restoreSource === "local") {
            if (!restoreFile) {
              notify.error(t?.selectbackupfile || (lang === "ar" ? "حدد ملف النسخة" : "Select Backup File"));
              return;
            }
          } else {
            if (!restoreMegaUrl) {
              notify.error(lang === "ar" ? "الرجاء إدخال رابط MEGA للنسخة" : "Please enter MEGA link for the backup");
              return;
            }
          }
          if (!restorePassword) {
            notify.error(t?.enterPassword || (lang === "ar" ? "أدخل كلمة المرور للتأكيد" : "Enter password to confirm"));
            return;
          }
          try {
            setRestoring(true);
            const fd = new FormData();
            fd.append("source", restoreSource);
            if (restoreSource === "local" && restoreFile) {
              fd.append("file", restoreFile);
            }
            if (restoreSource === "mega") {
              fd.append("megaUrl", restoreMegaUrl);
            }
            fd.append("password", restorePassword);
            fd.append("fileName", selectedFileName || "");
            const res = await fetch("/api/restore", {
              method: "POST",
              body: fd,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || (lang === "ar" ? "فشل الاستعادة" : "Restore failed"));
            notify.success(lang === "ar" ? "تمت الاستعادة بنجاح" : "Restore completed successfully");
            setRestoreVisible(false);
            setRestoreFile(null);
            setRestoreSource("local");
            setRestoreMegaUrl("");
            setRestorePassword("");
            setPreviewCounts(null);
            setCurrentCounts(null);
            fetchData();
          } catch (e: any) {
            notify.error(e.message || (lang === "ar" ? "حدث خطأ أثناء الاستعادة" : "An error occurred during restore"));
          } finally {
            setRestoring(false);
          }
        }}
        okText={t?.restorebackup  }
        okButtonProps={{icon: restoring ? <LoadingOutlined /> : <FieldTimeOutlined /> }}
        cancelButtonProps={{ icon: <CloseOutlined /> }}
        cancelText={t?.cancel || "إلغاء"}
        loading={restoring}
        closable={!restoring}
        width={640}
        centered
        maskClosable={false}
        destroyOnHidden
      >
        <Space direction="vertical" style={modalSpaceStyle()}>
           
          {restoreSource !== "mega" && (
            <div>
              <Space direction="vertical" size={8} style={{ width: "100%" }}>
                <Upload.Dragger
                  showUploadList={false}
                  style={{
                    padding: 16,
                    borderRadius: 12,
                    height: 100,
                  }}
                  beforeUpload={(file) => {
                    const nameOk = (file?.name || "").toLowerCase().endsWith(".zip");
                    const typeOk = [
                      "application/zip",
                      "application/x-zip-compressed",
                    ].includes(file.type);
                    const isAllowed = nameOk || typeOk;
                    if (!isAllowed) {
                      notify.error(t?.unsupportedType || "Unsupported file type");
                      return Upload.LIST_IGNORE;
                    }
                    // Prevent auto-upload; we'll submit with the modal OK
                    return false;
                  }}
                  maxCount={1}
                  multiple={false}
                  accept=".zip,application/zip"
                  onChange={async (info) => {
                    const f: any = info?.file?.originFileObj || info?.file;
                    if (f) {
                      setRestoreFile(f);
                      // trigger preview
                      loadPreview("local", "", f);
                    }
                  }}
                >
                  <p className="ant-upload-drag-icon">
                    <UploadOutlined />
                  </p>
                  <p className="ant-upload-text">
                    {t?.dragOrClick || "Click or drag ZIP here"}
                  </p>
                  <Typography.Text type="secondary">
                    {t?.uploadzipHint || "Supported: ZIP"}
                  </Typography.Text>
                </Upload.Dragger>

                {restoreFile && (
                  <Alert
                    type="info"
                    icon={<DatabaseFilled />}
                    showIcon
                    message={restoreFile.name}
                    description={
                      <Text>
                        {`${(restoreFile.size / (1024 * 1024)).toFixed(2)} MB`}
                      </Text>
                    }
                    action={
                      <Button size="small" type="link" onClick={() => setRestoreFile(null)}>
                        <CloseOutlined />
                      </Button>
                    }
                    style={{ borderRadius: 12 }}
                  />
                )}
              </Space>
            </div>
          )}

          {/* Comparison Panel */}
          <Card size="small" bordered style={{ borderRadius: 12 }}>
            <Space direction="vertical" style={{ width: "100%" }}>
              <Text strong>{t?.backupcomparison || "مقارنة قبل الاسترجاع"}</Text>
              <Row gutter={[12, 12]}>
                {[{ key: "files", label: t?.files || "الملفات" }, { key: "departments", label: t?.departments || "الأقسام" }, { key: "users", label: t?.users || "المستخدمون" }].map((m) => (
                  <Col xs={24} sm={8} key={m.key}>
                    <Card size="small" style={{ textAlign: "center", borderRadius: 10 }}>
                      <Text type="secondary">{m.label}</Text>
                      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }}>
                        <div>
                          <Text type="secondary">{t?.currentbackup || "الحالية"}</Text>
                          <div>
                            {countsLoading.current ? <Spin size="small" /> : <Title level={4} style={{ margin: 0 }}>{currentCounts ? (currentCounts as any)[m.key] : "-"}</Title>}
                          </div>
                        </div>
                        <Divider type="vertical" style={{ height: "100%" }} />
                        <div>
                          <Text type="secondary">{t?.selectedbackup || "المحددة"}</Text>
                          <div>
                            {countsLoading.preview ? <Spin size="small" /> : <Title level={4} style={{ margin: 0 }}>{previewCounts ? (previewCounts as any)[m.key] : "-"}</Title>}
                          </div>
                        </div>
                      </div>
                    </Card>
                  </Col>
                ))}
              </Row>
            </Space>
          </Card>

          {/* Password confirmation */}
          <div style={{marginTop: 16}}>
            <Text strong>{t?.enterPassword || "أدخل كلمة المرور للتأكيد"}</Text>
            <Input.Password
              placeholder={t?.password || "كلمة المرور"}
              value={restorePassword}
              onChange={(e) => setRestorePassword(e.target.value)}
              disabled={restoring}
              style={{ marginTop: 8 }}
            />
          </div>
        </Space>
      </Modal>

    </ConfigProvider>
  );
}
