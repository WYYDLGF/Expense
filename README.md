# 个人记账 (my-expense-app)

一个本地运行的个人记账系统，数据完全保存在浏览器 `localStorage` 中，不上传任何服务器。

## ✨ 特性

- 💰 收入 / 支出记录，支持分类、备注、自定义日期
- 🏷️ 默认 13 个分类，支持新增 / 编辑 / 删除自定义分类
- 📊 月度统计、趋势图、分类饼图、分类排行
- 🎯 月度总预算 + 分类预算，超支高亮提示
- 🌓 浅色 / 深色 / 跟随系统三档主题
- 💾 一键导出 / 导入 JSON 备份
- 📱 移动端优先，响应式设计

## 🛠️ 技术栈

- **React 18** + **Vite 5**
- **Tailwind CSS 3**（深色模式 `class` 策略）
- **Zustand**（带 `persist` 中间件持久化到 `localStorage`）
- **React Router 6**
- **Recharts** 图表
- **dayjs** + **nanoid** + **lucide-react** + **react-hook-form**

## 🚀 快速开始

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 构建生产版本
npm run build

# 预览构建结果
npm run preview
```

启动后浏览器打开 <http://localhost:5173>。

## 📁 目录结构

```
src/
├── main.jsx              # 入口
├── App.jsx               # 路由
├── index.css             # 全局样式
├── routes/               # 页面
│   ├── Dashboard.jsx
│   ├── AddRecord.jsx
│   ├── Records.jsx
│   ├── Stats.jsx
│   └── Settings.jsx
├── components/
│   ├── layout/           # 顶部导航 / 底部 Tab
│   ├── ui/               # 通用组件 (Button/Card/Modal/...)
│   ├── transaction/      # 交易相关
│   ├── category/         # 分类选择与管理
│   ├── budget/           # 预算面板
│   └── charts/           # 图表
├── store/                # Zustand 状态
├── hooks/                # 自定义 Hook
├── lib/                  # 工具 (format/date/id/storage/...)
├── constants/            # 默认分类、配色
└── ...
```

## 💾 数据存储

所有数据以 JSON 形式保存在 `localStorage` 的以下 key 中：

- `expense-app:transactions`
- `expense-app:categories`
- `expense-app:budgets`
- `expense-app:settings`
- `expense-app:backups`（每月自动快照，保留最近 6 个月，可在「设置 → 每月自动备份」中恢复 / 下载 / 删除）

建议在「设置 → 数据管理」中定期导出备份。

## 🌓 深色模式

主题支持三档：浅色 / 深色 / 跟随系统。状态持久化在 `localStorage` 中，刷新后保持。

## 📝 许可

MIT
