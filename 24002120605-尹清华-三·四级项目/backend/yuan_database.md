# 数据库设计文档

> 备注：本项目使用 Supabase 云端 Postgres（project_ref=szwrnexdnnhzjpdjqplz），**无本地 MySQL**。以下 SQL 均为 Postgres 语法。

## 1. 建表 SQL（Postgres）

```sql
-- 1. 知识库文档表
CREATE TABLE IF NOT EXISTS knowledge_doc (
  id BIGSERIAL PRIMARY KEY,
  file_name TEXT,
  file_type TEXT,
  parse_status INTEGER DEFAULT 0,
  file_path TEXT,
  upload_time TIMESTAMPTZ DEFAULT NOW()
);

-- 2. 会话表
CREATE TABLE IF NOT EXISTS session (
  id BIGSERIAL PRIMARY KEY,
  session_name TEXT,
  create_time TIMESTAMPTZ DEFAULT NOW()
);

-- 3. 消息表（session_id 关联 session.id）
CREATE TABLE IF NOT EXISTS message (
  id BIGSERIAL PRIMARY KEY,
  session_id BIGINT REFERENCES session(id) ON DELETE CASCADE,
  role TEXT,
  content TEXT,
  create_time TIMESTAMPTZ DEFAULT NOW()
);
```

## 2. 插入示例数据

```sql
-- 知识库文档测试数据（健身语料）
INSERT INTO knowledge_doc (file_name, file_type, parse_status, file_path) VALUES
('增肌训练完全指南.pdf', 'pdf', 2, '/upload/增肌训练完全指南.pdf'),
('减脂饮食规划手册.pdf', 'pdf', 2, '/upload/减脂饮食规划手册.pdf'),
('力量训练动作库.pdf', 'pdf', 2, '/upload/力量训练动作库.pdf'),
('跑步入门到进阶.txt', 'txt', 2, '/upload/跑步入门到进阶.txt'),
('运动损伤预防与康复.txt', 'txt', 2, '/upload/运动损伤预防与康复.txt'),
('HIIT高强度间歇训练解析.pdf', 'pdf', 1, '/upload/HIIT高强度间歇训练解析.pdf'),
('瑜伽拉伸与柔韧性训练.txt', 'txt', 0, '/upload/瑜伽拉伸与柔韧性训练.txt'),
('蛋白质补充与营养搭配.pdf', 'pdf', 2, '/upload/蛋白质补充与营养搭配.pdf'),
('健身房新手四周计划.pdf', 'pdf', 2, '/upload/健身房新手四周计划.pdf');

-- 会话测试数据
INSERT INTO session (session_name) VALUES
('增肌训练计划咨询'),
('减脂饮食搭配求助'),
('深蹲动作纠正'),
('跑步膝盖疼怎么办'),
('新手一周练几次'),
('练后吃什么补剂'),
('HIIT和慢跑哪个减脂快'),
('卧推胸肌发力技巧'),
('运动后拉伸方案');

-- 消息测试数据（通过 session_name 关联，不硬编码自增 id）
INSERT INTO message (session_id, role, content)
SELECT s.id, m.role, m.content
FROM (VALUES
  ('增肌训练计划咨询', 'user', '我体重70公斤，想三个月增肌5公斤，每周应该练几次？'),
  ('增肌训练计划咨询', 'assistant', '建议每周练4~5次，采用上下肢分化训练，每次60~75分钟，配合每公斤体重1.6~2克蛋白质摄入，热量盈余300~500大卡。'),
  ('减脂饮食搭配求助', 'user', '减脂期主食应该怎么吃？米饭还是粗粮？'),
  ('减脂饮食搭配求助', 'assistant', '建议把一半精米白面换成糙米、燕麦等粗粮，控制每餐主食约一个拳头大小，多吃蔬菜和优质蛋白，整体热量缺口300~500大卡即可。'),
  ('深蹲动作纠正', 'user', '我深蹲时膝盖总是内扣，怎么纠正？'),
  ('深蹲动作纠正', 'assistant', '膝盖内扣多与臀中肌无力有关，可以先做弹力带深蹲和蚌式开合激活臀中肌，同时降低重量，注意力放在膝盖对准脚尖方向。'),
  ('跑步膝盖疼怎么办', 'user', '每次跑5公里膝盖外侧就疼，是姿势问题吗？'),
  ('跑步膝盖疼怎么办', 'assistant', '可能是髂胫束摩擦综合征，建议减小步幅提高步频、加强臀腿力量训练，跑前充分热身，疼痛持续请暂停跑步并就医检查。'),
  ('新手一周练几次', 'user', '刚办健身卡，一周去几次比较合适？'),
  ('新手一周练几次', 'assistant', '新手建议每周3~4次，每次45~60分钟，优先全身性复合动作，给身体48小时恢复时间，避免连续两天练同一肌群。'),
  ('练后吃什么补剂', 'user', '训练后一定要喝蛋白粉吗？'),
  ('练后吃什么补剂', 'assistant', '不是必须，如果日常饮食蛋白质够了可以不喝。训练后30~60分钟内补充20~40克蛋白质加适量碳水即可，鸡蛋、牛奶也是好选择。'),
  ('HIIT和慢跑哪个减脂快', 'user', '同样30分钟，HIIT和匀速慢跑哪个消耗更大？'),
  ('HIIT和慢跑哪个减脂快', 'assistant', 'HIIT单位时间消耗更高且有后燃效应，但对心肺要求也更高；建议体能好选HIIT，体重基数大或新手从慢跑开始更安全。'),
  ('卧推胸肌发力技巧', 'user', '卧推时总觉得手臂酸而不是胸酸，怎么办？'),
  ('卧推胸肌发力技巧', 'assistant', '注意肩胛骨后缩下沉、挺胸夹背，杠铃下放时主动外旋手臂，放慢离心速度做2~3秒，用轻重量找胸肌发力感。'),
  ('运动后拉伸方案', 'user', '练完腿第二天特别酸，拉伸能缓解吗？'),
  ('运动后拉伸方案', 'assistant', '静态拉伸每个部位保持30秒，重点拉伸股四头肌、腘绳肌和小腿，配合泡沫轴放松和充足睡眠，DOMS一般2~3天自然缓解。')
) AS m(session_name, role, content)
JOIN session s ON s.session_name = m.session_name;
```

## 3. 字段说明

- `knowledge_doc.parse_status`：整数状态码，`0`=待解析，`1`=解析中，`2`=解析完成，`3`=解析失败
- `message.role`：`user`（用户提问）/ `assistant`（KK教练回答）
- 所有主键 `id` 使用 Postgres 的 `BIGSERIAL` 自增（MySQL 语法为 `AUTO_INCREMENT`，本项目不使用）
