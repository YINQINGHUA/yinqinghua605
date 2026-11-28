// ============================================================
// Keep运动KK教练 RAG知识库 - 后端入口
// 读取 .env 环境变量，初始化 Supabase 客户端，托管前端静态页面
// ============================================================

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

// Node 20 等无原生 WebSocket 的环境：用 ws 包兜底（supabase realtime 需要）
if (typeof global.WebSocket === 'undefined') {
  global.WebSocket = require('ws');
}

const app = express();

// ---------- 环境变量 ----------
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
// 云端部署注入 PORT，本地使用 .env 的 SERVER_PORT
const PORT = process.env.PORT || process.env.SERVER_PORT || 8605;

// ---------- 初始化 Supabase 客户端（密钥全部来自 .env，禁止硬编码） ----------
let supabase = null;
const isHttpUrl = SUPABASE_URL && /^https?:\/\//i.test(SUPABASE_URL.trim());
if (isHttpUrl && SUPABASE_SERVICE_ROLE_KEY && !SUPABASE_SERVICE_ROLE_KEY.includes('替换成')) {
  try {
    supabase = createClient(SUPABASE_URL.trim(), SUPABASE_SERVICE_ROLE_KEY.trim());
  } catch (e) {
    console.warn('⚠️ Supabase 客户端初始化失败:', e.message);
  }
} else {
  console.warn('⚠️ SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY 尚未配置有效值，请先在 backend/.env 中替换');
}

// ---------- 中间件 ----------
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ---------- 静态托管前端页面 ----------
// 本地：托管项目根目录（backend 上一级）；云端部署：托管 backend 目录下的 public/
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(path.join(__dirname, '..')));

// ---------- 挂载路由 ----------
app.use('/api/ai', require('./routes/ai'));

// ---------- 全局异常捕获 ----------
app.use((err, req, res, next) => {
  console.error('❌ 服务器异常:', err.message);
  res.status(500).json({ code: 500, msg: '服务器内部错误', error: err.message });
});

// ---------- 启动服务 ----------
app.listen(PORT, () => {
  console.log(`KK-RAG后端已启动，端口：${PORT}，使用Supabase云端数据库`);
});
