"use client";
import React, { useEffect, useState } from "react";
import { Select } from "antd";
import { useLanguage } from "../context/languageContext";
import { useSession } from "next-auth/react";

export interface CompanyOption {
  label: string;
  value: string;
}

interface Props {
  value?: string | null;
  onChange?: (val: string | null) => void;
  style?: React.CSSProperties;
  allowClear?: boolean;
}

export default function CompanySelect({ value, onChange, style, allowClear = true }: Props) {
  const { t } = useLanguage();
  const { data: session } = useSession();
  const [options, setOptions] = useState<CompanyOption[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        if ((session?.user as any)?.userType === "superadmin") {
          const res = await fetch("/api/sadmin/companies");
          const data = await res.json();
          const opts = (data?.companies || []).map((c: any) => ({ label: c.name, value: c.name }));
          setOptions(opts);
        } else {
          // Non-superadmin: only their company is valid
          const comp = (session?.user as any)?.compName;
          if (comp) setOptions([{ label: comp, value: comp }]);
        }
      } catch {
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [session]);

  return (
    <Select
      showSearch
      allowClear={allowClear}
      placeholder={t.selectCompany || "Select Company"}
      options={options}
      value={value ?? undefined}
      loading={loading}
      onChange={(v) => onChange?.((v as string) || null)}
      style={{ minWidth: 220, ...style }}
      filterOption={(input, option) => (option?.label ?? "").toLowerCase().includes(input.toLowerCase())}
    />
  );
}
