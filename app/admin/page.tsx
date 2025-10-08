"use client";
import React, { useEffect, useState } from "react";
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
  Dropdown,
  InputNumber,
  Empty,
} from "antd";

import {
  ReloadOutlined,
  SyncOutlined,
  PlusOutlined,
  MoreOutlined,
  LockOutlined,
} from "@ant-design/icons";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../context/languageContext";
import { useTheme } from "../context/themeContext";
import { TableActions } from "../components/TableActions";
import notify from "@/lib/notify";

const { Title } = Typography;

export default function ManageCompaniesPage() {
  const { data: session, status } = useSession();
  const { lang, t } = useLanguage();
  const { mode } = useTheme();
  const router = useRouter();
  const [companies, setCompanies] = useState([]);
  const [selectedCompany, setSelectedCompany] = useState<any | null>(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [userForm] = Form.useForm();
  const [companyForm] = Form.useForm();
  const [editingUser, setEditingUser] = useState<any>(null);
  const [editingCompany, setEditingCompany] = useState<any>(null);

  const fetchCompanies = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/company");
      const data = await res.json();
      console.log('companies', data);
      setCompanies(data.companies);
    } catch (err) {
      notify.fire({ icon: "error", title: (t.error || "Failed to fetch companies") as string, showConfirmButton: false, timer: 1500 });
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async (companyId: string) => {
    if (!companyId) return;
    setLoadingUsers(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId }),
      });
      const data = await res.json();
      setUsers(data.users);
    } catch (err) {
      notify.fire({ icon: "error", title: (t.error || "Failed to fetch users") as string, showConfirmButton: false, timer: 1500 });
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    if (status === "loading") return;
    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }
    if ((session?.user as any)?.userType !== "superadmin") {
      notify.fire({ icon: "error", title: (t.notAuthorized || "You are not authorized to view this page") as string, showConfirmButton: false, timer: 2000 });
      router.replace("/");
      return;
    }
    fetchCompanies();
  }, [session, status, router]);

  const handleCompanyRowClick = (company: any) => {
    setSelectedCompany(company);
    fetchUsers(company._id);
  };

  const handleCompanyDelete = async (id: string) => {
    try {
      setLoading(true);
      const res = await fetch("/api/company", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Error");
      notify.fire({ icon: "success", title: (t.removed || "Removed successfully") as string, showConfirmButton: false, timer: 1500 });
      fetchCompanies();
    } catch (e: any) {
      notify.fire({ icon: "error", title: e.message || (t.error || "Error"), showConfirmButton: false, timer: 1500 });
    } finally {
      setLoading(false);
    }
  };

  const handleCompanyModalOk = () => {
    companyForm.validateFields().then(async (values) => {
      try {
        if (editingCompany) {
          const res = await fetch("/api/company", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: editingCompany._id, update: values }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error || (t.error || "Failed to update company"));
        } else {
          const res = await fetch("/api/company", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(values),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error || (t.error || "Failed to add company"));
        }
        setIsCompanyModalOpen(false);
        companyForm.resetFields();
        setEditingCompany(null);
        fetchCompanies();
      } catch (e: any) {
        notify.fire({ text: e.message || (t.error || "Error"), icon: "error", showConfirmButton: false, timer: 1500 });
      }
    });
  };

  const handleUserDelete = async (id: string) => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/users", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Error");
      notify.fire({ icon: "success", title: (t.removed || "Removed successfully") as string, showConfirmButton: false, timer: 1500 });
      if (selectedCompany) fetchUsers(selectedCompany._id);
    } catch (e: any) {
      notify.fire({ icon: "error", title: e.message || (t.error || "Error"), showConfirmButton: false, timer: 1500 });
    } finally {
      setLoading(false);
    }
  };

  const handleUserModalOk = () => {
    userForm.validateFields().then(async (values) => {
      try {
        if (editingUser) {
          const payload: any = { id: editingUser._id, update: { userType: values.userType } };
          if (values.password) payload.update.password = values.password;
          const res = await fetch("/api/admin/users", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error || (t.error || "Failed to update user"));
        } else {
          const res = await fetch("/api/admin/users", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ companyId: selectedCompany._id, newUser: values }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error || (t.error || "Failed to add user"));
        }
        setIsUserModalOpen(false);
        userForm.resetFields();
        setEditingUser(null);
        if (selectedCompany) fetchUsers(selectedCompany._id);
      } catch (e: any) {
        notify.fire({ text: e.message || (t.error || "Error"), icon: "error", showConfirmButton: false, timer: 1500 });
      }
    });
  };

  const companyColumns = [
    { title: t.companyName || "Company Name", dataIndex: "name", key: "name" },
    { title: t.plan || "Plan", dataIndex: "plan", key: "plan" },
    { title: t.users || "Users", dataIndex: "usersCount", key: "usersCount" },
    { title: t.files || "Files", dataIndex: "filesCount", key: "filesCount" },
    {
      title: t.actions || "Actions",
      key: "actions",
      render: (_: any, record: any) => (
        <Space>
          <TableActions
            record={record}
            onEdit={(record: any) => {
              setEditingCompany(record);
              companyForm.setFieldsValue(record);
              setIsCompanyModalOpen(true);
            }}
            onDelete={(id: string) => handleCompanyDelete(id)}
            userPermissions={{ Edit: 1, Remove: 1 }}
            isMobile={false}
            label={t.company || 'Company'}
            locale={t}
          />
        </Space>
      ),
    },
  ];

  const userColumns = [
    { title: t.userName || "User Name", dataIndex: "userName", key: "userName" },
    { title: t.userType || "User Type", dataIndex: "userType", key: "userType" },
    {
      title: t.actions || "Actions",
      key: "actions",
      render: (_: any, record: any) => (
        <Space>
          <TableActions
            record={record}
            onEdit={(record: any) => {
              setEditingUser(record);
              userForm.setFieldsValue({ ...record, password: '' });
              setIsUserModalOpen(true);
            }}
            onDelete={(id: string) => handleUserDelete(id)}
            userPermissions={{ Edit: 1, Remove: 1 }}
            isMobile={false}
            label={t.user || 'User'}
            locale={t}
          />
        </Space>
      ),
    },
  ];

  return (
    <ConfigProvider>
      <div style={{ margin: "32px auto", padding: 20, width: "100%" }} className='responsive-card-wrapper'>
        <Card
          title={t.manageCompanies || "Manage Companies"}
          style={{ borderRadius: 15, marginBottom: 20 }}
          className='responsive-card'
          extra={
            <Button
              icon={<PlusOutlined />}
              type='primary'
              shape='round'
              onClick={() => {
                setEditingCompany(null);
                companyForm.resetFields();
                setIsCompanyModalOpen(true);
              }}
            >
              {t.addCompany || "Add Company"}
            </Button>
          }
        >
          <Table
            rowKey='_id'
            columns={companyColumns}
            dataSource={companies}
            loading={loading}
            pagination={false}
            onRow={(record) => ({ onClick: () => handleCompanyRowClick(record) })}
            rowClassName={(record) => (record._id === selectedCompany?._id ? "selected-row-light" : "")}
            locale={{
              emptyText: (
                <Empty
                  description={t.noData}
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                />
              ),
            }}
          />
        </Card>

        {selectedCompany && (
          <Card
            title={`${t.users || "Users"} - ${selectedCompany.name}`}
            style={{ borderRadius: 15 }}
            className='responsive-card'
            extra={
              <Button
                icon={<PlusOutlined />}
                type='primary'
                shape='round'
                onClick={() => {
                  setEditingUser(null);
                  userForm.resetFields();
                  setIsUserModalOpen(true);
                }}
              >
                {t.addUser || "Add User"}
              </Button>
            }
          >
            <Table
              rowKey='_id'
              columns={userColumns}
              dataSource={users}
              loading={loadingUsers}
              pagination={false}
              locale={{
                emptyText: (
                  <Empty
                    description={t.noData}
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                  />
                ),
              }}
            />
          </Card>
        )}

        <Modal title={editingCompany ? (t.edit || "Edit Company") : (t.addCompany || "Add Company")} open={isCompanyModalOpen} onCancel={() => setIsCompanyModalOpen(false)} onOk={handleCompanyModalOk}>
          <Form form={companyForm} layout='vertical'>
            <br />
            <Form.Item name='name' label={t.companyName || "Company Name"} rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name='plan' label={t.plan || "Plan"} initialValue='free'>
              <Select options={[{ value: 'free', label: t.free || 'Free' }, { value: 'pro', label: t.pro || 'Pro' }, { value: 'enterprise', label: t.enterprise || 'Enterprise' }]} />
            </Form.Item>
            <Form.Item name='usersLimit' label={t.usersLimit || "Users Limit"} initialValue={5}>
              <InputNumber style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name='filesLimit' label={t.filesLimit || "Files Limit"} initialValue={100}>
              <InputNumber style={{ width: '100%' }} />
            </Form.Item>
          </Form>
        </Modal>

        <Modal title={editingUser ? (t.edit || "Edit") + ' ' + (t.user || "User") : (t.addUser || "Add User")} open={isUserModalOpen} onCancel={() => setIsUserModalOpen(false)} onOk={handleUserModalOk}>
          <Form form={userForm} layout='vertical'>
            <br />
            <Form.Item name='userName' label={t.userName || "Username"} rules={[{ required: true }]} >
              <Input placeholder={t.userName || "Username"} disabled={!!editingUser} />
            </Form.Item>
            <Form.Item name='userType' label={t.userType || "User Type"} initialValue='entry'>
              <Select options={[{ value: 'admin', label: t.admin || 'Admin' }, { value: 'entry', label: t.entry || 'Data Entry' }, { value: 'viewer', label: t.viewer || 'Data Viewer' }]} />
            </Form.Item>
            <Form.Item name='password' label={t.password || "Password"} rules={editingUser ? [] : [{ required: true }]}>
              <Input.Password placeholder={t.password || "Password"} />
            </Form.Item>
          </Form>
        </Modal>
      </div>
    </ConfigProvider>
  );
}