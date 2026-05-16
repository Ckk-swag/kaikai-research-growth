import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import OpenAI from "openai";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const APP_SECRET = process.env.APP_SECRET || "dev-secret-change-me";
const DATA_DIR = path.join(process.cwd(), "data");
const PUBLIC_DIR = path.join(process.cwd(), "public");

app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.static(PUBLIC_DIR));

async function ensureDataDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

function safeUser(username) {
  const name = String(username || "").trim().toLowerCase();
  if (!/^[a-z0-9_-]{2,32}$/.test(name)) {
    throw new Error("用户名只能包含小写字母、数字、下划线或短横线，长度 2-32。");
  }
  return name;
}

function hashPin(username, pin) {
  return crypto.createHash("sha256").update(`${username}:${pin}:${APP_SECRET}`).digest("hex");
}

function userFile(username) {
  return path.join(DATA_DIR, `${username}.json`);
}

async function readUser(username) {
  const file = userFile(username);
  try {
    return JSON.parse(await fs.readFile(file, "utf-8"));
  } catch {
    return null;
  }
}

async function writeUser(username, data) {
  await ensureDataDir();
  await fs.writeFile(userFile(username), JSON.stringify(data, null, 2), "utf-8");
}

async function requireAuth(req, res, next) {
  try {
    const username = safeUser(req.headers["x-user"]);
    const pin = String(req.headers["x-pin"] || "");
    const user = await readUser(username);
    if (!user || user.pinHash !== hashPin(username, pin)) {
      return res.status(401).json({ error: "用户名或 PIN 不正确。" });
    }
    req.user = { username, data: user };
    next();
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

app.get("/api/health", (req, res) => {
  res.json({ ok: true, app: "kaikai-research-growth-3.0" });
});

app.post("/api/login", async (req, res) => {
  try {
    const username = safeUser(req.body.username);
    const pin = String(req.body.pin || "");
    if (pin.length < 4) return res.status(400).json({ error: "PIN 至少 4 位。" });

    const existing = await readUser(username);
    if (!existing) {
      const data = { username, pinHash: hashPin(username, pin), state: { tasks: [], daily: {}, archive: {} }, createdAt: new Date().toISOString() };
      await writeUser(username, data);
      return res.json({ ok: true, created: true });
    }

    if (existing.pinHash !== hashPin(username, pin)) {
      return res.status(401).json({ error: "PIN 不正确。" });
    }

    res.json({ ok: true, created: false });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/state", requireAuth, async (req, res) => {
  res.json({ ok: true, state: req.user.data.state || { tasks: [], daily: {}, archive: {} } });
});

app.put("/api/state", requireAuth, async (req, res) => {
  const state = req.body.state;
  if (!state || typeof state !== "object") return res.status(400).json({ error: "state 格式不正确。" });
  const updated = { ...req.user.data, state, updatedAt: new Date().toISOString() };
  await writeUser(req.user.username, updated);
  res.json({ ok: true });
});

function fallbackReview(state, date) {
  const tasks = state.tasks || [];
  const daily = (state.daily || {})[date] || {};
  const done = tasks.filter(t => t.completedDate === date);
  const left = tasks.filter(t => !t.done && (t.createdDate === date || t.priority === "today"));
  return `【${date} 开开的科研成长复盘】

一、今日主线
${daily.focus || "未填写。"}

二、今日状态
精力：${daily.energy || "中"}
状态：${daily.mood || "稳定"}

三、今日完成
${done.length ? done.map((t, i) => `${i + 1}. ${t.text}（${t.type}）`).join("\n") : "暂无完成任务。"}

四、仍需推进
${left.length ? left.map((t, i) => `${i + 1}. ${t.text}`).join("\n") : "今日主线已基本清空。"}

五、明日建议
优先选择一个最影响进度的卡点，拆成 15 分钟可启动动作。科研不是暴冲，是稳定续航。`;
}

app.post("/api/ai/review", requireAuth, async (req, res) => {
  const { state, date } = req.body;
  if (!process.env.OPENAI_API_KEY) {
    return res.json({ ok: true, mode: "fallback", text: fallbackReview(state, date) });
  }

  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const prompt = `你是一个温柔但不糊弄人的博士生科研成长教练。请基于以下 JSON，为用户生成中文晚间科研复盘。
要求：结构清晰、具体、不空泛；包含今日完成、卡点、明日建议；语气鼓励但实话实说；不要超过900字。
日期：${date}
数据：${JSON.stringify(state).slice(0, 12000)}`;

    const completion = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.7
    });

    res.json({ ok: true, mode: "ai", text: completion.choices[0].message.content });
  } catch (err) {
    res.json({ ok: true, mode: "fallback", text: fallbackReview(state, date), warning: err.message });
  }
});

app.post("/api/ai/polish", requireAuth, async (req, res) => {
  const text = String(req.body.text || "");
  if (!text) return res.status(400).json({ error: "缺少 text。" });

  if (!process.env.OPENAI_API_KEY) {
    return res.json({ ok: true, mode: "fallback", text });
  }

  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const completion = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      messages: [{
        role: "user",
        content: `请把下面这份科研周报/月报润色得更适合发给导师或用于组会汇报。要求：简洁、具体、有条理，不要夸大。\n\n${text}`
      }],
      temperature: 0.5
    });
    res.json({ ok: true, mode: "ai", text: completion.choices[0].message.content });
  } catch (err) {
    res.json({ ok: true, mode: "fallback", text, warning: err.message });
  }
});

app.get("*", (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

ensureDataDir().then(() => {
  app.listen(PORT, () => console.log(`Kaikai Research Growth 3.0 running on http://localhost:${PORT}`));
});
