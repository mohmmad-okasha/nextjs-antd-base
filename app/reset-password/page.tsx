"use client";
import { useEffect, useRef, useState } from "react";
import {
  Form,
  Input,
  Button,
  Typography,
  ConfigProvider,
  Layout,
  Flex,
} from "antd";
import { Auth, RecaptchaVerifier, signInWithPhoneNumber } from "firebase/auth";
import { auth } from "@/lib/firebase";
import notify from "@/lib/notify";
import { useLanguage } from "../context/languageContext";
import { useTheme } from "../context/themeContext";
import { theme as antdTheme } from "antd";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isPhoneValid as isPhoneValidUtil } from "../../lib/phone";
import PhoneInput, { PhoneInputMeta } from "../components/PhoneInput";
import type { InputRef } from "antd";

declare global {
  interface Window {
    recaptchaVerifier: any;
    confirmationResult: any;
  }
}

export default function ResetPassword() {
  const { lang, t } = useLanguage();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [phoneMeta, setPhoneMeta] = useState<PhoneInputMeta>({
    countryCode: "JO",
    nationalNumber: "",
  });
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [loading, setLoading] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [existingMobiles, setExistingMobiles] = useState<string[]>([]);

  const router = useRouter();

  // Refs for Enter navigation
  const phoneRef = useRef<InputRef>(null);
  const otpRef = useRef<InputRef>(null);
  const newPassRef = useRef<InputRef>(null);
  const confirmPassRef = useRef<InputRef>(null);
  // Local reCAPTCHA verifier ref and unique container id
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerId = "recaptcha-container-reset";
  const isPhoneValid = isPhoneValidUtil(phoneMeta.nationalNumber);
  const { mode } = useTheme();

  // Ensure OTP input gets focus once visible
  useEffect(() => {
    if (otpSent && !otpVerified) {
      otpRef.current?.focus?.();
    }
  }, [otpSent, otpVerified]);

  // Ensurenew password input gets focus once visible
  useEffect(() => {
    if (otpVerified) {
      newPassRef.current?.focus?.();
    }
  }, [otpVerified]);

  // check if mobile number exists with account
  useEffect(() => {
    // Fetch all users data in one API call
    fetch("/api/users")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.users)) {
          setExistingMobiles(
            data.users.map((u: any) => u.mobile).filter(Boolean)
          );
        }
      });
  }, []);

  // Initialize reCAPTCHA verifier on mount and cleanup on unmount
  useEffect(() => {
    try {
      // Clear any global stale verifier that might have been set elsewhere
      if (
        typeof window !== "undefined" &&
        (window as any).recaptchaVerifier?.clear
      ) {
        try {
          (window as any).recaptchaVerifier.clear();
        } catch (_) {}
      }
      if (typeof window !== "undefined") {
        delete (window as any).recaptchaVerifier;
      }
    } catch (_) {}

    // Lazily create on first use; ensure container exists in DOM
    return () => {
      try {
        recaptchaVerifierRef.current?.clear?.();
      } catch (_) {}
      recaptchaVerifierRef.current = null;
    };
  }, []);

  // إرسال OTP
  const onSendOTP = async () => {
    if (!phoneNumber) {
      notify.fire({ icon: "error", title: "Please enter phone number", showConfirmButton: false, timer: 1500 });
      return;
    }
    setLoading(true);
    try {
      // Ensure local reCAPTCHA verifier exists and is rendered
      if (!recaptchaVerifierRef.current) {
        recaptchaVerifierRef.current = new RecaptchaVerifier(
          auth,
          recaptchaContainerId,
          {
            size: "invisible",
            callback: () => {
              console.log("reCAPTCHA solved automatically");
            },
          }
        );
        await recaptchaVerifierRef.current.render();
      }
      const appVerifier = recaptchaVerifierRef.current!;
      const confirmationResult = await signInWithPhoneNumber(
        auth,
        phoneNumber,
        appVerifier
      );
      window.confirmationResult = confirmationResult;
      setOtpSent(true);
      notify.fire({ icon: "success", title: "OTP sent successfully", showConfirmButton: false, timer: 1500 });
      // Focus OTP on send
      setTimeout(() => otpRef.current?.focus(), 0);
    } catch (error: any) {
      console.error(error);
      notify.fire({ icon: "error", title: error.message, showConfirmButton: false, timer: 1500 });
    } finally {
      setLoading(false);
    }
  };

  // التحقق من OTP
  const onVerifyOTP = async () => {
    if (!otpCode) {
      notify.fire({ icon: "error", title: "Please enter OTP", showConfirmButton: false, timer: 1500 });
      return;
    }
    setLoading(true);
    try {
      const result = await window.confirmationResult.confirm(otpCode);
      if (result.user) {
        setOtpVerified(true);
        // message.success("Phone number verified successfully");
        // Focus new password after verification
        setTimeout(() => newPassRef.current?.focus(), 0);
      } else {
        notify.fire({
          text: t.invalidOTP,
          icon: "error",
          showConfirmButton: false,
          timer: 1500,
        });
      }
    } catch (error: any) {
      console.error(error);
      notify.fire({
        text: t.invalidOTP,
        icon: "error",
        showConfirmButton: false,
        timer: 1500,
      });
    } finally {
      setLoading(false);
    }
  };

  // إعادة تعيين كلمة المرور
  const onResetPassword = async () => {
    if (!newPassword || !confirmPassword) {
      notify.fire({
        text: t.requiredPassword,
        icon: "error",
        showConfirmButton: false,
        timer: 1500,
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      notify.fire({
        text: t.passwordsDoNotMatch,
        icon: "error",
        showConfirmButton: false,
        timer: 1500,
      });
      return;
    }

    setLoading(true);
    try {
      // هنا ترسل طلب للـ API الخاص بك لتحديث كلمة المرور في قاعدة البيانات
      // مثال:
      const response = await fetch("/api/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phoneNumber, password: newPassword }),
      });
      const data = await response.json();
      if (data.success) {
        await notify.fire({
          title: t.passwordResetSuccessfully,
          html: `<div style="text-align:${
            lang === "ar" ? "right" : "left"
          };direction:${lang === "ar" ? "rtl" : "ltr"}">
                <strong>${t.userName}:</strong> ${data.userName}<br/>
                <strong>${t.password}:</strong> ${newPassword}<br/>
               </div>`,
          icon: "success",
          confirmButtonText: "OK",
          showConfirmButton: true,
        });
        router.push("/login");
      }
    } catch (error) {
      console.error(error);
      notify.fire({ icon: "error", title: "Error resetting password", showConfirmButton: false, timer: 1500 });
    } finally {
      setLoading(false);
    }
  };

  return (
    <ConfigProvider
      direction={lang === "ar" ? "rtl" : "ltr"}
      theme={{
        algorithm:
          mode === "dark"
            ? antdTheme.darkAlgorithm
            : antdTheme.defaultAlgorithm,
      }}
    >
      <Layout
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "100vh",
          //height: (window.innerWidth < 768) ? "85vh" : "100vh",
        }}
      >
        <Typography.Title level={3} style={{ textAlign: "center" }}>
          {t.resetPassword}
        </Typography.Title>
        <br />
        <Form
          layout="vertical"
          className="responsive-card"
          style={{
            maxWidth: "350px",
            padding: 20,
            direction: lang === "ar" ? "rtl" : "ltr",
          }}
        >
          {/* إدخال رقم الهاتف */}
          <Form.Item label={t.phoneNumber}>
            <PhoneInput
              style={
                lang === "en" ? { direction: "rtl" } : { direction: "ltr" }
              }
              value={phoneNumber}
              disabled={otpSent}
              onChange={(e164, meta) => {
                setPhoneNumber(e164);
                setPhoneMeta(meta);
              }}
              inputRef={phoneRef}
              inputProps={{
                onPressEnter: (e) => {
                  e.preventDefault();
                  if (
                    !otpSent &&
                    isPhoneValid &&
                    existingMobiles.includes(phoneNumber)
                  ) {
                    onSendOTP();
                  } else if (otpSent && !otpVerified) {
                    otpRef.current?.focus();
                  }
                },
              }}
            />
          </Form.Item>

          {/* زر إرسال OTP */}
          {!otpSent && (
            <Button
              disabled={
                loading ||
                !isPhoneValid ||
                !existingMobiles.includes(phoneNumber)
              }
              type="primary"
              block
              onClick={onSendOTP}
              loading={loading}
            >
              {t.sendOTP}
            </Button>
          )}

          {/* إدخال OTP */}
          {otpSent && !otpVerified && (
            <>
              <Form.Item label="Enter OTP">
                <Input
                  ref={otpRef}
                  placeholder="6-digit code"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  maxLength={6}
                  onPressEnter={(e) => {
                    e.preventDefault();
                    onVerifyOTP();
                  }}
                />
              </Form.Item>
              <Button
                type="primary"
                block
                onClick={onVerifyOTP}
                loading={loading}
              >
                {t.verifyOTP}
              </Button>
            </>
          )}

          {/* إدخال كلمة المرور الجديدة */}
          {otpVerified && (
            <>
              <Form.Item
                label={t.newPassword}
                name="password"
                rules={[
                  { required: true, message: t.requiredPassword },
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
                ]}
              >
                <Input.Password
                  placeholder={t.enterNewPassword}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  ref={newPassRef}
                  onPressEnter={(e) => {
                    e.preventDefault();
                    confirmPassRef.current?.focus();
                  }}
                />
              </Form.Item>
              <Form.Item
                label={t.confirmPassword}
                name="confirmPassword"
                rules={[
                  { required: true, message: t.requiredRepeatPassword },
                  {
                    validator: (_, value) => {
                      if (!value) return Promise.resolve();
                      if (value !== newPassword) {
                        return Promise.reject(
                          t.passwordsDoNotMatch || "Passwords do not match!"
                        );
                      }
                      return Promise.resolve();
                    },
                  },
                ]}
              >
                <Input.Password
                  placeholder={t.repeatNewPassword}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  ref={confirmPassRef}
                  onPressEnter={(e) => {
                    e.preventDefault();
                    onResetPassword();
                  }}
                />
              </Form.Item>
              <Button
                type="primary"
                block
                onClick={onResetPassword}
                loading={loading}
              >
                {t.resetPassword}
              </Button>
            </>
          )}

          <Flex justify="center" align="center" style={{ marginTop: 18 }}>
            <Typography.Text>
              <Link href="/login">{t.goToLogin}</Link>
            </Typography.Text>
          </Flex>
        </Form>
        <div id="recaptcha-container-reset"></div>
      </Layout>
    </ConfigProvider>
  );
}
