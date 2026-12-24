import { useState } from "react";
import { Sparkles } from "lucide-react";
import type { InspirationTemplate } from "../types";
import { Badge, Button, Card } from "../components/ui/Primitives";

interface TemplatesTabProps {
  templates: InspirationTemplate[];
  onUseTemplate: (tpl: InspirationTemplate) => void;
}

export function TemplatesTab({ templates, onUseTemplate }: TemplatesTabProps) {
  const categories = ["全部", ...Array.from(new Set(templates.map((t) => t.category)))];
  const [cat, setCat] = useState("全部");
  const visible = cat === "全部" ? templates : templates.filter((t) => t.category === cat);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {categories.map((item) => {
          const active = item === cat;
          return (
            <button
              key={item}
              type="button"
              onClick={() => setCat(item)}
              className={`min-h-10 rounded-full border px-4 text-xs font-medium transition ${
                active
                  ? "border-[var(--lyco-sys-accent)] bg-[var(--lyco-sys-accent-container)] text-[var(--lyco-sys-on-accent-container)]"
                  : "border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] text-[var(--lyco-sys-on-surface-variant)] hover:border-[var(--lyco-sys-outline)] hover:text-[var(--lyco-sys-on-surface)]"
              }`}
            >
              {item}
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
                    {tpl.category}
                  </span>
                  <span className="rounded-full bg-black/35 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs">
                    {tpl.aspect_ratio}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-white drop-shadow-xs">{tpl.title}</h3>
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
                做同款
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
