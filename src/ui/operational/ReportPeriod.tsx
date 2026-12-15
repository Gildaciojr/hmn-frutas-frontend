"use client";
import {
  PERIOD_PRESETS,
  type PeriodPreset,
} from "@/shared/utils/report-period";
export function ReportPeriod({
  value,
  onChange,
}: {
  value: PeriodPreset | "all";
  onChange: (value: PeriodPreset | "all") => void;
}) {
  return (
    <label>
      Período
      <select
        aria-label="Período do relatório"
        value={value}
        onChange={(e) => {
          const value = e.target.value;
          const preset = PERIOD_PRESETS.find((item) => item.id === value);
          if (value === "all") onChange("all");
          else if (preset) onChange(preset.id);
        }}
      >
        <option value="all">Todo o período</option>
        {PERIOD_PRESETS.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  );
}
