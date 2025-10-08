"use client";
import React, { useEffect, useMemo, useState } from "react";
import {
  Table,
  Button,
  Space,
  Typography,
  ConfigProvider,
  Card,
  Tooltip,
  Modal,
  Form,
  Input,
  Select,
  Flex,
  Col,
  Row,
  Divider,
  Empty,
  Switch,
  DatePicker,
  InputNumber,
} from "antd";
import {
  SyncOutlined,
  PlusOutlined,
  SaveOutlined,
  CloseOutlined,
} from "@ant-design/icons";
import dayjs, { Dayjs } from "dayjs";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../context/languageContext";
import { formStyle } from "../context/themeContext";
import { TableActions } from "../components/TableActions";
import notify from "@/lib/notify";

const PageName = "Companies";

export default function ManageCompaniesPage() {
  const { data: session, status } = useSession();
  const { lang, t } = useLanguage();
  const router = useRouter();
  const [companies, setCompanies] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form] = Form.useForm();
  const [editing, setEditing] = useState<any>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const fetchCompanies = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/sadmin/companies", {
        method: "GET",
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
      setCompanies(data.companies || []);
    } catch (err) {
      notify.fire({
        icon: "error",
        title: t.error || "Error",
        showConfirmButton: false,
        timer: 1500,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (status === "loading") return;
    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }
    if ((session?.user as any)?.userType !== "superadmin") {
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
    fetchCompanies();
  }, [session, status, router]);

  // --- set isMobile screen ---
  useEffect(() => {
    const checkScreenSize = () => setIsMobile(window.innerWidth <= 768);
    checkScreenSize();
    window.addEventListener("resize", checkScreenSize);
    return () => window.removeEventListener("resize", checkScreenSize);
  }, []);

  const columns = [
    {
      title: t.company || "Company",
      dataIndex: "name",
      key: "name",
    },
    {
      title: t.plan || "Plan",
      dataIndex: "plan",
      key: "plan",
    },
    {
      title: t.usersLimit || "Users Limit",
      dataIndex: "usersLimit",
      key: "usersLimit",
      width: 110,
    },
    {
      title: t.filesLimit || "Files Limit",
      dataIndex: "filesLimit",
      key: "filesLimit",
      width: 110,
    },
    {
      title: t.active || "Active",
      dataIndex: "active",
      key: "active",
      width: 90,
      render: (val: boolean) => (val ? (t.yes || "Yes") : (t.no || "No")),
    },
    {
      title: t.activationDate || "Activation Date",
      dataIndex: "activationDate",
      key: "activationDate",
      render: (d: string | null) => (d ? dayjs(d).format("YYYY-MM-DD") : "-"),
    },
    {
      title: t.expiryDate || "Expiry Date",
      dataIndex: "expiryDate",
      key: "expiryDate",
      render: (d: string | null) => (d ? dayjs(d).format("YYYY-MM-DD") : "-"),
    },
    {
      title: t.actions || "Actions",
      key: "actions",
      fixed: "right" as const,
      width: 120,
      render: (_: any, record: any) => (
        <Space>
          <TableActions
            record={record}
            onEdit={(rec: any) => {
              setEditing(rec);
              form.setFieldsValue({
                name: rec.name,
                plan: rec.plan || "free",
                usersLimit: rec.usersLimit ?? 3,
                filesLimit: rec.filesLimit ?? 1000,
                active: !!rec.active,
                activationDate: rec.activationDate ? dayjs(rec.activationDate) : null,
                expiryDate: rec.expiryDate ? dayjs(rec.expiryDate) : null,
              });
              setIsModalOpen(true);
            }}
            onDelete={async (_id: string) => {
              try {
                setLoading(true);
                const res = await fetch("/api/sadmin/companies", {
                  method: "DELETE",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ id: record._id }),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data?.error || (t.error || "Error"));
                notify.fire({
                  icon: "success",
                  title: t.removed || "Removed successfully",
                  showConfirmButton: false,
                  timer: 1500,
                });
                await fetchCompanies();
              } catch (e: any) {
                notify.fire({ icon: "error", title: e.message || t.error || "Error", showConfirmButton: true });
              } finally {
                setLoading(false);
              }
            }}
            userPermissions={{ Edit: 1, Remove: 1 }}
            isMobile={false}
            label="Company"
            locale={t}
          />
        </Space>
      ),
    },
  ];

  return (
    <ConfigProvider>
      <Card
        title={t.companies || "Companies"}
        variant="borderless"
        headStyle={{ padding: isMobile ? "8px 12px" : undefined }}
        bodyStyle={{
          padding: isMobile ? 12 : 15,
          display: "flex",
          flexDirection: "column",
          gap: isMobile ? 8 : 12,
          height: "100%",
          overflow: "hidden",
        }}
        style={{ height: !isMobile ? "calc(100vh - 170px)" : "", maxHeight: !isMobile ? "calc(100vh - 170px)" : "" }}
        extra={
          <>
            <Tooltip title={(t.refresh || "Refresh") + " " + (t.companies || "Companies") + " 'F5'"}>
              <Button icon={<SyncOutlined />} onClick={() => fetchCompanies()} loading={loading} aria-label="Refresh" style={{ margin: 5 }} />
            </Tooltip>
            <Tooltip title={(t.addCompany || "Add Company") as string}>
              <Button
                icon={<PlusOutlined />}
                type="primary"
                style={{ margin: 5, boxShadow: "none" }}
                onClick={() => {
                  setEditing(null);
                  form.resetFields();
                  form.setFieldsValue({ plan: "free", usersLimit: 3, filesLimit: 1000, active: true });
                  setIsModalOpen(true);
                }}
              />
            </Tooltip>
          </>
        }
      >
        <div style={{ flex: 1, minHeight: 0, overflow: "auto" }}>
          <Table
            className="thin-scrollbar"
            id="print-table"
            size="small"
            rowKey={(r) => r._id || r.name}
            columns={columns as any}
            dataSource={companies}
            loading={loading}
            pagination={false}
            locale={{
              emptyText: <Empty description={t.noData} image={Empty.PRESENTED_IMAGE_SIMPLE} />,
            }}
            scroll={{ x: "max-content" }}
            style={{ minHeight: 300 }}
            onRow={(record) => ({
              onClick: () => setSelectedId(record._id),
              style: { cursor: "pointer" },
            })}
            rowClassName={(record) => (record._id === selectedId ? "selected-row-light" : "")}
          />
        </div>
      </Card>

      {/* Create / Edit Modal */}
      <Modal
        maskClosable={false}
        title={<Divider orientation={lang === "ar" ? "right" : "left"}>{editing ? (t.edit || "Edit") : (t.addCompany || "Add Company")}</Divider>}
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        okText={t.save || "Save"}
        okButtonProps={{ icon: <SaveOutlined /> }}
        cancelText={t.cancel || "Cancel"}
        cancelButtonProps={{ icon: <CloseOutlined /> }}
        onOk={() => {
          form
            .validateFields()
            .then(async (values) => {
              try {
                if (editing) {
                  const payload: any = {
                    id: editing?._id,
                    update: {
                      name: values.name,
                      plan: values.plan,
                      usersLimit: values.usersLimit,
                      filesLimit: values.filesLimit,
                      active: values.active,
                      activationDate: values.activationDate ? (values.activationDate as Dayjs).toDate() : null,
                      expiryDate: values.expiryDate ? (values.expiryDate as Dayjs).toDate() : null,
                    },
                  };
                  const res = await fetch("/api/sadmin/companies", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                  });
                  const data = await res.json();
                  if (!res.ok) throw new Error(data?.error || "Failed to update company");
                } else {
                  const res = await fetch("/api/sadmin/companies", {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      name: values.name,
                      plan: values.plan,
                      usersLimit: values.usersLimit,
                      filesLimit: values.filesLimit,
                      active: values.active,
                      activationDate: values.activationDate ? (values.activationDate as Dayjs).toDate() : null,
                      expiryDate: values.expiryDate ? (values.expiryDate as Dayjs).toDate() : null,
                    }),
                  });
                  const data = await res.json();
                  if (!res.ok) throw new Error(data?.error || "Failed to add company");
                }
                setIsModalOpen(false);
                form.resetFields();
                setEditing(null);
                fetchCompanies();
              } catch (e: any) {
                notify.fire({ text: e.message || t.error || "Error", icon: "error", showConfirmButton: true });
              }
            })
            .catch(() => {});
        }}
      >
        <Form form={form} layout="vertical" style={formStyle()}>
          <br />
          <Row>
            <Col style={{ padding: 5 }} xs={{ flex: "100%" }} lg={{ flex: "50%" }} md={{ flex: "50%" }}>
              <Form.Item
                name="name"
                label={t.company || "Company"}
                rules={[{ required: true, message: (t.required || "Required") as string }]}
              >
                <Input placeholder={t.company || "Company"} disabled={!!editing} />
              </Form.Item>
            </Col>
            <Col style={{ padding: 5 }} xs={{ flex: "100%" }} lg={{ flex: "50%" }} md={{ flex: "50%" }}>
              <Form.Item
                name="plan"
                label={t.plan || "Plan"}
                rules={[{ required: true, message: (t.required || "Required") as string }]}
                initialValue="free"
              >
                <Select
                  options={[
                    { value: "free", label: t.free || "Free" },
                    { value: "basic", label: t.basic || "Basic" },
                    { value: "pro", label: t.pro || "Pro" },
                    { value: "enterprise", label: t.enterprise || "Enterprise" },
                  ]}
                />
              </Form.Item>
            </Col>

            <Col style={{ padding: 5 }} xs={{ flex: "100%" }} lg={{ flex: "50%" }} md={{ flex: "50%" }}>
              <Form.Item name="usersLimit" label={t.usersLimit || "Users Limit"} rules={[{ required: true }]}>
                <InputNumber style={{ width: "100%" }} min={0} />
              </Form.Item>
            </Col>
            <Col style={{ padding: 5 }} xs={{ flex: "100%" }} lg={{ flex: "50%" }} md={{ flex: "50%" }}>
              <Form.Item name="filesLimit" label={t.filesLimit || "Files Limit"} rules={[{ required: true }]}>
                <InputNumber style={{ width: "100%" }} min={0} />
              </Form.Item>
            </Col>

            <Col style={{ padding: 5 }} xs={{ flex: "100%" }} lg={{ flex: "50%" }} md={{ flex: "50%" }}>
              <Form.Item name="active" label={t.active || "Active"} valuePropName="checked" initialValue={true}>
                <Switch />
              </Form.Item>
            </Col>
            <Col style={{ padding: 5 }} xs={{ flex: "100%" }} lg={{ flex: "50%" }} md={{ flex: "50%" }}>
              <Form.Item name="activationDate" label={t.activationDate || "Activation Date"}>
                <DatePicker style={{ width: "100%" }} />
              </Form.Item>
            </Col>

            <Col style={{ padding: 5 }} xs={{ flex: "100%" }} lg={{ flex: "50%" }} md={{ flex: "50%" }}>
              <Form.Item name="expiryDate" label={t.expiryDate || "Expiry Date"}>
                <DatePicker style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </ConfigProvider>
  );
}
