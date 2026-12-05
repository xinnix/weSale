# 环境变量配置指南

> **配置优先级**：admin「系统设置 → 平台参数」页（DB 存储，热生效）> `.env` 环境变量。
> 首次部署后建议直接在后台维护配置；部署验收用「系统设置 → 系统体检」页（只读检查配置存在性与关键约束）。

所有环境变量统一在根目录 `.env` 配置，各应用共享。

## 基础配置

```bash
PORT=3000                          # API 服务端口
CORS_ORIGIN="*"                    # CORS 来源（生产环境指定域名）
NODE_ENV=development               # 运行环境
```

## JWT 认证

```bash
JWT_SECRET=your-super-secret-jwt-key-change-in-production
JWT_EXPIRES_IN=1h                  # Access Token 过期时间
JWT_REFRESH_EXPIRES_IN=30d         # Refresh Token 过期时间
```

## 数据库

```bash
DATABASE_URL=postgresql://user:password@localhost:5432/dbname
```

## 微信小程序

```bash
WX_APP_ID=your-wechat-app-id
WX_APP_SECRET=your-wechat-app-secret
# 供企微侧边栏/KF 发送小程序卡片使用，通常与 WX_APP_ID 相同
MINIAPP_APPID=your-wechat-app-id
```

## 微信支付

> **关键约束**：`WX_PAY_APP_ID` 必须与小程序 `WX_APP_ID` 一致（JSAPI 下单绑定约束），不一致时支付必失败。

```bash
WX_PAY_APP_ID=your-wechat-pay-app-id
WX_PAY_MCH_ID=your-merchant-id
WX_PAY_API_KEY=your-api-v3-key
WX_PAY_SERIAL_NO=your-certificate-serial-no
WX_PAY_PRIVATE_KEY_PATH=./certs/apiclient_key.pem
WX_PAY_NOTIFY_URL=https://your-domain.com/api/payments/wechat/callback
WX_PAY_SANDBOX=false
```

## LLM（AI 生成）

> **2026-12-05 起，LLM 密钥/模型的配置入口收敛到管理后台「AI 与自动化 → LLM 接入」页**（多接入多模型，一行一个接入）；平台参数 → AI 参数 只做选择（「对话默认接入」「向量接入」两个下拉）。以下历史环境变量仅在「未选默认接入」时作为只读兜底生效（deprecated，建议配好接入后不再依赖）：

```bash
# deprecated：仅未选「对话默认接入」时的兜底（优先级低于 LLM_DEFAULT_CONFIG_ID 指向的接入）
LLM_API_URL=https://api.deepseek.com/v1
LLM_API_KEY=your-llm-api-key
LLM_MODEL=deepseek-chat
LLM_MAX_HISTORY_MESSAGES=20
LLM_SYSTEM_PROMPT_OVERRIDE=
# deprecated：仅未选「向量接入」时的兜底（向量接入在 平台参数 → AI 参数 → 向量检索 选定）
# EMBEDDING_API_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
# EMBEDDING_API_KEY=your-embedding-key
# EMBEDDING_MODEL=text-embedding-v3
```

## 文件上传

### OSS（推荐）

```bash
FILE_STORAGE_PROVIDER=aliyun-oss
OSS_ENDPOINT=oss-cn-hangzhou.aliyuncs.com
OSS_BUCKET=your-bucket-name
OSS_ACCESS_KEY_ID=your-access-key-id
OSS_ACCESS_KEY_SECRET=your-access-key-secret
OSS_REGION=oss-cn-hangzhou
```

### 本地存储（开发用）

```bash
FILE_STORAGE_PROVIDER=local
UPLOAD_PATH=./uploads
SERVER_URL=http://localhost:3000
```

## 生产环境检查清单

| 变量                | 要求                                        |
| ------------------- | ------------------------------------------- |
| `JWT_SECRET`        | ≥32 字符强密钥                              |
| `CORS_ORIGIN`       | 指定具体域名，不用 `*`                      |
| `WX_PAY_NOTIFY_URL` | HTTPS 域名                                  |
| `WX_PAY_SANDBOX`    | 设为 `false`                                |
| 证书文件            | 放在 `apps/api/certs/`，已加入 `.gitignore` |

完整配置模板见根目录 `.env.example`。
