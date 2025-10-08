"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Button,
  Drawer,
  Flex,
  List,
  Space,
  Typography,
  Modal,
  Tooltip,
} from "antd";
import {
  BellOutlined,
  CheckCircleOutlined,
  ReloadOutlined,
  InfoCircleOutlined,
  ExclamationCircleOutlined,
  CloseCircleOutlined,
  EyeOutlined,
} from "@ant-design/icons";
import { useNotifications } from "@/hooks/useNotifications";
import { useLanguage } from "@/app/context/languageContext";
import { formatDateTime } from "@/lib/datetime";
import { useRouter } from "next/navigation";

export default function NotificationBell() {
  const { lang, t } = useLanguage();
  const placement = useMemo(() => (lang === "en" ? "right" : "left"), [lang]);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handleResize);
    handleResize();
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);

  const { notifications, unreadCount, loading, refresh, markRead, markAllRead } =
    useNotifications({ pollMs: 15000, limit: 20, page });

  const handleScroll = useMemo(() => {
    return (e: React.UIEvent<HTMLDivElement>) => {
      const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
      // Load more when scrolled to bottom and not already loading
      if (scrollHeight - (scrollTop + clientHeight) < 50 && !loading && hasMore) {
        setPage((prev) => prev + 1);
      }
    };
  }, [loading, hasMore]);

  useEffect(() => {
    // Reset page when drawer is opened
    if (open) {
      setPage(1);
      setHasMore(true);
    }
  }, [open]);

  useEffect(() => {
    // Check if we've reached the end of the list
    if (notifications.length > 0 && notifications.length % 20 !== 0) {
      setHasMore(false);
    }
  }, [notifications]);

  const handleItemClick = async (id?: any, url?: string) => {
    if (!id) return;
    await markRead(typeof id === "string" ? id : id?.toString?.());
    if (url) router.push(url);
  };

  // Modal management for prominent notifications
  const [modalOpen, setModalOpen] = useState(false);
  const [modalItem, setModalItem] = useState<any | null>(null);
  const showingRef = useRef<string | null>(null);

  const dateStr = () => new Date().toISOString().slice(0, 10);
  const getIdStr = (it: any) =>
    typeof it?._id === "string" ? it._id : it?._id?.toString?.() || "";

  const hasShown = (it: any) => {
    const id = getIdStr(it);
    const repeat = (it?.meta?.repeat as string | undefined)?.toLowerCase?.() || "once";
    if (!id) return true; // safety: don't spam if id missing
    if (repeat === "always") return false;
    if (repeat === "daily") {
      return !!localStorage.getItem(`notif_daily_${id}_${dateStr()}`);
    }
    // default once
    return !!localStorage.getItem(`notif_once_${id}`);
  };

  const markShown = (it: any) => {
    const id = getIdStr(it);
    const repeat = (it?.meta?.repeat as string | undefined)?.toLowerCase?.() || "once";
    if (!id) return;
    if (repeat === "always") return; // don't store to allow re-showing
    if (repeat === "daily") {
      localStorage.setItem(`notif_daily_${id}_${dateStr()}`, "1");
      return;
    }
    localStorage.setItem(`notif_once_${id}`, "1");
  };

  const openModalFor = (it: any) => {
    setModalItem(it);
    setModalOpen(true);
    showingRef.current = getIdStr(it);
    markShown(it);
  };

  useEffect(() => {
    if (modalOpen) return;
    // find first unread notification flagged to show as modal and not shown per repeat rules
    const candidate = notifications.find((n: any) => {
      if (!(n?.meta?.showAsModal && !n?.readAt && !hasShown(n))) return false;
      const id = getIdStr(n);
      return id && id !== showingRef.current; // don't re-open same id in this session
    });
    if (candidate) {
      openModalFor(candidate);
    }
  }, [notifications, modalOpen]);

  const renderIcon = (item: any) => {
    const colorFromMeta = item?.meta?.color as string | undefined;
    const iconFromMeta = (item?.meta?.icon as string | undefined)?.toLowerCase();
    const colorByType: Record<string, string> = {
      info: "#1677ff",
      success: "#52c41a",
      warning: "#faad14",
      error: "#f5222d",
    };
    const color = colorFromMeta || colorByType[item?.type || "info"] || undefined;
    const commonStyle: React.CSSProperties = { color, fontSize: 16 };

    switch (iconFromMeta) {
      case "info":
        return <InfoCircleOutlined style={commonStyle} />;
      case "success":
        return <CheckCircleOutlined style={commonStyle} />;
      case "warning":
        return <ExclamationCircleOutlined style={commonStyle} />;
      case "error":
        return <CloseCircleOutlined style={commonStyle} />;
      case "bell":
        return <BellOutlined style={commonStyle} />;
      default:
        // fallback to type icon
        switch (item?.type) {
          case "success":
            return <CheckCircleOutlined style={commonStyle} />;
          case "warning":
            return <ExclamationCircleOutlined style={commonStyle} />;
          case "error":
            return <CloseCircleOutlined style={commonStyle} />;
          case "info":
          default:
            return <InfoCircleOutlined style={commonStyle} />;
        }
    }
  };

  return (
    <>
      <Badge count={unreadCount} overflowCount={99} size='small'>
        <Button
          type='text'
          icon={<BellOutlined style={{ fontSize: 20 }} />}
          onClick={() => setOpen(true)}
          aria-label={t.notifications || "Notifications"}
        />
      </Badge>

      <Drawer
        title={
          <Flex justify='space-between' align='center'>
            <Typography.Text strong>{t.notifications || "Notifications"}</Typography.Text>
            <Space>
              <Tooltip title={t.refresh || "Refresh"}>
                <Button
                  //size='small'
                  onClick={refresh}
                  icon={<ReloadOutlined />}
                  loading={loading}
                />
              </Tooltip>
              <Tooltip title={t.markAllAsRead || "Mark all as read"}>
                <Button onClick={markAllRead} icon={<CheckCircleOutlined />} />
              </Tooltip>
            </Space>
          </Flex>
        }
        placement={placement as any}
        onClose={() => setOpen(false)}
        open={open}
        width={isMobile ? "100vw" : 380}
        styles={{ body: { padding: 0, maxHeight:  "100vh" } }}>
        <div
          onScroll={handleScroll}
          className="thin-scrollbar"
          style={{ height: "100%", overflow: "auto" }}
          ref={listRef}>
          <List
            locale={{ emptyText: t.noNotifications || "No notifications" }}
            dataSource={notifications}
            renderItem={(item) => (
              <List.Item
                style={{
                  cursor: "pointer",
                  background: !item.readAt ? "rgba(22,119,255,0.06)" : undefined,
                  borderRadius: 8,
                  marginBlock: 4,
                  padding: 12,
                }}
                onClick={() => handleItemClick((item as any)._id, item.url)}
              >
                <List.Item.Meta
                  title={
                    <Flex gap={8} align='center'>
                      {renderIcon(item)}
                      <Typography.Text strong>{item.title}</Typography.Text>
                      {!item.readAt && <Badge color='blue' text={t.new || "New"} />}
                    </Flex>
                  }
                  description={
                    <div>
                      {item.message && (
                        <Typography.Paragraph style={{ marginBottom: 4 }}>
                          {item.message}
                        </Typography.Paragraph>
                      )}
                      <Typography.Text type='secondary' style={{ fontSize: 12 }}>
                        {formatDateTime(item.createdAt)}
                      </Typography.Text>
                    </div>
                  }
                />
                <Flex justify='flex-end' gap={4} style={{ marginTop: 8 }}>
                  {!item.readAt ? (
                    <Tooltip title={t.markAsRead || "Mark as read"}>
                      <Button
                        size='small'
                        type='text'
                        icon={<CheckCircleOutlined />}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleItemClick((item as any)._id, undefined);
                        }}
                        aria-label={t.markAsRead || "Mark as read"}
                      />
                    </Tooltip>
                  ) : null}
                  {item.url ? (
                    <Tooltip title={t.view || "View"}>
                      <Button
                        size='small'
                        type='text'
                        icon={<EyeOutlined />}
                        onClick={(e) => {
                          e.stopPropagation();
                          router.push(item.url!);
                        }}
                        aria-label={t.view || "View"}
                      />
                    </Tooltip>
                  ) : null}
                </Flex>
              </List.Item>
            )}
          />
        </div>
      </Drawer>

      {/* Center-screen modal for prominent notifications */}
      <Modal
        centered
        open={modalOpen}
        onCancel={() => {
          setModalOpen(false);
          if (modalItem) showingRef.current = getIdStr(modalItem);
        }}
        footer={
          <Space>
            {modalItem?.url ? (
              <Button
                type='primary'
                onClick={async () => {
                  const id = getIdStr(modalItem);
                  if (id) await markRead(id);
                  setModalOpen(false);
                  router.push(modalItem.url);
                }}>
                {t.view || "View"}
              </Button>
            ) : null}
            <Button
              onClick={async () => {
                const id = getIdStr(modalItem);
                if (id) await markRead(id);
                setModalOpen(false);
              }}>
              {t.markAsRead || "Mark as read"}
            </Button>
            <Button onClick={() => setModalOpen(false)}>{t.close || "Close"}</Button>
          </Space>
        }
        title={
          <Flex gap={8} align='center'>
            {modalItem ? renderIcon(modalItem) : null}
            <Typography.Text strong>{modalItem?.title}</Typography.Text>
          </Flex>
        }>
        {modalItem?.message ? (
          <Typography.Paragraph style={{ marginBottom: 8 }}>
            {modalItem.message}
          </Typography.Paragraph>
        ) : null}
        <Typography.Text type='secondary' style={{ fontSize: 12 }}>
          {modalItem?.createdAt ? formatDateTime(modalItem.createdAt) : null}
        </Typography.Text>
      </Modal>
    </>
  );
}
