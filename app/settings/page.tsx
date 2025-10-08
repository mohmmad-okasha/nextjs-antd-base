"use client";

import { useSession, signOut } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import {
  Card,
  Form,
  Input,
  Button,
  message,
  Spin,
  Typography,
  Divider,
  Space,
  Row,
  Col,
  Flex,
  ConfigProvider,
  Alert,
  Progress,
  Tag,
  Tooltip,
  Checkbox,
  Radio,
  Collapse,
  Switch,
} from "antd";
import {
  LockOutlined,
  UserOutlined,
  BellOutlined,
  SafetyOutlined,
  CheckCircleOutlined,
  InfoCircleOutlined,
  PlusOutlined,
  SendOutlined,
  CloseOutlined,
  EditOutlined,
  PhoneOutlined,
  WarningOutlined,
  SyncOutlined,
  SettingOutlined,
  SketchOutlined,
} from "@ant-design/icons";
import { Select, Upload, Slider, UploadFile } from "antd";
import type { CollapseProps, SegmentedProps } from "antd";
import PhoneInput from "@/app/components/PhoneInput";
import { auth } from "@/lib/firebase";
import { RecaptchaVerifier, signInWithPhoneNumber } from "firebase/auth";
import notify from "@/lib/notify";
import { useLanguage } from "../context/languageContext";
import { formStyle, useTheme } from "@/app/context/themeContext";
import { formatDate } from "@/lib/datetime";
import { PayPalScriptProvider, PayPalButtons } from "@paypal/react-paypal-js";
import Swal from "sweetalert2";
import { getUserData } from "@/lib/api-helpers";

const { Title, Text, Paragraph } = Typography;
const { Item } = Form;

type SegmentType = "account" | "security" | "notifications" | "privacy" | "backup";

type UserSession = {
  user?: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
    organization?: string;
  };
};

const SettingsPage = () => {
  const { lang, t } = useLanguage();
  const { data: session, status } = useSession() as {
    data: UserSession;
    status: string;
  };
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [activeSegment, setActiveSegment] = useState<SegmentType>("account");
  const [accountForm] = Form.useForm();
  const [passwordForm] = Form.useForm();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [language, setLanguage] = useState("ar");
  const [sessionTimeout, setSessionTimeout] = useState(30);
  const [logoPreview, setLogoPreview] = useState<string>("");
  const [logoUploading, setLogoUploading] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const { setLang } = useLanguage();
  // Backup/Restore state

  const [selectedTables, setSelectedTables] = useState<string[]>([]);
  const [isMobile, setIsMobile] = useState(false);
  // Subscription state
  const [subLoading, setSubLoading] = useState<boolean>(false);
  const [subscription, setSubscription] = useState<any>(null);
  // Payment/Plans state
  const plans = [
    { key: "monthly", name: "الخطة الشهرية", days: 30, amount: 10 },
    { key: "quarterly", name: "الخطة ربع السنوية", days: 90, amount: 27 },
    { key: "yearly", name: "الخطة السنوية", days: 365, amount: 96 },
  ];
  const [selectedPlan, setSelectedPlan] = useState<string>("monthly");
  const [currency, setCurrency] = useState<string>("USD");
  // PayPal Hosted Fields state
  const [paypalReady, setPaypalReady] = useState<boolean>(false);
  const [hostedFieldsReady, setHostedFieldsReady] = useState<boolean>(false);
  const [hostedFieldsEligible, setHostedFieldsEligible] = useState<boolean | null>(null);
  const [initializingHF, setInitializingHF] = useState<boolean>(false);
  const [paying, setPaying] = useState<boolean>(false);
  const hfInstanceRef = useRef<any>(null);
  const currentOrderIdRef = useRef<string | null>(null);
  const paypalScriptKeyRef = useRef<string>("");

  // Ensure PayPal Hosted Fields is loaded and rendered
  const ensurePayPalHostedFieldsLoaded = async () => {
    if (hostedFieldsReady && hfInstanceRef.current) return;
    if (initializingHF) return;
    setInitializingHF(true);
    try {
      const clientId = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID as string | undefined;
      if (!clientId) throw new Error("قم بتعيين NEXT_PUBLIC_PAYPAL_CLIENT_ID في البيئة");

      const scriptKey = `${clientId}_${currency}`;
      if (paypalScriptKeyRef.current !== scriptKey) {
        // Load PayPal JS SDK for hosted fields with current currency
        await loadPayPalScript({ clientId, currency });
        paypalScriptKeyRef.current = scriptKey;
      }

      // @ts-ignore
      const paypal = (window as any).paypal;
      if (!paypal) throw new Error("فشل تحميل PayPal SDK");
      setPaypalReady(true);

      if (!paypal.HostedFields?.isEligible()) {
        setHostedFieldsEligible(false);
        notify.warn(
          "حسابك غير مؤهل لاستخدام نموذج البطاقة (Hosted Fields). سيتم استخدام طريقة الدفع البديلة."
        );
        return;
      }
      setHostedFieldsEligible(true);

      if (!hfInstanceRef.current) {
        hfInstanceRef.current = await paypal.HostedFields.render({
          createOrder: () => currentOrderIdRef.current,
          fields: {
            number: {
              selector: "#card-number",
              placeholder: "4111 1111 1111 1111",
            },
            expirationDate: {
              selector: "#card-expiration",
              placeholder: "MM/YY",
            },
            cvv: { selector: "#card-cvv", placeholder: "123" },
          },
          styles: {
            input: { "font-size": "14px", "font-family": "inherit" },
            ":focus": { color: "#000" },
            ".valid": { color: "#52c41a" },
            ".invalid": { color: "#ff4d4f" },
          },
        });
        setHostedFieldsReady(true);
      }
    } finally {
      setInitializingHF(false);
    }
  };

  const loadPayPalScript = ({
    clientId,
    currency,
  }: {
    clientId: string;
    currency: string;
  }) => {
    return new Promise<void>(async (resolve, reject) => {
      try {
        // Fetch client token required for Hosted Fields
        const tokRes = await fetch("/api/payments/paypal/client-token");
        const tokData = await tokRes.json();
        if (!tokRes.ok || !tokData?.clientToken) {
          throw new Error(tokData?.error || "فشل إنشاء client token من PayPal");
        }

        const existing = document.querySelector<HTMLScriptElement>("script#paypal-sdk");
        if (existing) existing.remove();
        const s = document.createElement("script");
        s.id = "paypal-sdk";
        s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(
          clientId
        )}&components=hosted-fields&intent=capture&currency=${encodeURIComponent(
          currency
        )}`;
        s.setAttribute("data-client-token", tokData.clientToken);
        s.onload = () => resolve();
        s.onerror = () => reject(new Error("Failed to load PayPal SDK"));
        document.body.appendChild(s);
      } catch (e) {
        reject(e as any);
      }
    });
  };
  // Phone change via Firebase (two-step: verify old -> enter new -> verify new)
  const [phoneE164, setPhoneE164] = useState<string>("");
  const [originalPhone, setOriginalPhone] = useState<string>("");
  const [phoneDisabled, setPhoneDisabled] = useState<boolean>(true);
  const [step, setStep] = useState<"idle" | "verify_old" | "enter_new" | "verify_new">(
    "idle"
  );

  // Old phone OTP state
  const [oldOtpSent, setOldOtpSent] = useState<boolean>(false);
  const [oldOtpCode, setOldOtpCode] = useState<string>("");
  const [oldVerifying, setOldVerifying] = useState<boolean>(false);
  const [oldCounter, setOldCounter] = useState<number>(60);
  const [oldResendAvailable, setOldResendAvailable] = useState<boolean>(false);

  // New phone OTP state
  const [newOtpSent, setNewOtpSent] = useState<boolean>(false);
  const [newOtpCode, setNewOtpCode] = useState<string>("");
  const [newVerifying, setNewVerifying] = useState<boolean>(false);
  const [newCounter, setNewCounter] = useState<number>(60);
  const [newResendAvailable, setNewResendAvailable] = useState<boolean>(false);

  // Shared
  const [phoneLoading, setPhoneLoading] = useState<boolean>(false);
  const [phoneEditMode, setPhoneEditMode] = useState<boolean>(false);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerId = "recaptcha-container-settings";
  const oldConfirmationRef = useRef<any>(null);
  const newConfirmationRef = useRef<any>(null);
  // Guard to prevent double PayPal capture (e.g., StrictMode double effect)
  const paypalCaptureRunRef = useRef<string | null>(null);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
      return;
    }
    // Only admins may access Settings
    const role = (session as any)?.user?.userType;
    if (status === "authenticated" && role !== "admin" && role !== "superadmin") {
      notify.error(t.noPermission);
      router.replace("/");
    }
  }, [status, router, session, lang]);

  useEffect(() => {
    if (originalPhone === "") {
      setOriginalPhone(phoneE164);
    }
  }, [phoneE164]);

  // Track form changes for unsaved changes warning
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Load subscription info
  const loadSubscription = async () => {
    try {
      setSubLoading(true);
      const res = await fetch("/api/account/subscription");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر تحميل الاشتراك");
      setSubscription(data);
    } catch (e: any) {
      notify.error(e.message || "فشل تحميل بيانات الاشتراك");
    } finally {
      setSubLoading(false);
    }
  };

  const extendSubscription = async () => {
    try {
      setSubLoading(true);
      // Create PayPal order and redirect to approval URL
      const res = await fetch("/api/payments/paypal/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          extendDays: plans.find((p) => p.key === selectedPlan)?.days || 30,
          amount: plans.find((p) => p.key === selectedPlan)?.amount || 10,
          currency,
          plan: selectedPlan,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر إنشاء طلب الدفع عبر PayPal");
      const url = data?.url as string | undefined;
      if (!url) throw new Error("تعذر الحصول على رابط موافقة PayPal");
      window.location.href = url;
    } catch (e: any) {
      notify.error(e.message || "تعذر بدء عملية الدفع عبر PayPal");
    } finally {
      setSubLoading(false);
    }
  };

  const renderSubscriptionSection = () => {
    const now = new Date();
    const periodStart = subscription?.periodStart
      ? new Date(subscription.periodStart)
      : null;
    const periodEnd = subscription?.periodEnd ? new Date(subscription.periodEnd) : null;
    let percent = 0;
    let daysRemaining = 0;
    if (periodStart && periodEnd && periodEnd > periodStart) {
      const total = periodEnd.getTime() - periodStart.getTime();
      const used = Math.min(Math.max(now.getTime() - periodStart.getTime(), 0), total);
      percent = Math.round(((total - used) / total) * 100);
      const diffDays = Math.ceil(
        (periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
      );
      daysRemaining = Math.max(diffDays, 0);
    }

    const status =
      subscription?.status || (periodEnd && periodEnd > now ? "active" : "expired");
    const statusColor = status === "active" ? "green" : "red";

    return (
      <Row gutter={[16, 16]} align='middle'>
        <Col xs={24} md={16}>
          <Space direction='vertical' style={{ width: "100%" }}>
            <Space wrap>
              <Text strong>{t.subscription || "Subscription"}</Text>
              <Tag color={statusColor}>
                {status === "active" ? t.active || "Active" : t.expired || "Expired"}
              </Tag>
              {subscription?.plan && (
                <Tag color='blue'>
                  {t.plan || "Plan"}: {subscription.plan}
                </Tag>
              )}
            </Space>

            <div>
              <Text type='secondary'>
                {periodEnd && periodEnd > now
                  ? `${t.renewsAt || "Renews at"}: ${formatDate(
                      subscription.renewsAt || subscription.periodEnd
                    )}`
                  : `${t.expiresOn || "Expired on"}: ${
                      periodEnd ? formatDate(periodEnd) : "-"
                    }`}
              </Text>
            </div>

            <div>
              <Space>
                <Text>{t.remainingDays || "Remaining Days"}:</Text>
                <Tag color='gold'>{daysRemaining}</Tag>
              </Space>
              <div style={{ marginTop: 8 }}>
                <Progress percent={percent} showInfo={false} />
              </div>
            </div>

            <Divider style={{ margin: "12px 0" }} />

            <Space direction='vertical' size={8} style={{ width: "100%" }}>
              <Text strong>{t.choosePlan || "اختر الخطة"}</Text>
              <Radio.Group
                optionType='button'
                buttonStyle='solid'
                value={selectedPlan}
                onChange={(e) => setSelectedPlan(e.target.value)}>
                {plans.map((p) => (
                  <Radio.Button key={p.key} value={p.key} style={{ marginInlineEnd: 8 }}>
                    <Space>
                      <span>{p.name}</span>
                      <Tag color='blue'>
                        {p.amount} {currency}
                      </Tag>
                    </Space>
                  </Radio.Button>
                ))}
              </Radio.Group>

              <Space>
                <Text type='secondary'>{t.currency || "العملة"}:</Text>
                <Select
                  size='small'
                  value={currency}
                  style={{ minWidth: 120 }}
                  onChange={(val) => setCurrency(val)}
                  options={[
                    { value: "USD", label: "USD" },
                    { value: "KWD", label: "KWD" },
                    { value: "SAR", label: "SAR" },
                    { value: "AED", label: "AED" },
                    { value: "EGP", label: "EGP" },
                  ]}
                />
              </Space>

              {/* Inline Card Payment via PayPal Hosted Fields */}
              <Divider style={{ margin: "12px 0" }} />
              <Text strong>{(t as any).payWithCard || "الدفع بالبطاقة مباشرة"}</Text>
              {hostedFieldsEligible === false && (
                <Alert
                  type='warning'
                  showIcon
                  message='ميزة الدفع بالبطاقة داخل الموقع غير مفعّلة على حساب PayPal لديك. استخدم زر التجديد (تحويل خارجي) أو فعّل Advanced Card Payments من لوحة PayPal.'
                  style={{ marginTop: 8 }}
                />
              )}
              {!paypalReady && (
                <Alert
                  type='info'
                  showIcon
                  message='سيتم تحميل نموذج البطاقة عند الحاجة'
                />
              )}
              <div>
                <Row gutter={[12, 12]}>
                  <Col xs={24} md={12}>
                    <Item label={(t as any).cardNumber || "رقم البطاقة"}>
                      <div
                        id='card-number'
                        style={{
                          border: "1px solid #d9d9d9",
                          borderRadius: 6,
                          padding: 10,
                          minHeight: 40,
                        }}
                      />
                    </Item>
                  </Col>
                  <Col xs={12} md={6}>
                    <Item label={(t as any).expiry || "تاريخ الانتهاء"}>
                      <div
                        id='card-expiration'
                        style={{
                          border: "1px solid #d9d9d9",
                          borderRadius: 6,
                          padding: 10,
                          minHeight: 40,
                        }}
                      />
                    </Item>
                  </Col>
                  <Col xs={12} md={6}>
                    <Item label={(t as any).cvv || "CVV"}>
                      <div
                        id='card-cvv'
                        style={{
                          border: "1px solid #d9d9d9",
                          borderRadius: 6,
                          padding: 10,
                          minHeight: 40,
                        }}
                      />
                    </Item>
                  </Col>
                </Row>
                <Space>
                  <Button
                    type='primary'
                    disabled={hostedFieldsEligible === false}
                    loading={paying}
                    onClick={async () => {
                      try {
                        setPaying(true);
                        await ensurePayPalHostedFieldsLoaded();
                        if (!hostedFieldsReady || !hfInstanceRef.current) {
                          throw new Error("نموذج البطاقة غير جاهز");
                        }
                        // 1) Create order on server
                        const planObj = plans.find((p) => p.key === selectedPlan);
                        const orderRes = await fetch("/api/payments/paypal/create", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            extendDays: planObj?.days || 30,
                            amount: planObj?.amount || 10,
                            currency,
                            plan: selectedPlan,
                          }),
                        });
                        const orderData = await orderRes.json();
                        if (!orderRes.ok)
                          throw new Error(orderData.error || "فشل إنشاء الطلب");
                        const orderId = orderData?.orderId as string | undefined;
                        if (!orderId) throw new Error("لم يتم الحصول على رقم الطلب");
                        currentOrderIdRef.current = orderId;

                        // 2) Submit hosted fields with 3DS
                        await hfInstanceRef.current.submit({
                          contingencies: ["3D_SECURE"],
                        });

                        // 3) Capture on server to update subscription
                        const capRes = await fetch("/api/payments/paypal/capture", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ orderId }),
                        });
                        const capData = await capRes.json();
                        if (!capRes.ok)
                          throw new Error(capData.error || "فشل تأكيد عملية الدفع");
                        notify.success("تم الدفع بنجاح وتم تمديد الاشتراك");
                        await loadSubscription();
                      } catch (err: any) {
                        notify.error(err?.message || "تعذر إتمام عملية الدفع");
                      } finally {
                        setPaying(false);
                      }
                    }}>
                    {(t as any).payNow || "ادفع الآن"}
                  </Button>
                  {!hostedFieldsReady && (
                    <Button
                      loading={initializingHF}
                      onClick={ensurePayPalHostedFieldsLoaded}>
                      {(t as any).loadCardForm || "تحميل نموذج البطاقة"}
                    </Button>
                  )}
                </Space>
              </div>
            </Space>
          </Space>
        </Col>
        <Col xs={24} md={8}>
          <Flex gap={8} justify='end' wrap>
            <Tooltip title='الدفع عبر صفحة PayPal (تحويل خارجي)'>
              <Button onClick={extendSubscription} loading={subLoading}>
                {t.renewNow || "Renew Now"}
              </Button>
            </Tooltip>
            <Button disabled>{t.updatePaymentMethod || "Update Payment Method"}</Button>
          </Flex>
        </Col>
      </Row>
    );
  };

  // Load current user/company settings (reusable)
  const loadSettings = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/account/me", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: "all" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر تحميل الإعدادات");

      const company = data.company || {};
      const user = data.user || {};
      const orgName = company.displayName || company.name || "";
      const lang = user.language || "ar";
      const timeoutVal = company.sessionTimeout ?? user.sessionTimeout ?? 30;

      accountForm.setFieldsValue({
        username: user.userName,
        organizationName: orgName,
        language: lang,
        sessionTimeout: timeoutVal,
      });

      setLanguage(lang);
      setSessionTimeout(timeoutVal);
      if (company.logoUrl) setLogoPreview(company.logoUrl);
      if (user.mobile) {
        setPhoneE164(user.mobile);
      }
    } catch (e: any) {
      notify.error(e.message || "فشل تحميل الإعدادات");
    } finally {
      setLoading(false);
    }
  };

  // initial load
  useEffect(() => {
    loadSettings();
    (async () => {
      await loadSubscription();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Handle payment redirect result (PayPal) - run once on mount
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const provider = url.searchParams.get("provider");
      const cancelled = url.searchParams.get("payment") === "cancelled";
      const token = url.searchParams.get("token"); // PayPal orderId

      if (cancelled && provider === "paypal") {
        notify.warn("تم إلغاء عملية الدفع");
        loadSubscription();
        // clear query params to avoid reprocessing on rerender
        router.replace("/settings");
        return;
      }

      if (provider === "paypal" && token) {
        // prevent duplicate capture for same token
        if (paypalCaptureRunRef.current === token) {
          return;
        }
        paypalCaptureRunRef.current = token;
        (async () => {
          try {
            const res = await fetch("/api/payments/paypal/capture", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ orderId: token, extendDays: 30 }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "فشل تأكيد عملية الدفع");
            notify.success("تم الدفع بنجاح وتم تمديد الاشتراك");
            await loadSubscription();
          } catch (err: any) {
            notify.error(err.message || "فشل إتمام عملية الدفع");
          } finally {
            // clear query params so effect won't re-trigger on hot reloads/navigation
            router.replace("/settings");
          }
        })();
      }
    } catch (_) {
      // ignore URL parsing issues
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Countdown timers
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (step === "verify_old" && oldOtpSent && oldCounter > 0) {
      timer = setTimeout(() => setOldCounter((prev) => prev - 1), 1000);
      setOldResendAvailable(false);
    } else if (step === "verify_old" && oldOtpSent && oldCounter === 0) {
      setOldResendAvailable(true);
    }
    return () => clearTimeout(timer);
  }, [step, oldOtpSent, oldCounter]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (step === "verify_new" && newOtpSent && newCounter > 0) {
      timer = setTimeout(() => setNewCounter((prev) => prev - 1), 1000);
      setNewResendAvailable(false);
    } else if (step === "verify_new" && newOtpSent && newCounter === 0) {
      setNewResendAvailable(true);
    }
    return () => clearTimeout(timer);
  }, [step, newOtpSent, newCounter]);

  // Initialize/Cleanup reCAPTCHA verifier
  useEffect(() => {
    try {
      if (typeof window !== "undefined" && (window as any).recaptchaVerifier?.clear) {
        try {
          (window as any).recaptchaVerifier.clear();
        } catch (_) {}
      }
      if (typeof window !== "undefined") {
        delete (window as any).recaptchaVerifier;
      }
    } catch (_) {}

    return () => {
      try {
        recaptchaVerifierRef.current?.clear?.();
      } catch (_) {}
      recaptchaVerifierRef.current = null;
    };
  }, []);

  const resetPhoneChangeProcess = () => {
    setStep("idle");
    setPhoneEditMode(false);
    setPhoneDisabled(true);
    setOldOtpSent(false);
    setNewOtpSent(false);
    setOldOtpCode("");
    setNewOtpCode("");
    setPhoneE164(originalPhone);
  };

  // Phone verification functions
  const sendOtpToOld = async (currentPhone: string) => {
    if (!currentPhone) {
      notify.error("لا يوجد رقم مسجل لإرسال رمز التحقق");
      return;
    }
    setOldCounter(60);
    setOldResendAvailable(false);
    setPhoneLoading(true);
    try {
      if (!recaptchaVerifierRef.current) {
        recaptchaVerifierRef.current = new RecaptchaVerifier(auth, recaptchaContainerId, {
          size: "invisible",
        });
        await recaptchaVerifierRef.current.render();
      }
      const appVerifier = recaptchaVerifierRef.current!;
      const confirmationResult = await signInWithPhoneNumber(
        auth,
        currentPhone,
        appVerifier
      );
      oldConfirmationRef.current = confirmationResult;
      setOldOtpSent(true);
      setStep("verify_old");
      message.success("تم إرسال رمز التحقق إلى الرقم الحالي");
    } catch (error: any) {
      console.error("Error sending OTP:", error);
      notify.error(error.message || "فشل إرسال رمز التحقق");
    } finally {
      setPhoneLoading(false);
    }
  };

  const verifyOldOtp = async () => {
    if (!oldOtpCode) {
      notify.error("يرجى إدخال رمز التحقق");
      return;
    }
    setOldVerifying(true);
    try {
      const result = await oldConfirmationRef.current?.confirm(oldOtpCode);
      if (result?.user) {
        message.success("تم التحقق من الرقم الحالي، يمكنك إدخال رقم جديد");
        setPhoneDisabled(false);
        setStep("enter_new");
        setOldOtpSent(false);
        setOldOtpCode("");
      }
    } catch (error: any) {
      console.error("Error verifying OTP:", error);
      notify.error(error.message || "فشل التحقق من الرمز");
    } finally {
      setOldVerifying(false);
    }
  };

  const sendOtpToNew = async () => {
    if (!phoneE164) {
      notify.error("يرجى إدخال رقم الهاتف الجديد");
      return;
    }
    if (phoneE164 === originalPhone) {
      notify.error("الرقم الجديد يجب أن يختلف عن الرقم الحالي");
      return;
    }
    setNewCounter(60);
    setNewResendAvailable(false);
    setPhoneLoading(true);
    try {
      if (!recaptchaVerifierRef.current) {
        recaptchaVerifierRef.current = new RecaptchaVerifier(auth, recaptchaContainerId, {
          size: "invisible",
        });
        await recaptchaVerifierRef.current.render();
      }
      const appVerifier = recaptchaVerifierRef.current!;
      const confirmationResult = await signInWithPhoneNumber(
        auth,
        phoneE164,
        appVerifier
      );
      newConfirmationRef.current = confirmationResult;
      setNewOtpSent(true);
      setStep("verify_new");
      setPhoneDisabled(true);
      message.success("تم إرسال رمز التحقق إلى الرقم الجديد");
    } catch (error: any) {
      console.error("Error sending OTP:", error);
      notify.error(error.message || "فشل إرسال رمز التحقق");
    } finally {
      setPhoneLoading(false);
    }
  };

  const verifyNewOtpAndSave = async () => {
    if (!newOtpCode) {
      notify.error(t.enterOtp || "يرجى إدخال رمز التحقق");
      return;
    }
    setNewVerifying(true);
    try {
      const result = await newConfirmationRef.current?.confirm(newOtpCode);
      if (result?.user) {
        const res = await fetch("/api/account/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mobile: phoneE164 }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "فشل تحديث رقم الهاتف");

        notify.success(t.phoneUpdatedSuccessfully || "تم تحديث رقم الهاتف بنجاح");
        setOriginalPhone(phoneE164);
        resetPhoneChangeProcess();
      }
    } catch (error: any) {
      notify.error(error.message || "فشل التحقق من الرقم الجديد");
    } finally {
      setNewVerifying(false);
    }
  };

  const handlePasswordReset = async (values: any) => {
    try {
      setIsSubmitting(true);

      passwordForm.setFields([
        { name: "currentPassword", errors: [] },
        { name: "newPassword", errors: [] },
        { name: "confirmPassword", errors: [] },
      ]);

      if (values.currentPassword === values.newPassword) {
        passwordForm.setFields([
          {
            name: "newPassword",
            errors: ["كلمة المرور الجديدة يجب أن تختلف عن كلمة المرور الحالية"],
          },
        ]);
        return;
      }

      const response = await fetch("/api/auth/update-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 401) {
          const errorMsg =
            data.error || "انتهت صلاحية الجلسة. الرجاء تسجيل الدخول من جديد.";
          notify.error(errorMsg);
          await signOut({ callbackUrl: "/login" });
          return;
        } else if (response.status === 400) {
          if (data.error?.includes("incorrect")) {
            passwordForm.setFields([
              {
                name: "currentPassword",
                errors: ["كلمة المرور الحالية غير صحيحة"],
              },
            ]);
          } else if (data.field) {
            passwordForm.setFields([
              {
                name: data.field,
                errors: [data.error || "قيمة غير صالحة"],
              },
            ]);
          } else {
            notify.error(data.error || "حدث خطأ في البيانات المدخلة");
          }
          return;
        }
        throw new Error(data.error || "حدث خطأ أثناء تحديث كلمة المرور");
      }

      message.success(
        "تم تحديث كلمة المرور بنجاح، سيتم تسجيل الخروج لإعادة تسجيل الدخول"
      );
      passwordForm.resetFields();
      setHasUnsavedChanges(false);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await signOut({ callbackUrl: "/login" });
    } catch (error: any) {
      console.error("Error updating password:", error);
      notify.error(error.message || "حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى لاحقاً");
    } finally {
      setIsSubmitting(false);
    }
  };

  const getPasswordStrength = (password: string) => {
    if (!password) return { strength: 0, label: "" };

    let score = 0;
    if (password.length >= 8) score += 25;
    if (password.length >= 12) score += 25;
    if (/[A-Z]/.test(password)) score += 25;
    if (/[0-9]/.test(password)) score += 25;
    if (/[^A-Za-z0-9]/.test(password)) score += 25;

    if (score <= 25) return { strength: score, label: "ضعيف", color: "#ff4d4f" };
    if (score <= 50) return { strength: score, label: "متوسط", color: "#faad14" };
    if (score <= 75) return { strength: score, label: "جيد", color: "#1890ff" };
    return { strength: score, label: "قوي", color: "#52c41a" };
  };

  if (status === "loading") {
    return (
      <div className='flex justify-center items-center min-h-screen'>
        <Spin size='large' />
      </div>
    );
  }

  if (!session) return null;

  const handleAccountSettings = async (values: any) => {
    try {
      setIsSubmitting(true);
      const res = await fetch("/api/account/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationName: values.organizationName,
          language: values.language,
          sessionTimeout: values.sessionTimeout,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل حفظ الإعدادات");
      message.success("تم تحديث إعدادات الحساب بنجاح");
      setHasUnsavedChanges(false);
    } catch (error: any) {
      console.error("Error saving settings:", error);
      notify.error(error.message || "فشل حفظ الإعدادات");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogoChange = (info: any) => {
    if (info.file?.status === "uploading") {
      setLogoUploading(true);
    }

    const f: File | undefined = info?.file?.originFileObj as File | undefined;
    if (f) {
      const reader = new FileReader();
      reader.onload = (e) => setLogoPreview(e.target?.result as string);
      reader.readAsDataURL(f);
    }

    if (info.file?.status === "done") {
      const url = info?.file?.response?.logoUrl as string | undefined;
      if (url) setLogoPreview(url);
      message.success("تم رفع الشعار بنجاح");
      setLogoUploading(false);
    } else if (info.file?.status === "error") {
      const err = info?.file?.response?.error;
      message.error(err || "فشل رفع الشعار");
      setLogoUploading(false);
    }
  };

  const handlePayment = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/payments/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: 90,
          currency: "JOD",
          first_name: "محمد",
          email: "test@example.com",
          phone: "50000000",
          country_code: "962",
        }),
      });

      const data = await res.json();
      console.log(data);

      if (data.transaction?.transaction?.url) {
        window.location.href = data.transaction.transaction.url; // تحويل المستخدم لصفحة Tap
      } else {
        alert("خطأ في إنشاء الدفع");
      }
    } catch (err) {
      console.error(err);
      alert("خطأ في الاتصال بالسيرفر");
    } finally {
      setLoading(false);
    }
  };

  const renderPhoneSection = () => (
    <Item label={t.phoneNumber || "رقم الهاتف"}>
      <Card size='small' style={{ border: "none" }}>
        <Space direction='vertical' style={{ width: "100%" }}>
          {!phoneEditMode && step === "idle" && (
            <div>
              <Space>
                <PhoneOutlined />
                <Text
                  strong
                  dir='ltr'
                  style={{
                    direction: "ltr",
                    unicodeBidi: "plaintext",
                    textAlign: lang === "ar" ? "right" : "left",
                    display: "inline-block",
                  }}>
                  {originalPhone ? (
                    <bdi>{originalPhone}</bdi>
                  ) : (
                    t.phoneNotSet || "لم يتم تعيين رقم هاتف"
                  )}
                </Text>
                <Button
                  type='link'
                  icon={<EditOutlined />}
                  onClick={() => setPhoneEditMode(true)}
                  style={{ padding: "16px" }}>
                  {t.edit || "Edit"}
                </Button>
              </Space>
            </div>
          )}

          {phoneEditMode && step === "idle" && (
            <div>
              <Alert
                message={t.changePhone || "Change Phone"}
                description={
                  t.verifyCurrentPhone ||
                  "To change your phone, we need to verify your current phone first"
                }
                type='info'
                showIcon
                className='mb-4'
                style={{ padding: "16px" }}
              />
              <Space style={{ padding: "16px" }}>
                <Button
                  type='primary'
                  onClick={() => sendOtpToOld(originalPhone)}
                  loading={phoneLoading}
                  icon={<SafetyOutlined />}>
                  {t.beginChange || "Begin Change"}
                </Button>
                <Button onClick={() => setPhoneEditMode(false)}>
                  {t.cancel || "Cancel"}
                </Button>
              </Space>
            </div>
          )}

          {step === "verify_old" && (
            <div>
              <Alert
                message={t.verifyCurrentPhone || "التحقق من الرقم الحالي"}
                // description={t.otpSentTo || `تم إرسال رمز التحقق إلى ${originalPhone}`}
                type='warning'
                showIcon
                style={{ padding: "20px" }}
              />
              <br />
              <Space.Compact style={{ width: "100%" }}>
                <Input
                  style={{ width: "70%" }}
                  placeholder={t.enterOtp}
                  maxLength={6}
                  value={oldOtpCode}
                  onChange={(e) => setOldOtpCode(e.target.value)}
                  onPressEnter={verifyOldOtp}
                />
                <Button
                  type='primary'
                  style={{ padding: "16px", width: "30%" }}
                  onClick={verifyOldOtp}
                  loading={oldVerifying}
                  disabled={oldOtpCode.length !== 6}>
                  {t.verify}
                </Button>
              </Space.Compact>
              <div style={{ marginTop: 8 }}>
                <Space>
                  {oldResendAvailable ? (
                    <Button
                      type='link'
                      onClick={() => sendOtpToOld(originalPhone)}
                      disabled={phoneLoading}>
                      {t.resendOtp}
                    </Button>
                  ) : (
                    <Text type='secondary' style={{ fontSize: 12 }}>
                      {t.resendIn} {oldCounter} {t.seconds}
                    </Text>
                  )}
                  <Button
                    type='link'
                    danger
                    icon={<CloseOutlined />}
                    onClick={resetPhoneChangeProcess}>
                    {t.cancel}
                  </Button>
                </Space>
              </div>
            </div>
          )}

          {step === "enter_new" && (
            <div>
              <Alert
                message={t.enterNewPhone || "إدخال الرقم الجديد"}
                description={
                  t.enterNewPhoneDescription ||
                  "أدخل رقم الهاتف الجديد الذي تريد استخدامه"
                }
                type='info'
                showIcon
                style={{ padding: "20px" }}
              />
              <br />
              <PhoneInput
                style={lang === "en" ? { direction: "rtl" } : { direction: "ltr" }}
                value={phoneE164}
                disabled={phoneDisabled}
                onChange={(val) => setPhoneE164(val)}
                inputProps={
                  { placeholder: t.enterNewPhone || "أدخل رقم الهاتف الجديد" } as any
                }
              />
              <br />
              <Divider />
              <div style={{ marginTop: 8 }}>
                <Space>
                  <Button
                    type='primary'
                    onClick={sendOtpToNew}
                    loading={phoneLoading}
                    icon={<SendOutlined />}
                    disabled={!phoneE164 || phoneE164 === originalPhone}>
                    {t.sendOTP || "Send OTP"}
                  </Button>
                  <Button
                    danger
                    icon={<CloseOutlined />}
                    onClick={resetPhoneChangeProcess}>
                    {t.cancel || "Cancel"}
                  </Button>
                </Space>
              </div>
            </div>
          )}

          {step === "verify_new" && (
            <div>
              <Alert
                message={t.verifyNewPhone || "التحقق من الرقم الجديد"}
                description={t.otpSentTo + " " + phoneE164}
                type='success'
                showIcon
                style={{ padding: "20px" }}
              />
              <br />
              <Space.Compact style={{ width: "100%" }}>
                <Input
                  style={{ width: "70%" }}
                  placeholder={t.enterOtp || "أدخل رمز التحقق (6 أرقام)"}
                  maxLength={6}
                  value={newOtpCode}
                  onChange={(e) => setNewOtpCode(e.target.value)}
                  onPressEnter={verifyNewOtpAndSave}
                />
                <Button
                  type='primary'
                  style={{ width: "30%" }}
                  onClick={verifyNewOtpAndSave}
                  loading={newVerifying}
                  disabled={newOtpCode.length !== 6}>
                  {t.verifyAndSave || "تحقق وحفظ"}
                </Button>
              </Space.Compact>
              <div style={{ marginTop: 8 }}>
                <Space>
                  {newResendAvailable ? (
                    <Button type='link' onClick={sendOtpToNew} disabled={phoneLoading}>
                      {t.resendOtp || "إعادة إرسال الرمز"}
                    </Button>
                  ) : (
                    <Text type='secondary' style={{ fontSize: 12 }}>
                      {t.resendIn} {newCounter} {t.seconds}
                    </Text>
                  )}
                  <Button
                    type='link'
                    danger
                    icon={<CloseOutlined />}
                    onClick={resetPhoneChangeProcess}>
                    {t.cancel || "Cancel"}
                  </Button>
                </Space>
              </div>
            </div>
          )}

          <div id={recaptchaContainerId}></div>
        </Space>
      </Card>
    </Item>
  );

  const params = useSearchParams();
  const [payStatus, setPayStatus] = useState("pending");
  const [payMessage, setPayMessage] = useState("");

  useEffect(() => {
    // Tap ترجع مع redirect query params (مثل tap_id)
    const tapId = params.get("tap_id");
    // clear url from tap_id
    if (tapId) {
      window.history.replaceState(null, "", window.location.pathname);

      // ممكن تستدعي API عندك للتحقق من حالة العملية
      fetch(`/api/payments/verify?tap_id=${tapId}`)
        .then((res) => res.json())
        .then((data) => {
          setPayStatus(data.status);
          setPayMessage(data.message);
          if (data.status === "success") {
            Swal.fire({
              icon: "success",
              title: "تم الدفع بنجاح",
              text: "تم الدفع بنجاح",
            });
          } else {
            Swal.fire({
              icon: "error",
              title: data.status,
              text: data.message,
            });
          }
        })
        .catch(() => {
          setPayStatus("error");
          setPayMessage("حدث خطأ أثناء التحقق");
          Swal.fire({
            icon: "error",
            title: "حدث خطأ أثناء التحقق",
            text: "حدث خطأ أثناء التحقق",
          });
        });
    }
  }, [params]);

  const { mode, setMode } = useTheme();
  const initialOptions = {
    clientId: process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID || "", // استبدل بمعرف العميل الخاص بك
    currency: "USD", // أو عملتك المفضلة
    components: "buttons,card-fields",
  };
  const items: CollapseProps["items"] = [
    {
      key: "1",
      label: (
        <Space>
          <SketchOutlined />
          <span>{t.subscriptionSettings || "Subscription Settings"}</span>
        </Space>
      ),
      children: (
        <Card size='small' style={{ marginBottom: 16 }}>
          <Form
            style={formStyle()}
            form={accountForm}
            layout='vertical'
            onFinish={handleAccountSettings}
            onValuesChange={() => setHasUnsavedChanges(true)}
            className='max-w-4xl mx-auto'
            size='middle'
            initialValues={{
              language: lang,
            }}>
            {/* {renderSubscriptionSection()} */}

            <Row gutter={[24, 16]}>
              <div className='flex h-screen items-center justify-center'>
                <button
                  onClick={handlePayment}
                  disabled={loading}
                  className='px-6 py-3 bg-blue-600 text-white rounded-lg'>
                  {loading ? "جارٍ التحويل..." : "ادفع الآن"}
                </button>
              </div>

              <div className='flex h-screen items-center justify-center flex-col'>
                {status === "success" && (
                  <h1 className='text-2xl text-green-600'>✅ الدفع ناجح</h1>
                )}
                {status === "failed" && (
                  <h1 className='text-2xl text-red-600'>❌ الدفع فشل</h1>
                )}
                {status === "error" && (
                  <h1 className='text-2xl text-yellow-600'>⚠ {payMessage}</h1>
                )}
                {status === "pending" && (
                  <h1 className='text-xl text-gray-600'>⏳ جاري التحقق...</h1>
                )}
                <p className='mt-4'>{payMessage}</p>
              </div>
            </Row>
          </Form>
        </Card>
      ),
    },
    {
      key: "2",
      label: (
        <Space>
          <UserOutlined />
          <span>{t.accountSettings || "Account Settings"}</span>
        </Space>
      ),
      children: (
        <Card size='small' style={{ marginBottom: 16 }}>
          <Form
            style={formStyle()}
            form={accountForm}
            layout='vertical'
            onFinish={handleAccountSettings}
            onValuesChange={() => setHasUnsavedChanges(true)}
            className='max-w-4xl mx-auto'
            size='middle'
            initialValues={{
              // organizationName: session.user?.organization || "",
              language: lang,
              // sessionTimeout: 30,
            }}>
            <Row gutter={[24, 16]}>
              <Col xs={24} lg={12}>
                <Item name='organizationName' label={t.businessName || "Business Name"}>
                  <Text strong>{accountForm.getFieldValue("organizationName")}</Text>
                </Item>
                <Item name='username' label={t.userName || "User Name"}>
                  <Text strong>{accountForm.getFieldValue("username")}</Text>
                </Item>

                <Item name='language' label={t.language || "Language"}>
                  <Switch
                    checkedChildren={"العربية"}
                    unCheckedChildren={"English"}
                    checked={lang === "ar"}
                    onChange={(value: any) => {
                      setLanguage(lang === "ar" ? "en" : "ar");
                      setLang(lang === "ar" ? "en" : "ar");
                    }}
                  />
                </Item>

                <Item name='theme' label={t.theme || "Theme"}>
                  <Switch
                    checkedChildren={"🌙" + t.darkMode}
                    unCheckedChildren={"🔆" + t.lightMode}
                    checked={mode === "dark"}
                    onChange={() => setMode(mode === "dark" ? "light" : "dark")}
                  />
                </Item>
              </Col>

              <Col xs={24} lg={12}>
                <Item name='logo' label={t.logo || "Logo"}>
                  <Upload
                    name='file'
                    action='/api/account/logo'
                    listType='picture-card'
                    className='avatar-uploader'
                    showUploadList={false}
                    maxCount={1}
                    accept='image/*'
                    onChange={handleLogoChange}
                    beforeUpload={(file) => {
                      const isValidType = file.type.startsWith("image/");
                      if (!isValidType) {
                        notify.error(t.imageError);
                      }

                      return isValidType;
                    }}>
                    {logoPreview ? (
                      <div style={{ position: "relative" }}>
                        <img
                          src={logoPreview}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                          }}
                        />
                        {logoUploading && (
                          <div
                            style={{
                              position: "absolute",
                              top: 0,
                              left: 0,
                              right: 0,
                              bottom: 0,
                              background: "rgba(0,0,0,0.5)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}>
                            <Spin />
                          </div>
                        )}
                      </div>
                    ) : (
                      <div>
                        <PlusOutlined />
                        <div style={{ marginTop: 8 }}>{t.uploadLogo}</div>
                      </div>
                    )}
                  </Upload>
                </Item>
              </Col>
            </Row>

            {/* show mobile edit only if username == compname */}
            {accountForm.getFieldValue("organizationName") ===
              accountForm.getFieldValue("username") && (
              <>
                <Divider />
                {renderPhoneSection()}
              </>
            )}

            {/* <Item
            name="sessionTimeout"
            label={
              <Space>
                <span>مدة صلاحية الجلسة (بالدقائق)</span>
                <Tooltip title="المدة الزمنية قبل تسجيل الخروج التلقائي في حالة عدم النشاط">
                  <InfoCircleOutlined />
                </Tooltip>
              </Space>
            }
          >
            <div>
              <Slider
                min={5}
                max={120}
                value={sessionTimeout}
                marks={{
                  5: "5 د",
                  30: "30 د",
                  60: "ساعة",
                  90: "1.5 ساعة",
                  120: "ساعتين",
                }}
                tooltip={{
                  formatter: (value?: number) => `${value ?? 0} دقيقة`,
                }}
                onChange={(value) => {
                  setSessionTimeout(Number(value));
                  accountForm.setFieldValue("sessionTimeout", value);
                  setHasUnsavedChanges(true);
                }}
              />
              <div style={{ textAlign: "center", marginTop: 8 }}>
                <Tag color="blue">{sessionTimeout} دقيقة</Tag>
              </div>
            </div>
          </Item> */}
          </Form>
        </Card>
      ),
    },
    {
      key: "3",
      label: (
        <Space>
          <LockOutlined />
          <span>{t.securitySettings || "Security Settings"}</span>
        </Space>
      ),
      children: (
        <Card size='small' style={{ marginBottom: 16 }}>
          <Form
            style={formStyle()}
            form={passwordForm}
            layout='vertical'
            onFinish={handlePasswordReset}
            onValuesChange={() => setHasUnsavedChanges(true)}
            size='middle'>
            <Item
              name='currentPassword'
              label={t.currentPassword || "كلمة المرور الحالية"}
              rules={[{ required: true, message: "الرجاء إدخال كلمة المرور الحالية" }]}>
              <Input.Password
                placeholder={t.currentPassword || "أدخل كلمة المرور الحالية"}
                prefix={<LockOutlined className='text-gray-400' />}
              />
            </Item>

            <Item
              name='newPassword'
              label={t.newPassword || "كلمة المرور الجديدة"}
              rules={[
                { required: true, message: "الرجاء إدخال كلمة المرور الجديدة" },
                {
                  min: 6,
                  message: "يجب أن تتكون كلمة المرور من 6 أحرف على الأقل",
                },
              ]}
              hasFeedback>
              <Input.Password
                placeholder={t.newPassword || "أدخل كلمة المرور الجديدة"}
                prefix={<LockOutlined className='text-gray-400' />}
                onChange={(e) => {
                  const strength = getPasswordStrength(e.target.value);
                  // You can use this to show password strength
                }}
              />
            </Item>

            {/* Password Strength Indicator */}
            <Item dependencies={["newPassword"]} noStyle>
              {({ getFieldValue }) => {
                const password = getFieldValue("newPassword");
                if (!password) return null;

                const { strength, label, color } = getPasswordStrength(password);
                return (
                  <div className='mb-4'>
                    <div className='flex justify-between items-center mb-2'>
                      <Text type='secondary' style={{ fontSize: 12 }}>
                        {t.passwordStrength || "Password Strength"}
                      </Text>
                      <Text style={{ color, fontSize: 12, fontWeight: 500 }}>
                        {label}
                      </Text>
                    </div>
                    <Progress
                      percent={strength}
                      strokeColor={color}
                      showInfo={false}
                      size='small'
                    />
                  </div>
                );
              }}
            </Item>

            <Item
              name='confirmPassword'
              label={t.confirmNewPassword || "تأكيد كلمة المرور"}
              dependencies={["newPassword"]}
              rules={[
                {
                  required: true,
                  message: t.confirmNewPassword || "الرجاء تأكيد كلمة المرور",
                },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue("newPassword") === value) {
                      return Promise.resolve();
                    }
                    return Promise.reject(new Error("كلمتا المرور غير متطابقتين"));
                  },
                }),
              ]}
              hasFeedback>
              <Input.Password
                placeholder={t.confirmNewPassword || "أعد إدخال كلمة المرور الجديدة"}
                prefix={<LockOutlined className='text-gray-400' />}
              />
            </Item>

            <Item>
              <Row justify='end'>
                <Col>
                  <Space>
                    <Button
                      size='middle'
                      onClick={() => {
                        passwordForm.resetFields();
                        setHasUnsavedChanges(false);
                      }}>
                      {t.cancel || "Cancel"}
                    </Button>
                    <Button
                      size='middle'
                      type='primary'
                      htmlType='submit'
                      loading={isSubmitting}
                      icon={<CheckCircleOutlined />}>
                      {t.updatePassword || "Update Password"}
                    </Button>
                  </Space>
                </Col>
              </Row>
            </Item>
          </Form>
        </Card>
      ),
    },
  ];

  useEffect(() => {
    setIsMobile(window.innerWidth < 768);
  }, []);

  return (
    <ConfigProvider>
      <Card
        id='maincard'
        variant='borderless'
        title={
          <Space>
            <SettingOutlined />
            <span>{t.settings || "Settings"}</span>
          </Space>
        }
        bodyStyle={{ padding: 16 }}
        style={{ borderRadius: 15 /*maxHeight: "72%"*/ }}
        extra={
          <Space>
            <Tooltip title={t.refresh || "Refresh"}>
              <Button icon={<SyncOutlined />} loading={loading} onClick={loadSettings} />
            </Tooltip>
          </Space>
        }>
        {loading ? (
          <div className='flex justify-center items-center min-h-[300px]'>
            <Spin size='large' />
          </div>
        ) : (
          <>
            <Collapse
              style={{ backgroundColor: "#0000" }}
              //bordered={false}
              accordion
              defaultActiveKey={"1"}
              items={items}
            />
          </>
        )}
      </Card>
    </ConfigProvider>
  );
};

export default SettingsPage;
