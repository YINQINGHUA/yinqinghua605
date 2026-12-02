// ============================================================
// routes/ai.js - KK教练RAG知识库接口
// 上传解析 / 文档列表 / 删除 / RAG问答
// 统一返回格式 {code, msg, data}，code=0 成功
// 所有密钥均从环境变量读取，禁止硬编码
// ============================================================

const express = require('express');
const router = express.Router();
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { PDFParse } = require('pdf-parse');

// Node 20 等无原生 WebSocket 的环境：用 ws 包兜底（supabase realtime 需要）
if (typeof global.WebSocket === 'undefined') {
  global.WebSocket = require('ws');
}

// ---------- 环境变量 ----------
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const LLM_API_KEY = process.env.LLM_API_KEY;
const LLM_BASE_URL = process.env.LLM_BASE_URL;
const LLM_MODEL = process.env.LLM_MODEL;

// ---------- Supabase 客户端 ----------
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// ---------- 常量 ----------
const UPLOAD_DIR = path.join(__dirname, '..', 'upload');
const ALLOWED_EXT = ['.pdf', '.txt'];
const CHUNK_SIZE = 300;   // 每个片段约300字
const CHUNK_OVERLAP = 50; // 相邻片段重叠50字
const TOP_K = 3;          // 检索片段数

// ---------- 统一返回 ----------
const ok  = (res, data = null, msg = 'success') => res.json({ code: 0, msg, data });
const fail = (res, msg = 'fail', data = null) => res.json({ code: 1, msg, data });

// ---------- 文件上传配置（pdf/txt） ----------
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      fs.mkdirSync(UPLOAD_DIR, { recursive: true }); // 目录缺失时自动创建（云端容器也安全）
      cb(null, UPLOAD_DIR);
    } catch (e) {
      cb(e); // 云端只读文件系统等场景：交给错误处理，不影响其他接口
    }
  },
  filename: (req, file, cb) => {
    // 时间戳前缀 + 清洗后的原始文件名，避免重名覆盖
    const safeName = Buffer.from(file.originalname, 'latin1').toString('utf8').replace(/[\\/:*?"<>|]/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_EXT.includes(ext)) cb(null, true);
    else cb(new Error('仅支持 pdf / txt 文件'));
  }
});

// ============================================================
// 工具函数
// ============================================================

// 文本切片（固定长度 + 重叠）
function chunkText(text) {
  const clean = text.replace(/\s+/g, ' ').trim();
  const chunks = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + CHUNK_SIZE, clean.length);
    // 尽量在句号/问号处断开
    if (end < clean.length) {
      const tail = clean.slice(start, end);
      const cut = Math.max(tail.lastIndexOf('。'), tail.lastIndexOf('！'), tail.lastIndexOf('？'));
      if (cut > CHUNK_SIZE * 0.5) end = start + cut + 1;
    }
    const piece = clean.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= clean.length) break;
    start = end - CHUNK_OVERLAP;
  }
  return chunks;
}

// 解析上传文件为纯文本
async function parseFile(filePath, ext) {
  if (ext === '.txt') return fs.readFileSync(filePath, 'utf-8');
  // pdf：pdf-parse v2 API
  const parser = new PDFParse({ data: fs.readFileSync(filePath) });
  try {
    const result = await parser.getText();
    return result.text;
  } finally {
    await parser.destroy();
  }
}

// 读取所有文档的切片
function loadAllChunks() {
  const all = [];
  let files = [];
  try {
    files = fs.readdirSync(UPLOAD_DIR);
  } catch (e) {
    return all; // 上传目录不存在（如云端容器首次启动）时返回空
  }
  for (const f of files) {
    if (f.endsWith('.chunks.json')) {
      try {
        const json = JSON.parse(fs.readFileSync(path.join(UPLOAD_DIR, f), 'utf-8'));
        json.chunks.forEach((c, i) => all.push({ docId: json.docId, fileName: json.fileName, index: i, text: c }));
      } catch (e) { /* 忽略损坏的切片文件 */ }
    }
  }
  return all;
}

// 简易关键词检索：查询串取2-gram，按片段命中次数打分，返回 top3
function retrieveTop3(query) {
  const q = query.replace(/\s+/g, '');
  const grams = new Set();
  for (let n = 2; n <= 4; n++) {
    for (let i = 0; i + n <= q.length; i++) grams.add(q.slice(i, i + n));
  }
  const scored = loadAllChunks().map(c => {
    let score = 0;
    grams.forEach(g => { if (c.text.includes(g)) score++; });
    return { ...c, score };
  });
  return scored.filter(c => c.score > 0)
               .sort((a, b) => b.score - a.score)
               .slice(0, TOP_K);
}

// 调用硅基流动 LLM
async function callLLM(systemPrompt, userMessage) {
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userMessage }
  ];
  console.log('[ai] 请求体：', messages); //发给硅基流动完整messages数组，标准stdout，Trae控制台日志面板可见
  const resp = await fetch(`${LLM_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${LLM_API_KEY}`
    },
    body: JSON.stringify({
      model: LLM_MODEL,
      messages
    })
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`LLM调用失败 HTTP ${resp.status}: ${errText.slice(0, 300)}`);
  }
  const data = await resp.json();
  console.log('[ai] 模型返回：', data.choices[0].message.content); //模型完整回答文本，标准stdout，Trae控制台日志面板可见
  return data.choices[0].message.content;
}

// ============================================================
// 接口 1：POST /api/ai/uploadDoc 上传pdf/txt → 解析 → 切片 → 入库
// ============================================================
router.post('/uploadDoc', (req, res) => {
  upload.single('file')(req, res, async (err) => {
    try {
      if (err) return fail(res, err.message);
      if (!req.file) return fail(res, '请上传文件，字段名 file');

      const ext = path.extname(req.file.originalname).toLowerCase();
      const fileName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
      console.log(`[ai] POST /uploadDoc 收到文件: ${fileName} (${req.file.size} bytes)`);

      // 1. 解析文本
      const text = await parseFile(req.file.path, ext);
      console.log(`[ai] 解析完成，文本长度: ${text.length}`);

      // 2. 切片并保存切片文件（切片与文档id关联，供检索使用）
      const chunks = chunkText(text);
      console.log(`[ai] 切片数量: ${chunks.length}`);

      // 3. 元信息写入 Supabase knowledge_doc
      const { data, error } = await supabase
        .from('knowledge_doc')
        .insert({ file_name: fileName, file_type: ext.slice(1), parse_status: 2, file_path: `/upload/${req.file.filename}` })
        .select()
        .single();
      if (error) throw new Error(`写入数据库失败: ${error.message}`);

      fs.writeFileSync(path.join(UPLOAD_DIR, `${data.id}.chunks.json`),
        JSON.stringify({ docId: data.id, fileName, chunks }, null, 2));
      console.log(`[ai] 文档入库成功 id=${data.id}`);

      return ok(res, { id: data.id, fileName, fileType: ext.slice(1), chunkCount: chunks.length, parseStatus: 2 }, '上传并解析成功');
    } catch (e) {
      console.error('[ai] uploadDoc 异常:', e.message);
      return fail(res, e.message);
    }
  });
});

// ============================================================
// 接口 2：GET /api/ai/docList 文档列表
// ============================================================
router.get('/docList', async (req, res) => {
  try {
    console.log('[ai] GET /docList 查询文档列表');
    const { data, error } = await supabase
      .from('knowledge_doc')
      .select('*')
      .order('id', { ascending: false });
    if (error) throw new Error(`查询失败: ${error.message}`);
    console.log(`[ai] 文档列表共 ${data.length} 条`);
    return ok(res, data);
  } catch (e) {
    console.error('[ai] docList 异常:', e.message);
    return fail(res, e.message);
  }
});

// ============================================================
// 接口 3：DELETE /api/ai/docDelete?id=xx 删除本地文件+切片+数据库记录
// ============================================================
router.delete('/docDelete', async (req, res) => {
  try {
    const id = (req.body && req.body.id) || req.query.id;
    if (!id) return fail(res, '缺少参数 id');
    console.log(`[ai] DELETE /docDelete id=${id}`);

    const { data: doc, error } = await supabase
      .from('knowledge_doc')
      .select('*')
      .eq('id', id)
      .single();
    if (error || !doc) return fail(res, '文档不存在');

    // 删除本地原文件与切片文件
    const localPath = path.join(UPLOAD_DIR, path.basename(doc.file_path || ''));
    if (fs.existsSync(localPath)) fs.unlinkSync(localPath);
    const chunkPath = path.join(UPLOAD_DIR, `${id}.chunks.json`);
    if (fs.existsSync(chunkPath)) fs.unlinkSync(chunkPath);

    const { error: delErr } = await supabase.from('knowledge_doc').delete().eq('id', id);
    if (delErr) throw new Error(`删除数据库记录失败: ${delErr.message}`);
    console.log(`[ai] 文档 ${id} 已删除（本地文件+切片+数据库）`);

    return ok(res, { id: Number(id) }, '删除成功');
  } catch (e) {
    console.error('[ai] docDelete 异常:', e.message);
    return fail(res, e.message);
  }
});

// ============================================================
// 接口 4：POST /api/ai/ragChat RAG问答（检索top3 → LLM → 会话/消息入库）
// ============================================================
router.post('/ragChat', async (req, res) => {
  try {
    const { sessionId, message } = req.body;
    if (!message || !message.trim()) return fail(res, 'message 不能为空');
    console.log(`[ai] POST /ragChat 会话=${sessionId || '新会话'} 提问: ${message}`);

    // 1. 会话：无 sessionId 则新建
    let sid = sessionId;
    if (!sid) {
      const { data: s, error } = await supabase
        .from('session')
        .insert({ session_name: message.slice(0, 20) })
        .select()
        .single();
      if (error) throw new Error(`创建会话失败: ${error.message}`);
      sid = s.id;
      console.log(`[ai] 新建会话 id=${sid}`);
    }

    // 2. 检索 top3 知识库片段
    const hits = retrieveTop3(message);
    console.log(`[ai] 检索命中 ${hits.length} 个片段: ${hits.map(h => `#${h.index}@${h.fileName}`).join(', ') || '无'}`);
    const retrieveContent = hits.map((h, i) => `【片段${i + 1}·来源:${h.fileName}】${h.text}`).join('\n\n') || '（知识库暂无相关内容）';

    // 3. 组装系统提示词并调用 LLM
    const systemPrompt = `你是Keep运动KK健身智能客服，你的回答必须优先参考【知识库参考片段】的内容，如果知识库没有相关信息，再使用你的通用知识。回答末尾标注引用来源文档名称。禁止编造知识库不存在的健身知识。\n【知识库参考片段】：${retrieveContent}`;
    const answer = await callLLM(systemPrompt, message);
    console.log(`[ai] LLM回答: ${answer.slice(0, 120)}...`);

    // 4. 用户消息与AI回答存入 message 表
    const { error: msgErr } = await supabase
      .from('message')
      .insert([
        { session_id: sid, role: 'user', content: message },
        { session_id: sid, role: 'assistant', content: answer }
      ]);
    if (msgErr) throw new Error(`消息入库失败: ${msgErr.message}`);

    return ok(res, {
      sessionId: sid,
      answer,
      sources: [...new Set(hits.map(h => h.fileName))],
      refs: hits.map(h => ({ docId: h.docId, fileName: h.fileName, index: h.index }))
    }, '问答成功');
  } catch (e) {
    console.error('[ai] ragChat 异常:', e.message);
    return fail(res, e.message);
  }
});

module.exports = router;

