# 接口设计文档

> 备注：本项目使用 Supabase 云端 Postgres（project_ref=szwrnexdnnhzjpdjqplz），**无本地 MySQL**。后端地址 `http://localhost:8605`，统一返回格式 `{code, msg, data}`，`code=0` 成功，`code=1` 失败。

| 接口名称 | 请求方式 | 请求路径 | 请求参数 | 返回结果 | 说明 |
| -------- | -------- | -------- | -------- | -------- | ---- |
| 上传知识文档 | POST (form-data) | /api/ai/uploadDoc | file: pdf/txt 文件（≤10MB，字段名 file） | data: {id, fileName, fileType, chunkCount, parseStatus} | 文件存入 backend/upload，解析文本→按300字切片（重叠50字），切片存本地 .chunks.json，元信息写入 knowledge_doc（parse_status=2） |
| 文档列表 | GET | /api/ai/docList | 无 | data: knowledge_doc 全部记录数组（按 id 倒序） | 查询知识库所有已上传文档 |
| 删除文档 | DELETE | /api/ai/docDelete?id=xx | id（query 或 body） | data: {id} | 删除本地原文件 + .chunks.json 切片文件 + knowledge_doc 数据库记录 |
| RAG问答 | POST (json) | /api/ai/ragChat | {sessionId?: number, message: string} | data: {sessionId, answer, sources: [文档名], refs: [命中片段]} | 检索 top3 相关片段组装系统提示词 → 调用硅基流动 LLM → 用户消息与AI回答写入 message 表；无 sessionId 时自动新建 session |

## RAG 问答系统提示词

```
你是Keep运动KK健身智能客服，你的回答必须优先参考【知识库参考片段】的内容，如果知识库没有相关信息，再使用你的通用知识。回答末尾标注引用来源文档名称。禁止编造知识库不存在的健身知识。
【知识库参考片段】：{retrieve_content}
```

`{retrieve_content}` 为检索到的 top3 片段，格式：`【片段n·来源:文档名】片段文本`，多片段以空行分隔；无命中时为 `（知识库暂无相关内容）`。

## 字段说明

- `knowledge_doc.parse_status`：`0`=待解析，`1`=解析中，`2`=解析完成，`3`=解析失败
- `message.role`：`user`（用户提问）/ `assistant`（KK教练回答）
- `message.session_id`：外键关联 `session.id`，同一会话消息可通过 sessionId 连续追问
