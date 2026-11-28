// ============================================================
// Keep运动KK教练 RAG知识库 - 后端入口
// 读取 .env 环境变量，初始化 Supabase 客户端，托管前端静态页面
// ============================================================

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const app = express();

// ---------- 环境变量 ----------
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const PORT = process.env.SERVER_PORT || 8605;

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

// ---------- 静态托管根目录前端页面（index.html 等） ----------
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
