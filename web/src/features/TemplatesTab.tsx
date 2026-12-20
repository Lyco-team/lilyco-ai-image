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
                  ? "border-emerald-400/70 bg-emerald-500/15 text-emerald-200"
                  : "border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/25"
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
              <div className={`h-28 bg-gradient-to-br ${tpl.accent} p-4 flex flex-col justify-between`}>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="default">{tpl.category}</Badge>
                  <Badge tone="indigo">{tpl.aspect_ratio}</Badge>
                </div>
                <h3 className="text-base font-semibold text-white">{tpl.title}</h3>
              </div>
              <div className="p-4">
                <p className="line-clamp-3 font-mono text-xs leading-relaxed text-slate-400">
                  {tpl.prompt}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-3">
              <span className="font-mono text-[11px] text-slate-400">{tpl.model_id}</span>
              <Button variant="secondary" onClick={() => onUseTemplate(tpl)} className="min-h-10 px-3 text-xs">
                <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
                做同款
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
