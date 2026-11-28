# Keep运动KK教练 RAG知识库项目

基于 RAG（检索增强生成）的 Keep 运动健身智能问答系统：上传健身 pdf/txt 文档 → 解析切片入库 → 检索 top3 相关片段 → 调用大模型生成带引用来源的回答。前端为纯原生 HTML/CSS/JS 页面，后端 Node.js + Express，数据库 Supabase 云端 Postgres。

## 一、环境要求

| 依赖 | 要求 | 说明 |
| ---- | ---- | ---- |
| Node.js | ≥ 18（建议 22+，本项目实测 24） | 需支持全局 fetch 与 pdf-parse v2 |
| npm | 随 Node.js 自带 | 依赖安装 |
| 浏览器 | Chrome / Edge 等现代浏览器 | 建议手机模式（375px 宽）预览 H5 页面 |
| Supabase 项目 | `szwrnexdnnhzjpdjqplz` | 数据表：knowledge_doc / session / message |
| 硅基流动账号 | 提供 LLM_API_KEY | 模型：deepseek-ai/DeepSeek-V4-Flash |

## 二、启动步骤

1. **配置密钥**：编辑 `backend/.env`，填入硅基流动 LLM_API_KEY 与 Supabase URL / 密钥（详见"密钥安全提醒"）
2. **安装依赖**（仅首次）：
   ```bash
   cd backend
   npm install
   ```
3. **启动后端**：
   ```bash
   node app.js
   ```
   看到 `KK-RAG后端已启动，端口：8605，使用Supabase云端数据库` 即成功
4. **访问页面**（浏览器打开任一入口）：
   - 主页：http://127.0.0.1:8605/index.html （含"知识库管理｜KK教练问答"入口链接）
   - 知识库管理：http://127.0.0.1:8605/knowledge-manage.html
   - KK教练问答：http://127.0.0.1:8605/rag-chat.html

> 注意：页面必须通过 8605 后端地址访问（或直接双击 html 打开也可，前端已写死后端地址 `http://127.0.0.1:8605`）。

## 三、功能清单

### 前端页面（原生 HTML/CSS/JS，无框架无 CDN）
| 页面 | 功能 |
| ---- | ---- |
| index.html | Keep 日程主页，含 RAG 功能入口链接 |
| category.html / sport.html / discover.html / mine.html / message.html | 课程、运动、发现、我的、消息页（原有页面） |
| knowledge-manage.html | 知识库上传页：pdf/txt 上传（前端后端双重校验）、文档列表展示（状态徽章）、删除 |
| rag-chat.html | KK教练聊天页：消息气泡、Enter 发送（Shift+Enter 换行）、三点 loading 动画、引用来源展示、会话持久化 |

### 后端接口（统一返回 `{code, msg, data}`，code=0 成功）
| 接口 | 方法 | 说明 |
| ---- | ---- | ---- |
| /api/ai/uploadDoc | POST (form-data) | 上传 pdf/txt → 解析文本 → 按300字切片（重叠50字）→ 元信息入库 |
| /api/ai/docList | GET | 知识库文档列表 |
| /api/ai/docDelete?id= | DELETE | 删除本地文件 + 切片文件 + 数据库记录 |
| /api/ai/ragChat | POST (json) | 关键词检索 top3 片段 → 组装系统提示词调用 LLM → 会话与消息入库 |

### 数据库（Supabase Postgres，详见 backend/yuan_database.md）
- `knowledge_doc`：知识文档元信息（文件名/类型/解析状态/路径）
- `session`：问答会话
- `message`：会话消息（用户提问 + AI回答，外键关联 session）

### 设计文档
- `backend/yuan_database.md`：建表 SQL 与测试数据
- `backend/yuan_interface.md`：接口文档与系统提示词
- `backend/yuanlei_prompt.md`：开发提示词记录

## 四、Supabase 免费项目暂停提醒 ⚠️

Supabase **免费版项目长期不活跃会被自动暂停**（约 7 天无请求）。项目暂停后：
- 后端所有数据库操作将报错（`fetch failed` / 项目暂停提示）
- 页面表现为：文档列表加载失败、问答接口报网络错误

**恢复方法**：登录 https://supabase.com/dashboard → 进入项目 → 点击 **Restore project**，恢复通常需 1~2 分钟。恢复后重启后端即可正常使用。

建议：开发期间定期访问一次页面/调用一次接口，保持项目活跃。

## 五、密钥安全提醒 🔐

- 所有密钥（硅基流动 LLM_API_KEY、Supabase 密钥）**只保存在 `backend/.env`**，代码中一律通过 `process.env` 读取，禁止硬编码进任何 js/html 文件
- `.gitignore` 已包含 `backend/.env`，密钥**不会提交到 git 仓库**；如曾误提交，需立即在对应平台吊销并更换密钥
- `.env` 中的 Supabase 密钥请使用控制台 **Project Settings → API Keys** 中的密钥；service-role / secret 权限最高（绕过 RLS），切勿写入前端页面或公开文档
- 若项目需公开（如交作业展示），建议更换为新密钥：旧密钥可在 Supabase 控制台与硅基流动后台直接重置
