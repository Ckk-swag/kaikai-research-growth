# 部署说明

## 推荐路线 A：Render 部署 Node/Express

Render 支持部署 Node Express 应用，可以从 Git 仓库创建 Web Service。

基本步骤：

1. 把本文件夹上传到 GitHub 仓库。
2. 在 Render 里创建 Web Service。
3. 连接该 GitHub 仓库。
4. Build Command 填：
   ```bash
   npm install
   ```
5. Start Command 填：
   ```bash
   npm start
   ```
6. 添加环境变量：
   - `APP_SECRET`
   - `OPENAI_API_KEY`，可选
   - `OPENAI_MODEL`，可选
7. 部署完成后，用生成的域名作为前端“后端 API 地址”。

## 推荐路线 B：Vercel

Vercel 支持部署 Express 项目，但更适合 serverless/前端项目。若用 Vercel，建议后续把后端改为 `/api` serverless functions。

## 数据持久化提醒

当前后端使用服务器本地 JSON 文件存储数据。部分云平台的文件系统可能不是永久可靠存储。长期正式使用建议升级为：

- Supabase Postgres
- Neon Postgres
- MongoDB Atlas
- Firebase / Firestore

## AI 功能

不配置 `OPENAI_API_KEY` 也能运行，只是 AI 复盘会退回到本地模板。
