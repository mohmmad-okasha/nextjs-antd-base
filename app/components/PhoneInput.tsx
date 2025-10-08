"use client";
import React, { useEffect, useMemo, useState } from "react";
import { Input, Select } from "antd";
import type { InputRef } from "antd";
import { PhoneOutlined } from "@ant-design/icons";
import {
  countries,
  splitFullNumber,
  buildE164,
} from "../../lib/phone";

export type PhoneInputMeta = {
  countryCode: string;
  nationalNumber: string;
};

export type PhoneInputProps = {
  value?: string; // E.164 e.g. +9627...
  defaultCountry?: string; // e.g. "JO"
  disabled?: boolean;
  onChange?: (e164: string, meta: PhoneInputMeta) => void;
  style?: React.CSSProperties;
  inputProps?: React.ComponentProps<typeof Input>;
  selectWidth?: number;
  suffix?: React.ReactNode;
  // Expose ref to focus the inner AntD Input from parent components
  inputRef?: React.Ref<InputRef>;
};

export default function PhoneInput({
  value,
  defaultCountry = "JO",
  disabled,
  onChange,
  style,
  inputProps,
  selectWidth = 90,
  suffix,
  inputRef,
}: PhoneInputProps) {
  // Internal state
  const [countryCode, setCountryCode] = useState<string>(defaultCountry);
  const [nationalNumber, setNationalNumber] = useState<string>("");

  // Sync internal state when external value changes
  useEffect(() => {
    if (typeof value === "string") {
      const { countryCode: cc, nationalNumber: nn } = splitFullNumber(value);
      if (cc) setCountryCode(cc);
      setNationalNumber(nn);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const placeholder = useMemo(() => {
    const c = countries.find((x) => x.code === countryCode);
    return c ? c.example : "";
  }, [countryCode]);

  const emit = (cc: string, nn: string) => {
    const e164 = buildE164(cc, nn);
    onChange?.(e164, { countryCode: cc, nationalNumber: nn });
  };

  const onChangeCountry = (newCode: string) => {
    setCountryCode(newCode);
    emit(newCode, nationalNumber);
  };

  const onChangeNational = (val: string) => {
    const trimmed = val.trim();
    if (trimmed.startsWith("+") || trimmed.startsWith("00")) {
      // Full international number pasted: auto detect
      const { countryCode: cc, nationalNumber: nn } = splitFullNumber(trimmed);
      if (cc) setCountryCode(cc);
      setNationalNumber(nn);
      emit(cc || countryCode, nn);
      return;
    }
    const onlyDigits = val.replace(/\D/g, "");
    const limited = onlyDigits.slice(0, 12);
    setNationalNumber(limited);
    emit(countryCode, limited);
  };

  return (
    <Input
      ref={inputRef}
      addonAfter={
        <Select
          style={{ width: selectWidth }}
          value={countryCode}
          onChange={onChangeCountry}
          disabled={disabled}
          optionLabelProp="label"
          showSearch
          optionFilterProp="search"
          filterOption={(input, option) => {
            const s = (option as any)?.search as string | undefined;
            return (s || "").toLowerCase().includes(input.toLowerCase());
          }}
        >
          {countries.map((c) => (
            <Select.Option
              key={c.code}
              value={c.code}
              label={`${c.flag} +${c.dial}`}
              search={`${c.name} ${c.code} ${c.dial} +${c.dial}`}
            >
              {c.flag} +{c.dial} ({c.name})
            </Select.Option>
          ))}
        </Select>
      }
      prefix={<PhoneOutlined />}
      placeholder={placeholder}
      value={nationalNumber}
      onChange={(e) => onChangeNational(e.target.value)}
      disabled={disabled}
      inputMode="numeric"
      style={{ textAlign: "left", ...style }}
      suffix={suffix}
      {...inputProps}
    />
  );
}
