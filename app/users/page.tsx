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
  Divider,
  Empty,
} from "antd";
import {
  ReloadOutlined,
  SyncOutlined,
  PlusOutlined,
  MoreOutlined,
  LockOutlined,
  SaveOutlined,
  CloseOutlined,
} from "@ant-design/icons";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../context/languageContext";
import { formStyle, useTheme } from "../context/themeContext";
import { theme as antdTheme } from "antd";
import { TableActions } from "../components/TableActions";
import notify from "@/lib/notify";
import CompanySelect from "../components/CompanySelect";

const { Title } = Typography;
const PageName = "Users";

export default function ManageUsersPage() {
  const { data: session, status } = useSession();
  const { lang, t } = useLanguage();
  const { mode } = useTheme();
  const router = useRouter();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form] = Form.useForm();
  const [editingUser, setEditingUser] = useState<any>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [theme, setTheme] = useState(mode);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const isSuperAdmin = (session?.user as any)?.userType === "superadmin";
  const [selectedComp, setSelectedComp] = useState<string | null>(null);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      // superAdmin: list users for selected company
      const res = isSuperAdmin
        ? await fetch("/api/sadmin/users", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ compName: selectedComp }),
          })
        : await fetch("/api/users", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userName: session?.user?.name }),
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
      setUsers(data.users || []);
    } catch (err) {
      notify.fire({
        icon: "error",
        title: "Failed to fetch users",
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
    // Only admins or superadmins can access this page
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
    // For superadmin, wait until a company is chosen
    if (isSuperAdmin) {
      if (selectedComp) fetchUsers();
    } else {
      fetchUsers();
    }
  }, [session, status, router, isSuperAdmin, selectedComp]);

  const handleRowClick = (record: any) => {
    setSelectedId(record._id);
  };

  const handleRowDoubleClick = (record: any) => {
    // handle row double click
    console.log(record);
  };

  const handleDelete = async (id: string) => {
    try {
      setLoading(true);
      const res = await fetch(isSuperAdmin ? "/api/sadmin/users" : "/api/users", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isSuperAdmin
            ? { compName: selectedComp, id }
            : { id, creatorUserName: session?.user?.name }
        ),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data?.error || ((t.error || "Error") as string));
      notify.fire({
        icon: "success",
        title: t.removed || "Removed successfully",
        showConfirmButton: false,
        timer: 1500,
      });
      await fetchUsers();
    } catch (e: any) {
      notify.fire({
        icon: "error",
        title: e.message || t.error || "Error",
        showConfirmButton: true,
      });
    } finally {
      setLoading(false);
    }
  };

  // --- set isMobile screen ---
  useEffect(() => {
    const checkScreenSize = () => {
      setIsMobile(window.innerWidth <= 768); // Mobile screen width threshold
    };

    // Initial check
    checkScreenSize();

    // Add event listener for window resize
    window.addEventListener("resize", checkScreenSize);

    // Cleanup event listener on component unmount
    return () => window.removeEventListener("resize", checkScreenSize);
  }, []);

  const columns = [
    {
      title: t.userName || "User Name",
      dataIndex: "userName",
      key: "userName",
    },
    {
      title: t.userType || "User Type",
      dataIndex: "userType",
      key: "userType",
    },
    {
      title: t.actions || "Actions",
      key: "actions",
      render: (_: any, record: any) => (
        <Space>
          <TableActions
            record={record}
            onEdit={(record: any) => {
              setEditingUser(record);
              form.setFieldsValue({
                userName: record.userName,
                userType: record.userType || "entry",
                password: undefined,
                repeatPassword: undefined,
              });
              setIsModalOpen(true);
            }}
            onDelete={(id: string) => handleDelete(id)}
            userPermissions={{ Edit: record.userName != record.compName ? 1 : 0, Remove: record.userName != record.compName ? 1 : 0 }}
            isMobile={false}
            label="User"
            locale={t}
          />
        </Space>
      ),
    },
  ];

  return (
    <ConfigProvider>
      
        <Card
          title={t.users || "Users"}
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
          style={{
            height: !isMobile ? "calc(100vh - 170px)" : "",
            maxHeight: !isMobile ? "calc(100vh - 170px)" : "",
          }}
           extra={
              <>
                {isSuperAdmin && (
                  <CompanySelect
                    value={selectedComp}
                    onChange={(val) => setSelectedComp(val)}
                    style={{ margin: 5 }}
                  />
                )}
                <Tooltip title={t.refresh + " " + t.users + " 'F5'"}>
                  <Button
                    icon={<SyncOutlined />}
                    onClick={() => fetchUsers()}
                    loading={loading}
                    aria-label="Refresh"
                    style={{ margin: 5 }}
                  />
                </Tooltip>
                <Tooltip title={(t.addUser || "Add User") as string}>
                  <Button
                    icon={<PlusOutlined />}
                    type="primary"
                    style={{ margin: 5, boxShadow: "none" }}
                    onClick={() => {
                      setEditingUser(null);
                      form.resetFields();
                      setIsModalOpen(true);
                    }}
                    disabled={isSuperAdmin && !selectedComp}
                  />
                </Tooltip>
              </>
          }
        >
          <div style={{ flex: 1, minHeight: 0, overflow: "auto" }}>
          <Table
          className='thin-scrollbar'
            id="print-table"
            size="small"
            onRow={(record) => ({
              onClick: () => handleRowClick(record),
              onDoubleClick: (event) => {
                event.preventDefault(); // Prevent any default actions
                //handleRowDoubleClick(record);
              },
              style: { cursor: "pointer" },
            })}
            rowKey="userName"
            columns={columns}
            dataSource={users}
            loading={loading}
            pagination={false}
            locale={{
              emptyText: <Empty
                description={t.noData}
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />,
            }}
            scroll={{ x: "max-content" }}
            style={{ minHeight: 300 }}
            rowClassName={(record) =>
              record._id === selectedId
                ? theme === "dark"
                  ? "selected-row-dark"
                  : "selected-row-light"
                : ""
            }
          />
          </div>
        </Card>
        {/* Unified Add/Edit Modal */}
        <Modal
          // dont close modal on click outside
          maskClosable={false}
          title={
            <Divider orientation={lang === "ar" ? "right" : "left"}>
              {editingUser ? t.edit || "Edit" : t.addUser || "Add User"}
            </Divider>
          }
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
                  if (editingUser) {
                    const payload: any = {
                      id: editingUser?._id,
                      update: {
                        userType: values.userType,
                      },
                    };
                    if (values.password) {
                      payload.update.password = values.password;
                      payload.update.repeatPassword = values.repeatPassword;
                    }
                    const res = await fetch(isSuperAdmin ? "/api/sadmin/users" : "/api/users", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(
                        isSuperAdmin
                          ? { compName: selectedComp, ...payload }
                          : { creatorUserName: session?.user?.name, ...payload }
                      ),
                    });
                    const data = await res.json();
                    if (!res.ok)
                      throw new Error(data?.error || "Failed to update user");
                  } else {
                    const res = await fetch(isSuperAdmin ? "/api/sadmin/users" : "/api/users", {
                      method: "PUT",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(
                        isSuperAdmin
                          ? { compName: selectedComp, newUser: values }
                          : { creatorUserName: session?.user?.name, newUser: values }
                      ),
                    });
                    const data = await res.json();
                    if (!res.ok)
                      throw new Error(data?.error || "Failed to add user");
                    // Show credentials popup on successful add
                    const comp = isSuperAdmin ? (selectedComp || "") : ((session?.user as any)?.compName || "");
                    const finalUsername = comp
                      ? `${comp}.${values.userName}`
                      : values.userName;
                    notify.fire({
                      title: t.saved || "Saved successfully",
                      html: `<div style="text-align:${
                        lang === "ar" ? "right" : "left"
                      };direction:${lang === "ar" ? "rtl" : "ltr"}"><strong>${
                        t.userName || "Username"
                      }:</strong> ${finalUsername}<br/><strong>${
                        t.password || "Password"
                      }:</strong> ${values.password}</div>`,
                      icon: "success",
                      confirmButtonText: "OK",
                      showConfirmButton: true,
                    });
                  }
                  setIsModalOpen(false);
                  form.resetFields();
                  setEditingUser(null);
                  fetchUsers();
                } catch (e: any) {
                  notify.fire({
                    text: e.message || t.error || "Error",
                    icon: "error",
                    showConfirmButton: true,
                  });
                }
              })
              .catch(() => {});
          }}
        >
          <Form form={form} layout="vertical" style={formStyle()}>
            <br />
            <Row>
              <Col
                style={{ padding: 5 }}
                xs={{ flex: "100%" }}
                lg={{ flex: "50%" }}
                md={{ flex: "50%" }}
              >
                <Form.Item
                  name="userName"
                  label={t.userName || "Username"}
                  rules={
                    editingUser
                      ? []
                      : [
                          {
                            required: true,
                            message: (t.required || "Required") as string,
                          },
                          {
                            validator: (_, value) => {
                              if (!value) return Promise.resolve();
                              // prevent spaces in username like signup page
                              if (
                                typeof value === "string" &&
                                value.includes(" ")
                              ) {
                                const cleaned = value.replace(/\s+/g, ".");
                                form.setFieldsValue({ userName: cleaned });
                              }
                              // check existence within current company users list
                              const exists = users?.some(
                                (u: any) =>
                                  u?.userName === ((isSuperAdmin ? selectedComp : (session?.user as any)?.compName) + "." + value)
                              );
                              if (exists) {
                                return Promise.reject(
                                  new Error(
                                    t.userNameExists ||
                                      "Username already registered!"
                                  )
                                );
                              }
                              return Promise.resolve();
                            },
                          },
                        ]
                  }
                  validateTrigger="onChange"
                >
                  <Input
                    prefix={
                      ((isSuperAdmin ? selectedComp : (session?.user as any)?.compName) && !editingUser)
                        ? ((isSuperAdmin ? selectedComp : (session?.user as any)?.compName) + ".")
                        : ""
                    }
                    placeholder={t.userName || "Username"}
                    disabled={!!editingUser}
                    style={
                      editingUser && lang === "ar"
                        ? { direction: "rtl" }
                        : { direction: "ltr" }
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val && val.includes(" ")) {
                        const cleaned = val.replace(/\s+/g, ".");
                        form.setFieldsValue({ userName: cleaned });
                      }
                    }}
                  />
                </Form.Item>
              </Col>

              <Col
                style={{ padding: 5 }}
                xs={{ flex: "100%" }}
                lg={{ flex: "50%" }}
                md={{ flex: "50%" }}
              >
                <Form.Item
                  name="userType"
                  label={t.userType || "User Type"}
                  rules={[
                    {
                      required: true,
                      message: (t.requiredUserType ||
                        "Please select a User Type!") as string,
                    },
                  ]}
                  initialValue="entry"
                >
                  <Select
                    options={[
                      { value: "admin", label: t.admin || "Admin" },
                      { value: "entry", label: t.entry || "Data Entry" },
                      { value: "viewer", label: t.viewer || "Data Viewer" },
                    ]}
                  />
                </Form.Item>
              </Col>

              <Col
                style={{ padding: 5 }}
                xs={{ flex: "100%" }}
                lg={{ flex: "50%" }}
                md={{ flex: "50%" }}
              >
                <Form.Item
                  name="password"
                  label={t.password || "Password"}
                  rules={
                    editingUser
                      ? []
                      : [
                          {
                            required: true,
                            message: (t.required || "Required") as string,
                          },
                          {
                            validator: (_, value) => {
                              if (!value) return Promise.resolve();
                              if (value.length < 8) {
                                return Promise.reject(
                                  t.passwordLength ||
                                    "Password must be at least 8 characters long!"
                                );
                              }
                              return Promise.resolve();
                            },
                          },
                        ]
                  }
                >
                  <Input.Password
                    placeholder={t.password || "Password"}
                    prefix={<LockOutlined />}
                  />
                </Form.Item>
              </Col>

              <Col
                style={{ padding: 5 }}
                xs={{ flex: "100%" }}
                md={{ flex: "50%" }}
                lg={{ flex: "50%" }}
              >
                <Form.Item
                  name="repeatPassword"
                  label={t.repeatPassword || "Repeat Password"}
                  dependencies={["password"]}
                  rules={[
                    ...(editingUser
                      ? []
                      : [
                          {
                            required: true,
                            message: (t.required || "Required") as string,
                          },
                        ]),
                    ({ getFieldValue }) => ({
                      validator(_, value) {
                        const pwd = getFieldValue("password");
                        if (!pwd && !value) return Promise.resolve();
                        if (pwd === value) return Promise.resolve();
                        return Promise.reject(
                          new Error(
                            t.passwordsDoNotMatch || "Passwords do not match"
                          )
                        );
                      },
                    }),
                  ]}
                >
                  <Input.Password
                    placeholder={t.repeatPassword || "Repeat Password"}
                    prefix={<LockOutlined />}
                  />
                </Form.Item>
              </Col>
            </Row>
          </Form>
        </Modal>
       
    </ConfigProvider>
  );
}
