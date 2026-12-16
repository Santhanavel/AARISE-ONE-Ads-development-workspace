import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/cn";

export interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  sublabel?: React.ReactNode;
  icon?: LucideIcon;
  tone?: "default" | "brand" | "success" | "warning";
  className?: string;
}

export function KpiCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = "default",
  className,
}: KpiCardProps) {
  const iconColors = {
    default: "bg-slate-100 text-slate-600",
    brand: "bg-brand-50 text-brand-600",
    success: "bg-emerald-50 text-emerald-600",
    warning: "bg-amber-50 text-amber-600",
  };

  return (
    <Card className={cn("transition-shadow hover:shadow-sm", className)}>
      <CardContent className="pt-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {label}
            </p>
            <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 truncate">
              {value}
            </div>
            {sublabel && <p className="mt-1 text-xs text-slate-500 truncate">{sublabel}</p>}
          </div>
          {Icon && (
            <div className={cn("rounded-lg p-2 shrink-0", iconColors[tone])}>
              <Icon className="h-4 w-4" />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
