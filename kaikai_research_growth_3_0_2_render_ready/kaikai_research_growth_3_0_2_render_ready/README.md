# 开开的科研成长计划 3.0.1

这是一个可部署的科研成长 Web App 工程包。

## 3.0 新增能力

- 本地可用：无服务器也能打开前端使用。
- 云端同步：运行后端后，可通过用户名 + PIN 同步数据。
- AI 复盘：配置 `OPENAI_API_KEY` 后，后端可生成 AI 复盘和润色周报。
- PWA：支持浏览器添加到主屏幕，接近 App 使用体验。
- 导出：支持导出 Markdown 成长档案。

## 文件结构

```text
kaikai_research_growth_3_0/
├─ public/
│  ├─ index.html
│  ├─ styles.css
│  ├─ app.js
│  ├─ manifest.json
│  └─ service-worker.js
├─ server.js
├─ package.json
├─ .env.example
├─ DEPLOY.md
└─ README.md
```

## 本地运行

```bash
npm install
cp .env.example .env
npm start
```

然后打开：

```text
http://localhost:3000
```

## 云端同步使用方法

1. 部署后端。
2. 打开网页。
3. 进入“设置同步”。
4. 填写后端 API 地址、用户名、PIN。
5. 点击“保存并登录”。
6. 用“推送到云端 / 从云端拉取 / 立即同步”进行同步。

## 重要说明

当前是原型级同步方案，用户名 + PIN 适合个人试用。正式产品建议接入 Supabase Auth、微信登录或其他成熟认证系统。


## 3.0.1 更新

- 新增“测试连接”按钮。
- 拉取失败时给出更具体的网络/地址/PIN错误提示。
