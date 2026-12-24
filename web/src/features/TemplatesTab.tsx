import { useState } from "react";
import { Sparkles } from "lucide-react";
import { t, type ResolvedLocale } from "../i18n";
import type { InspirationTemplate } from "../types";
import { Badge, Button, Card } from "../components/ui/Primitives";

interface TemplatesTabProps {
  locale: ResolvedLocale;
  templates: InspirationTemplate[];
  onUseTemplate: (tpl: InspirationTemplate) => void;
}

export function TemplatesTab({ locale, templates, onUseTemplate }: TemplatesTabProps) {
  const isEn = locale === "en";
  const allKey = "__all__";
  const categoryItems = Array.from(
    new Map(
      templates.map((tpl) => [tpl.category, isEn ? tpl.category_en || tpl.category : tpl.category]),
    ).entries(),
  );
  const [cat, setCat] = useState(allKey);
  const visible = cat === allKey ? templates : templates.filter((tpl) => tpl.category === cat);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {([[allKey, t(locale, "tplAll")], ...categoryItems] as [string, string][]).map(([key, label]) => {
          const active = key === cat;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setCat(key)}
              className={`min-h-10 rounded-full border px-4 text-xs font-medium transition ${
                active
                  ? "border-[var(--lyco-sys-accent)] bg-[var(--lyco-sys-accent-container)] text-[var(--lyco-sys-on-accent-container)]"
                  : "border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] text-[var(--lyco-sys-on-surface-variant)] hover:border-[var(--lyco-sys-outline)] hover:text-[var(--lyco-sys-on-surface)]"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((tpl) => (
          <Card key={tpl.id} className="flex flex-col justify-between overflow-hidden">
            <div>
              <div className={`flex h-28 flex-col justify-between bg-gradient-to-br ${tpl.accent} p-4`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-black/35 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs">
                    {isEn ? tpl.category_en || tpl.category : tpl.category}
                  </span>
                  <span className="rounded-full bg-black/35 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs">
                    {tpl.aspect_ratio}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-white drop-shadow-xs">
                  {isEn ? tpl.title_en || tpl.title : tpl.title}
                </h3>
              </div>
              <div className="p-4">
                <p className="line-clamp-3 font-mono text-xs leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">
                  {tpl.prompt}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-[var(--lyco-sys-outline-variant)] px-4 py-3">
              <Badge tone="default" className="font-mono text-[11px]">
                {tpl.model_id}
              </Badge>
              <Button variant="secondary" onClick={() => onUseTemplate(tpl)} className="min-h-10 px-3.5 text-xs">
                <Sparkles className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
                {t(locale, "tplUseBtn")}
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
