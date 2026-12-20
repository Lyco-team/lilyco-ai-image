# Lilyco AI Image

面向 Lilyco 生态的 AI 绘图与本地图像工坊（对标 `2x.nz` `/create/` 体系，原生接入 Lilyco 统一账号 SSO 与实付/赠送双积分体系）。

## 功能模块
- **绘图工作台**：多模型统一调用（Nano Banana / Seedream 5 Flash / Flux 1.1 Pro / GPT Image 1 / Anima 二次元），支持实付积分与赠送积分双轨模型、画面比例切换与幂等生成。
- **AI 帮画**：中文大白话自动扩写为结构化 Prompt、负向排除词并推荐最合适的模型与比例（支持接入 `LLM_API_KEY`，未配置时自动降级为内置风格扩写引擎）。
- **灵感模板**：分类风格卡片库，一键「做同款」回填参数到工作台。
- **作品画廊**：个人生成记录持久化（Cloudflare D1 + R2）、全屏灯箱预览、复刻参数、复制提示词与原图下载。
- **图片工具箱**：100% 浏览器本地 Canvas 压缩与 WebP / JPEG / PNG 格式转换，零上传、零积分消耗。

## 目录结构
- `config/models.toml` — 外置模型与积分定价清单
- `worker/` — Cloudflare Worker API（D1 + R2 + Lilyco SSO 鉴权 + 单元测试）
- `web/` — React 19 + TypeScript + Tailwind v4 前端应用

## 本地开发与验证
```bash
# 1. 运行后端 Worker 单测
node --test worker/test/worker.test.mjs

# 2. 构建前端
cd web && pnpm install && pnpm run build

# 3. 绑定 Cloudflare 资源并部署
cd ../worker
wrangler d1 create lilyco-ai-image
wrangler r2 bucket create lilyco-ai-image-assets
wrangler d1 migrations apply lilyco-ai-image --remote
wrangler secret put IMAGE_API_KEY
wrangler deploy
```
