"use client";
import { useLanguage } from "../context/languageContext";
import { useTheme } from "../context/themeContext";
import { theme as antdTheme, Col, Row } from "antd";
import notify from "@/lib/notify";
import {
  UserOutlined,
  LockOutlined,
  BankOutlined,
  MailOutlined,
  PhoneOutlined,
  MoonOutlined,
  SunOutlined,
} from "@ant-design/icons";
import {
  Button,
  Card,
  ConfigProvider,
  Flex,
  Form,
  Input,
  Layout,
  Typography,
  Switch,
  Space,
} from "antd";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { auth } from "@/lib/firebase";
import { RecaptchaVerifier, signInWithPhoneNumber } from "firebase/auth";
import PhoneInput, { PhoneInputMeta } from "../components/PhoneInput";
import { isPhoneValid as isPhoneValidUtil } from "../../lib/phone";
import type { InputRef } from "antd";

declare global {
  interface Window {
    recaptchaVerifier: any;
    confirmationResult: any;
  }
}

export default function SignupPage() {
  const { lang, setLang, t } = useLanguage();
  const router = useRouter();
  const [form] = Form.useForm();
  const [existingCompNames, setExistingCompNames] = useState<string[]>([]);
  const [existingMobiles, setExistingMobiles] = useState<string[]>([]);
  const [existingEmails, setExistingEmails] = useState<string[]>([]);
  const [existingUsernames, setExistingUsernames] = useState<string[]>([]);
  // Track current input values
  const [currentCompName, setCurrentCompName] = useState("");
  const [currentUsername, setCurrentUsername] = useState("");
  const [currentMobile, setCurrentMobile] = useState("");
  const [currentEmail, setCurrentEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState("false");
  const [verifying, setVerifying] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [resendAvailable, setResendAvailable] = useState(false);
  const [counter, setCounter] = useState(60);
  const [phoneMeta, setPhoneMeta] = useState<PhoneInputMeta>({
    countryCode: "JO",
    nationalNumber: "",
  });


  // Refs for Enter navigation
  const compNameRef = useRef<InputRef>(null);
  const phoneRef = useRef<InputRef>(null);
  const otpRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);
  const repeatPasswordRef = useRef<InputRef>(null);
  // Local reCAPTCHA verifier ref and unique container id
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerId = "recaptcha-container-signup";

  // صلاحية بسيطة باستخدام الأداة العامة
  const isPhoneValid = isPhoneValidUtil(phoneMeta.nationalNumber);

  // Countdown for resend OTP
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (otpSent && counter > 0) {
      timer = setTimeout(() => setCounter((prev) => prev - 1), 1000);
      setResendAvailable(false);
    } else if (otpSent && counter === 0) {
      setResendAvailable(true);
    }
    return () => clearTimeout(timer);
  }, [otpSent, counter]);

  useEffect(() => {
    if (currentMobile) {
      form.validateFields(["mobile"]);
    }
  }, [otpVerified]);

  // Ensure OTP input receives focus once it appears
  useEffect(() => {
    if (otpSent && otpVerified !== "true") {
      otpRef.current?.focus?.();
    }
  }, [otpSent, otpVerified]);

  // Initialize/Cleanup reCAPTCHA verifier to avoid stale instances
  useEffect(() => {
    try {
      if (typeof window !== "undefined" && (window as any).recaptchaVerifier?.clear) {
        try {
          (window as any).recaptchaVerifier.clear();
        } catch (_) { }
      }
      if (typeof window !== "undefined") {
        delete (window as any).recaptchaVerifier;
      }
    } catch (_) { }

    return () => {
      try {
        recaptchaVerifierRef.current?.clear?.();
      } catch (_) { }
      recaptchaVerifierRef.current = null;
    };
  }, []);

  const onSendOTP = async () => {
    // Reset timer and disable resend
    setCounter(60);
    setResendAvailable(false);
    if (!phoneNumber) {
      notify.fire({
        text: "Please enter phone number",
        icon: "error",
        showConfirmButton: false,
        timer: 1500,
      });
      return;
    }

    setLoading(true);

    try {
      // Ensure local invisible reCAPTCHA exists and is rendered
      if (!recaptchaVerifierRef.current) {
        recaptchaVerifierRef.current = new RecaptchaVerifier(
          auth,
          recaptchaContainerId,
          {
            size: "invisible", // يجعله يعمل في الخلفية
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
      notify.fire({
        text: t.otpSentSuccessfully || "OTP sent successfully.",
        icon: "success",
        timer: 1200,
        showConfirmButton: false,
      });
      // Focus OTP input after sending
      setTimeout(() => otpRef.current?.focus(), 0);
    } catch (error: any) {
      console.error(error);
      notify.fire({
        text: error.message,
        icon: "error",
        showConfirmButton: true,
      });
    } finally {
      setLoading(false);
    }
  };

  const onVerifyOTP = async (otp: string) => {
    if (!otp) {
      notify.fire({
        text: "Please enter OTP",
        icon: "error",
        showConfirmButton: false,
        timer: 1500,
      });
      return;
    }
    setLoading(true);
    try {
      const result = await window.confirmationResult.confirm(otp);
      const user = result.user;
      setOtpVerified("true");

      notify.fire({
        text: t.phoneVerifiedSuccessfully,
        icon: "success",
        showConfirmButton: false,
        timer: 1500,
      });
      // After verification, focus password field
      setTimeout(() => passwordRef.current?.focus(), 0);
    } catch (error: any) {
      setOtpVerified("notvalid");
      notify.fire({
        text: t.invalidOTP,
        icon: "error",
        showConfirmButton: true,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Fetch all users data in one API call
    fetch("/api/users")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.users)) {
          setExistingCompNames(data.users.map((u: any) => u.compName).filter(Boolean));
          setExistingUsernames(data.users.map((u: any) => u.userName).filter(Boolean));
          setExistingMobiles(data.users.map((u: any) => u.mobile).filter(Boolean));
          setExistingEmails(data.users.map((u: any) => u.email).filter(Boolean));
        }
      });
  }, []);

  type SignupForm = {
    compName: string;
    userName: string;
    mobile: string;
    email: string;
    password: string;
    repeatPassword: string;
  };

  const handleSubmit = async (values: SignupForm) => {
    const response = await fetch("/api/auth/signup", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(values),
    });
    const data = await response.json();
    if (data.message === "User created successfully.") {
      await notify.fire({
        title: t.userCreatedSuccessfully,
        html: `<div style="text-align:${lang === "ar" ? "right" : "left"};direction:${lang === "ar" ? "rtl" : "ltr"
          }">
                <strong>${t.userName}:</strong> ${values.userName}<br/>
                <strong>${t.password}:</strong> ${values.password}<br/>
               </div>`,
        icon: "success",
        confirmButtonText: "OK",
        showConfirmButton: true,
      });
      router.push("/login");
    } else {
      notify.fire({
        text: data.message,
        icon: "error",
        showConfirmButton: false,
        timer: 1500,
      });
    }
  };

  const { mode, setMode } = useTheme();
  return (
    <ConfigProvider
      direction={lang === "ar" ? "rtl" : "ltr"}
      theme={{
        algorithm: mode === "dark" ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
      }}>
      <Layout
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "100vh",
        }}>
        <Flex
          justify="space-between"
          align="center"
          style={{ marginBottom: 16 }}
        >
          <Typography.Title level={3} style={{ margin: 0 }}>
            {t.signup}
          </Typography.Title>

        </Flex>

        <Form
          form={form}
          onFinish={handleSubmit}
          layout='vertical'
          className='responsive-card'
          style={{
            maxWidth: "350px",
            padding: 20,
            direction: lang === "ar" ? "rtl" : "ltr",
          }}>
          <Form.Item
            label={t.compName}
            name='compName'
            rules={[
              { required: true, message: t.requiredCompName },
              {
                validator: (_, value) => {
                  if (!value) return Promise.resolve();
                  if (value === "admin") {
                    return Promise.reject(
                      t.compNameExists || "Company name admin is reserved!"
                    );
                  }
                  if (existingCompNames.includes(value)) {
                    return Promise.reject(
                      t.compNameExists || "Company name already exists!"
                    );
                  }
                  return Promise.resolve();
                },
              },
            ]}>
            <Input
              ref={compNameRef}
              prefix={<BankOutlined />}
              placeholder={t.compName}
              onChange={(e) => {
                setCurrentCompName(e.target.value);
                form.setFieldsValue({
                  userName: e.target.value.replace(" ", "."),
                });
              }}
              onPressEnter={(e) => {
                e.preventDefault();
                phoneRef.current?.focus();
              }}
            />
          </Form.Item>

          <Form.Item
            hidden
            label={t.userName}
            name='userName'
            rules={[
              {
                validator: (_, value) => {
                  //dont allow spaces in username
                  if (value?.includes(" ")) {
                    form.setFieldsValue({ userName: value.replace(" ", ".") });
                  }
                  if (value === "admin") {
                    return Promise.reject(
                      t.userNameExists || "Username admin is reserved!"
                    );
                  }
                  if (!value) return Promise.resolve();
                  if (existingUsernames.includes(value)) {
                    return Promise.reject(
                      t.userNameExists || "Username already registered!"
                    );
                  }
                  return Promise.resolve();
                },
              },
            ]}>
            <Input
              prefix={<UserOutlined />}
              placeholder={t.userName}
              //value={currentUsername}
              onChange={(e) => setCurrentUsername(e.target.value)}
            />
          </Form.Item>

          {/* Mobile Number with Send OTP */}
          <Form.Item
            label={t.mobile}
            name='mobile'
            rules={[
              { required: true, message: t.requiredMobile },
              {
                validator: (_, value) => {
                  if (!value) return Promise.resolve();

                  if (existingMobiles.includes(value)) {
                    return Promise.reject(
                      t.mobileExists || "Mobile number already registered!"
                    );
                  }
                  return Promise.resolve();
                },
              },
            ]}>
            <PhoneInput
              style={lang === "en" ? { direction: "rtl" } : { direction: "ltr" }}
              value={phoneNumber}
              disabled={otpSent}
              onChange={(e164, meta) => {
                setPhoneNumber(e164);
                setPhoneMeta(meta);
                // Keep Form value in sync so validation passes on submit via Enter
                form.setFieldsValue({ mobile: e164 });
              }}
              inputRef={phoneRef}
              inputProps={{
                onPressEnter: (e) => {
                  e.preventDefault();
                  if (!otpSent) {
                    const canSend =
                      isPhoneValid &&
                      !!phoneNumber &&
                      !existingMobiles.includes(phoneNumber);
                    if (canSend) {
                      onSendOTP();
                    }
                  } else {
                    otpRef.current?.focus();
                  }
                },
              }}
            />
          </Form.Item>

          {!otpSent ? (
            <Form.Item
              hidden={
                !isPhoneValid || !phoneNumber || existingMobiles.includes(phoneNumber)
              }>
              <Button type='primary' block onClick={onSendOTP} loading={loading}>
                {t.sendOTP}
              </Button>
            </Form.Item>
          ) : null}

          {/* OTP Input (Visible after sending OTP) */}
          {otpSent && otpVerified !== "true" && (
            <Form.Item label={t.enterOTP}>
              <Space.Compact style={{ width: "100%" }}>
                <Input
                  ref={otpRef}
                  style={{ width: "70%" }}
                  placeholder='6-digit code'
                  maxLength={6}
                  onChange={(e) => setOtpCode(e.target.value)}
                  status={otpVerified === "notvalid" ? "error" : ""}
                  onPressEnter={(e) => {
                    e.preventDefault();
                    onVerifyOTP(otpCode);
                  }}
                />
                <Button
                  type='primary'
                  style={{ width: "30%" }}
                  onClick={() => onVerifyOTP(otpCode)}
                  loading={verifying}>
                  {t.verify}
                </Button>
              </Space.Compact>
              <div style={{ marginTop: 8 }}>
                {resendAvailable ? (
                  <Button type='link' onClick={onSendOTP} disabled={loading}>
                    {t.resendOTP || "Resend OTP"}
                  </Button>
                ) : (
                  <Typography.Text type='secondary' style={{ fontSize: 12 }}>
                    {`${t.resendIn} ${counter}s`}
                  </Typography.Text>
                )}
              </div>
            </Form.Item>
          )}

          {/* Email */}
          <Form.Item
            hidden
            label={t.email}
            name='email'
            rules={[
              {
                validator: (_, value) => {
                  if (!value) return Promise.resolve();
                  if (existingEmails.includes(value)) {
                    return Promise.reject(t.emailExists || "Email already registered!");
                  }
                  return Promise.resolve();
                },
              },
            ]}>
            <Input
              type='email'
              prefix={<MailOutlined />}
              placeholder={t.email}
              onChange={(e) => setCurrentEmail(e.target.value)}
            />
          </Form.Item>
          <Row>
            <Col
              style={{ padding: 5 }}
              xs={{ flex: "100%" }}
              lg={{ flex: "50%" }}
              md={{ flex: "50%" }}>
              {/* Password */}
              <Form.Item
                label={t.password}
                name='password'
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
                      if (value !== form.getFieldsValue().repeatPassword) {
                        return Promise.reject(
                          t.passwordsDoNotMatch || "Passwords do not match!"
                        );
                      }
                      return Promise.resolve();
                    },
                  },
                ]}>
                <Input.Password
                  ref={passwordRef}
                  prefix={<LockOutlined />}
                  placeholder={t.password}
                  onPressEnter={(e) => {
                    e.preventDefault();
                    repeatPasswordRef.current?.focus();
                  }}
                />
              </Form.Item>
            </Col>
            <Col
              style={{ padding: 5 }}
              xs={{ flex: "100%" }}
              lg={{ flex: "50%" }}
              md={{ flex: "50%" }}>
              {/* Repeat Password */}
              <Form.Item
                label={t.repeatPassword}
                name='repeatPassword'
                rules={[
                  { required: true, message: t.requiredRepeatPassword },
                  {
                    validator: (_, value) => {
                      if (!value) return Promise.resolve();
                      if (value !== form.getFieldsValue().password) {
                        return Promise.reject(
                          t.passwordsDoNotMatch || "Passwords do not match!"
                        );
                      } else {
                        form.validateFields(["password"]);
                      }
                      return Promise.resolve();
                    },
                  },
                ]}>
                <Input.Password
                  ref={repeatPasswordRef}
                  prefix={<LockOutlined />}
                  placeholder={t.repeatPassword}
                  onPressEnter={(e) => {
                    e.preventDefault();
                    // Submit form on last field
                    //click on Submit Button
                    document.getElementById("submit-button")?.click();
                  }}
                />
              </Form.Item>
            </Col>
          </Row>

          {/* Submit Button */}
          <Button
            id='submit-button'
            type='primary'
            htmlType='submit'
            block
            onClick={() => handleSubmit(form.getFieldsValue())}
            disabled={
              otpVerified !== "true" ||
              existingCompNames.includes(currentCompName) ||
              existingMobiles.includes(currentMobile) ||
              existingUsernames.includes(currentUsername) ||
              form.getFieldsValue().password !== form.getFieldsValue().repeatPassword ||
              form.getFieldsValue().password?.length < 8 ||
              form.getFieldsValue().compName?.length < 3
            }
            style={{ marginTop: 16 }}>
            {t.signup}
          </Button>

          <div id={recaptchaContainerId}></div>
        </Form>

        <Flex justify='center' align='center' style={{ marginTop: 18 }}>
          <Typography.Text>
            {t.alreadyAccount} <Link href='/login'>{t.goToLogin}</Link>
          </Typography.Text>
        </Flex>

        <Flex style={{ padding: 16, fontSize: 14 }} gap={8} align='center'>
            {mode === "dark" ? (
              <MoonOutlined
                onClick={async () => {
                  setMode("light");
                }}
                style={{ color: "gray", fontSize: 14, cursor: "pointer" }}
              />
            ) : (
              <SunOutlined
                onClick={async () => {
                  setMode("dark");
                  //await saveUserPrefs({ theme: "dark" });
                }}
                style={{ color: "gray", fontSize: 14, cursor: "pointer" }}
              />
            )}
            <Button
              type="text"
              size="small"
              onClick={() => setLang(lang === "ar" ? "en" : "ar")}
              aria-label="toggle-language"
              style={{ fontSize: 14 }}
            >
              {t.switchTo}
            </Button>
        </Flex>
      </Layout>
    </ConfigProvider>
  );
}
