"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Card,
  Form,
  Input,
  Select,
  Button,
  Space,
  Typography,
  Divider,
  ConfigProvider,
  Checkbox,
  Table,
  Tag,
  Modal,
  Popconfirm,
  Empty,
} from "antd";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useLanguage } from "@/app/context/languageContext";
import notify from "@/lib/notify";
import { formatDateTime } from "@/lib/datetime";

const { Title, Text } = Typography;

// Preset choices (labels will be overridden with translations at render time)
const typeOptions = [
  { value: "info", label: "Info" },
  { value: "success", label: "Success" },
  { value: "warning", label: "Warning" },
  { value: "error", label: "Error" },
];

const iconOptions = [
  { value: "bell", label: "Bell" },
  { value: "info", label: "Info" },
  { value: "success", label: "Success" },
  { value: "warning", label: "Warning" },
  { value: "error", label: "Error" },
];

const colorOptions = [
  { value: "#1677ff", label: "Blue" },
  { value: "#52c41a", label: "Green" },
  { value: "#faad14", label: "Orange" },
  { value: "#f5222d", label: "Red" },
  { value: "#722ed1", label: "Purple" },
];

const repeatOptions = [
  { value: "once", label: "Once" },
  { value: "always", label: "Always" },
  { value: "daily", label: "Daily" },
];

export default function AdminNotificationsPage() {
  const router = useRouter();
  const { t, lang } = useLanguage();
  const { data: session, status } = useSession();

  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);

  const [companies, setCompanies] = useState<any[]>([]);
  const [companyId, setCompanyId] = useState<string | undefined>();
  const [companyCompName, setCompanyCompName] = useState<string | undefined>();

  const [users, setUsers] = useState<any[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);

  // Management table state
  const [items, setItems] = useState<any[]>([]);
  const [tableLoading, setTableLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [readFilter, setReadFilter] = useState<"all" | "read" | "unread">("all");
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);

  // Superadmin-only filter separate from send form
  const [filterCompanyId, setFilterCompanyId] = useState<string | undefined>();
  const [filterCompName, setFilterCompName] = useState<string | undefined>();

  // Edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [editLoading, setEditLoading] = useState(false);
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [editForm] = Form.useForm();

  const isAdmin = (session?.user as any)?.userType === "admin";
  const isSuperadmin = (session?.user as any)?.userType === "superadmin";
  const compNameFromSession = (session?.user as any)?.compName as string | undefined;
  const userNameFromSession = (session?.user as any)?.name as string | undefined;

  useEffect(() => {
    if (status === "loading") return;
    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }
    if (!isAdmin && !isSuperadmin) {
      notify.fire({ icon: "error", title: (t.noPermission || "Not authorized") as string, timer: 1500, showConfirmButton: false });
      router.replace("/");
      return;
    }

    // Superadmin can choose company
    if (isSuperadmin) {
      fetchCompanies();
    } else {
      // Admin: pre-load users of their company
      fetchUsersForAdmin();
    }
  }, [status, isAdmin, isSuperadmin]);

  const fetchCompanies = async () => {
    try {
      const res = await fetch("/api/company");
      const data = await res.json();
      setCompanies(data.companies || []);
    } catch (e) {
      setCompanies([]);
    }
  };

  const fetchUsersForCompanyId = async (cid: string) => {
    if (!cid) return;
    setUsersLoading(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: cid }),
      });
      const data = await res.json();
      setUsers(Array.isArray(data.users) ? data.users : []);
    } catch (e) {
      setUsers([]);
    } finally {
      setUsersLoading(false);
    }
  };

  const fetchUsersForAdmin = async () => {
    if (!userNameFromSession) return;
    setUsersLoading(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userName: userNameFromSession }),
      });
      const data = await res.json();
      setUsers(Array.isArray(data.users) ? data.users : []);
    } catch (e) {
      setUsers([]);
    } finally {
      setUsersLoading(false);
    }
  };

  const onCompanyChange = (val?: string) => {
    setCompanyId(val);
    const comp = companies.find((c) => c._id === val || c._id?.toString?.() === val);
    setCompanyCompName(comp?.name);
    if (val) fetchUsersForCompanyId(val);
  };

  // Filter company change (for table)
  const onFilterCompanyChange = (val?: string) => {
    setFilterCompanyId(val);
    const comp = companies.find((c) => c._id === val || c._id?.toString?.() === val);
    setFilterCompName(comp?.name);
  };

  const targetType = Form.useWatch("targetType", form) || "users";

  const userOptions = useMemo(
    () => users.map((u) => ({ value: u._id?.toString?.() || u._id, label: u.userName })),
    [users]
  );

  const companyOptions = useMemo(
    () => companies.map((c) => ({ value: c._id?.toString?.() || c._id, label: c.name })),
    [companies]
  );

  // Fetch management table
  const fetchAdminNotifications = async (opts?: { page?: number; pageSize?: number; read?: string }) => {
    setTableLoading(true);
    try {
      const p = opts?.page ?? page;
      const ps = opts?.pageSize ?? pageSize;
      const r = (opts?.read ?? readFilter) as string;
      const params = new URLSearchParams({ page: String(p), pageSize: String(ps), read: r });
      if (isSuperadmin && filterCompName) params.set("compName", filterCompName);
      const res = await fetch(`/api/admin/notifications?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed");
      setItems(Array.isArray(data.items) ? data.items : []);
      setTotal(data.total || 0);
      setPage(data.page || p);
      setPageSize(data.pageSize || ps);
    } catch (e) {
      setItems([]);
      setTotal(0);
    } finally {
      setTableLoading(false);
    }
  };

  useEffect(() => {
    if (status !== "authenticated") return;
    fetchAdminNotifications({ page: 1 });
  }, [status, readFilter, filterCompName]);

  const onDeleteSelected = async () => {
    if (!selectedRowKeys.length) return;
    try {
      setTableLoading(true);
      const res = await fetch("/api/admin/notifications", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedRowKeys }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Delete failed");
      notify.success("Deleted");
      setSelectedRowKeys([]);
      fetchAdminNotifications();
    } catch (e: any) {
      notify.error(e.message || "Error");
    } finally {
      setTableLoading(false);
    }
  };

  const openEdit = (record: any) => {
    setEditingItem(record);
    const meta = record.meta || {};
    editForm.setFieldsValue({
      title: record.title,
      message: record.message,
      url: record.url,
      type: record.type || undefined,
      icon: meta.icon,
      color: meta.color,
      repeat: meta.repeat || "once",
      showAsModal: !!meta.showAsModal,
      read: !!record.readAt,
    });
    setEditOpen(true);
  };

  const submitEdit = async () => {
    try {
      const values = await editForm.validateFields();
      setEditLoading(true);
      const meta: any = {};
      if (values.icon) meta.icon = values.icon;
      if (values.color) meta.color = values.color;
      if (values.repeat) meta.repeat = values.repeat;
      if (values.showAsModal) meta.showAsModal = true;

      const body: any = {
        id: editingItem?._id?.toString?.() || editingItem?._id,
        title: values.title,
        message: values.message,
        url: values.url,
        type: values.type,
        meta,
        readAt: values.read ? new Date().toISOString() : null,
      };
      const res = await fetch("/api/admin/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Update failed");
      notify.success("Updated");
      setEditOpen(false);
      setEditingItem(null);
      fetchAdminNotifications();
    } catch (e: any) {
      notify.error(e.message || "Error");
    } finally {
      setEditLoading(false);
    }
  };

  const submit = async () => {
    try {
      const values = await form.validateFields();
      setLoading(true);

      const { title, message, url, type, icon, color, repeat, showAsModal } = values;
      const meta: any = {};
      if (icon) meta.icon = icon;
      if (color) meta.color = color;
      if (repeat) meta.repeat = repeat;
      if (showAsModal) meta.showAsModal = true;

      let payload: any = { title, message, url, type, meta };

      if (values.targetType === "users") {
        const selectedUsers: string[] = values.users || [];
        if (!selectedUsers.length) throw new Error((t.required || "Select at least one user") as string);
        payload = { ...payload, targetType: "users", users: selectedUsers };
      } else {
        // company target
        const comp = isSuperadmin ? companyCompName : compNameFromSession;
        if (!comp) throw new Error((t.required || "Company is required") as string);
        payload = { ...payload, targetType: "company", compName: comp };
      }

      const res = await fetch("/api/notifications/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || (t.error || "Failed") as string);

      notify.fire({ icon: "success", title: (t.saved || "Notifications sent") as string, showConfirmButton: false, timer: 1500 });
      form.resetFields(["users", "title", "message", "url", "type", "icon", "color", "repeat"]);
    } catch (e: any) {
      notify.fire({ icon: "error", title: e.message || (t.error || "Error"), showConfirmButton: false, timer: 1800 });
    } finally {
      setLoading(false);
    }
  };

  return (
    <ConfigProvider>
      <div style={{ margin: "32px auto", padding: 20, width: "100%" }} className="responsive-card-wrapper">
        <Card title={<Title level={4}>{t.notifications || "Notifications"}</Title>} style={{ borderRadius: 15 }} className="responsive-card">
          <Form form={form} layout="vertical" initialValues={{ targetType: "users", type: "info", repeat: "once" }}>
            <Form.Item name="targetType" label="Target">
              <Select
                options={[
                  { value: "users", label: "Specific Users" },
                  { value: "company", label: "Whole Company" },
                ]}
                onChange={() => {
                  // reset users on target switch
                  form.setFieldValue("users", []);
                }}
              />
            </Form.Item>

            {targetType === "company" ? (
              isSuperadmin ? (
                <Form.Item name="companyId" label={t.company || "Company"} rules={[{ required: true }]}> 
                  <Select
                    showSearch
                    placeholder={(t.selectCompany || "Select company") as string}
                    options={companyOptions}
                    onChange={onCompanyChange}
                    filterOption={(input, option) => (option?.label as string).toLowerCase().includes(input.toLowerCase())}
                  />
                </Form.Item>
              ) : (
                <Form.Item label={t.company || "Company"}>
                  <Input value={compNameFromSession || ""} disabled />
                </Form.Item>
              )
            ) : (
              <Form.Item name="users" label={t.users || "Users"} rules={[{ required: true, message: (t.required || "Select at least one user") as string }]}>
                <Select
                  mode="multiple"
                  showSearch
                  placeholder={(t.selectUser || "Select users") as string}
                  loading={usersLoading}
                  options={userOptions}
                  filterOption={(input, option) => (option?.label as string).toLowerCase().includes(input.toLowerCase())}
                />
              </Form.Item>
            )}

            <Divider />

            <Form.Item name="title" label={t.title || "Title"} rules={[{ required: true }]}> 
              <Input maxLength={120} showCount placeholder="Notification title" />
            </Form.Item>
            <Form.Item name="message" label="Message">
              <Input.TextArea rows={3} maxLength={500} showCount placeholder="Optional message" />
            </Form.Item>
            <Form.Item name="url" label={t.url || "URL"}>
              <Input placeholder="Optional link (e.g., /dashboard)" />
            </Form.Item>

            <Space size={16} wrap>
              <Form.Item name="type" label="Type">
                <Select options={typeOptions} style={{ minWidth: 160 }} />
              </Form.Item>
              <Form.Item name="icon" label="Icon">
                <Select allowClear placeholder="Auto based on type" options={iconOptions} style={{ minWidth: 180 }} />
              </Form.Item>
              <Form.Item name="color" label="Color">
                <Select
                  allowClear
                  placeholder="Optional color"
                  options={colorOptions}
                  style={{ minWidth: 160 }}
                />
              </Form.Item>
              <Form.Item name="repeat" label="Repeat">
                <Select options={repeatOptions} style={{ minWidth: 160 }} />
              </Form.Item>
              <Form.Item name="showAsModal" valuePropName="checked" label=" ">
                <Checkbox>Show as modal popup</Checkbox>
              </Form.Item>
            </Space>

            <Divider />

            <Space>
              <Button type="primary" onClick={submit} loading={loading}>
                {t.create || "Send"}
              </Button>
              <Button onClick={() => form.resetFields()}>{t.reset || "Reset"}</Button>
            </Space>
          </Form>
        </Card>

        <Card title={<Title level={4}>{t.notifications || "Notifications"}</Title>} style={{ borderRadius: 15, marginTop: 16 }} className="responsive-card">
          <Space wrap style={{ marginBottom: 12 }}>
            {isSuperadmin && (
              <Select
                allowClear
                placeholder={(t.selectCompany || "Filter by company") as string}
                style={{ minWidth: 220 }}
                options={companyOptions}
                value={filterCompanyId}
                onChange={onFilterCompanyChange}
              />
            )}
            <Select
              style={{ minWidth: 160 }}
              value={readFilter}
              onChange={(v) => setReadFilter(v)}
              options={[
                { value: "all", label: t.all || "All" },
                { value: "unread", label: "Unread" },
                { value: "read", label: "Read" },
              ]}
            />
            <Button onClick={() => fetchAdminNotifications()} loading={tableLoading}>{t.refresh || "Refresh"}</Button>
            <Popconfirm
              title={t.deleteConfirm || "Delete selected?"}
              okText={t.delete || "Delete"}
              okButtonProps={{ danger: true }}
              onConfirm={onDeleteSelected}
              disabled={!selectedRowKeys.length}
            >
              <Button danger disabled={!selectedRowKeys.length}>{t.remove || "Delete Selected"}</Button>
            </Popconfirm>
          </Space>

          <Table
            rowKey={(r) => r._id?.toString?.() || r._id}
            loading={tableLoading}
            dataSource={items}
            pagination={{
              total,
              current: page,
              pageSize,
              showSizeChanger: true,
              onChange: (p, ps) => {
                setPage(p);
                setPageSize(ps);
                fetchAdminNotifications({ page: p, pageSize: ps });
              },
            }}
            rowSelection={{
              selectedRowKeys,
              onChange: setSelectedRowKeys,
            }}
            columns={[
              { title: t.user || "User", dataIndex: ["user", "userName"], key: "user" },
              { title: t.company || "Company", dataIndex: "compName", key: "compName" },
              { title: t.title || "Title", dataIndex: "title", key: "title" },
              {
                title: "Type",
                dataIndex: "type",
                key: "type",
                render: (val) => (val ? <Tag color="blue">{val}</Tag> : <Tag>default</Tag>),
              },
              {
                title: "Modal",
                key: "modal",
                render: (_, r) => (r?.meta?.showAsModal ? <Tag color="purple">Modal</Tag> : null),
              },
              {
                title: "Read",
                key: "read",
                render: (_, r) =>
                  r.readAt ? (
                    <Tag color="green">Read</Tag>
                  ) : (
                    <Tag color="red">Unread</Tag>
                  ),
              },
              {
                title: t.timestamp || "Created",
                dataIndex: "createdAt",
                key: "createdAt",
                render: (d) => (d ? formatDateTime(d) : ""),
              },
              {
                title: t.actions || "Actions",
                key: "actions",
                render: (_, r) => (
                  <Space>
                    <Button size="small" onClick={() => openEdit(r)}>{t.edit || "Edit"}</Button>
                    <Popconfirm
                      title={t.deleteConfirm || "Delete this notification?"}
                      okText={t.delete || "Delete"}
                      okButtonProps={{ danger: true }}
                      onConfirm={async () => {
                        await fetch("/api/admin/notifications", {
                          method: "DELETE",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ ids: [r._id?.toString?.() || r._id] }),
                        });
                        fetchAdminNotifications();
                      }}
                    >
                      <Button size="small" danger>{t.delete || "Delete"}</Button>
                    </Popconfirm>
                  </Space>
                ),
              },
            ]}
            locale={{
              emptyText: (
                <Empty
                  description={t.noData}
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                />
              ),
            }}
          />

          <Modal
            open={editOpen}
            onCancel={() => setEditOpen(false)}
            title={t.edit || "Edit"}
            footer={
              <Space>
                <Button onClick={() => setEditOpen(false)}>{t.cancel || "Cancel"}</Button>
                <Button type="primary" loading={editLoading} onClick={submitEdit}>{t.save || "Save"}</Button>
              </Space>
            }
          >
            <Form layout="vertical" form={editForm}>
              <Form.Item name="title" label={t.title || "Title"} rules={[{ required: true }]}> 
                <Input maxLength={120} showCount />
              </Form.Item>
              <Form.Item name="message" label="Message">
                <Input.TextArea rows={3} maxLength={500} showCount />
              </Form.Item>
              <Form.Item name="url" label={t.url || "URL"}>
                <Input />
              </Form.Item>
              <Space wrap>
                <Form.Item name="type" label="Type">
                  <Select options={typeOptions} style={{ minWidth: 160 }} />
                </Form.Item>
                <Form.Item name="icon" label="Icon">
                  <Select allowClear placeholder="Auto based on type" options={iconOptions} style={{ minWidth: 180 }} />
                </Form.Item>
                <Form.Item name="color" label="Color">
                  <Select allowClear placeholder="Optional color" options={colorOptions} style={{ minWidth: 160 }} />
                </Form.Item>
                <Form.Item name="repeat" label="Repeat">
                  <Select options={repeatOptions} style={{ minWidth: 160 }} />
                </Form.Item>
                <Form.Item name="showAsModal" valuePropName="checked" label=" ">
                  <Checkbox>Show as modal popup</Checkbox>
                </Form.Item>
                <Form.Item name="read" valuePropName="checked" label=" ">
                  <Checkbox>{t.markAsRead || "Mark as read"}</Checkbox>
                </Form.Item>
              </Space>
            </Form>
          </Modal>
        </Card>
      </div>
    </ConfigProvider>
  );
}
