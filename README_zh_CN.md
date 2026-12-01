# pi-soul

一个 [pi](https://github.com/earendil-works/pi) 扩展,让你用自己的文字(即它的"灵魂")**只替换**智能体系统提示词中的**角色段落**,而 pi 在其后构建的所有内容(Available tools 列表、Guidelines、pi 文档路径、项目上下文和技能)都完全保持 pi 生成时的原样。

## 它改变了什么

pi 的默认系统提示词以一段固定的段落开头:

> You are an expert coding assistant operating inside pi, a coding agent harness. You help users by reading files, executing commands, editing code, and writing new files.

pi-soul **只把这段开头段落**替换为你的 `soul.md` 渲染后的内容。提示词的其余部分逐字节保留。

实现方式是挂接 pi 的 `before_agent_start` 事件,该事件会把完整组装好的提示词字符串交给扩展。pi-soul 替换 `Available tools:` 标记之前的文本,然后返回结果。由于每一轮都会重新应用这个覆盖,对 `soul.md` 的修改会在你的下一条消息中生效——无需重启。

## 安装

任选一种:

- **全局(所有项目):** 把这个文件夹复制或符号链接到你的 pi 扩展目录:
  ```sh
  ln -s "$(pwd)" ~/.pi/agent/extensions/pi-soul
  ```
- **项目本地:** 放在 `<project>/.pi/extensions/pi-soul/` 下(项目被信任后才会加载)。
- **`settings.json`:** 在 `"extensions"` 下添加路径。
- **快速测试(无需安装):** `pi -e ./index.ts`

然后创建你的模板(见下文)。如果你想在开发时进行类型检查(`npx tsc --noEmit`),请运行 `npm install`;运行扩展本身并不需要它——pi 会直接加载 TypeScript。

## `soul.md` 模板

pi-soul 按以下顺序查找模板(第一个匹配的生效,每一轮都会重新读取):

1. `<cwd>/.pi/soul.md` —— 项目本地,**仅在项目被信任时才会采用**
2. `~/.pi/agent/soul.md` —— 全局(如果设置了 `PI_CODING_AGENT_DIR`,则遵循该设置)

如果两者都不存在,pi-soul 什么也不做,保留 pi 的默认角色。把 [`soul.example.md`](./soul.example.md) 复制到上述任一路径即可开始。

### 变量

在模板中的任何位置使用 `{{name}}`。变量值来自 pi 构建提示词时所用的同一份数据。未知的名称保持原样不变。

| 变量 | 值 |
| --- | --- |
| `{{readmePath}}` | pi 的 README 的绝对路径 |
| `{{docsPath}}` | pi 的文档目录的绝对路径 |
| `{{examplesPath}}` | pi 的示例目录的绝对路径 |
| `{{cwd}}` | 当前工作目录 |
| `{{date}}` | 当前日期,格式为 `YYYY-MM-DD` |
| `{{tools}}` | 以逗号分隔的已启用工具列表 |
| `{{guidelines}}` | 已启用的指导原则条目(每行一条) |

## `/soul` 命令

在 pi 会话中运行 `/soul`,可以查看当前生效的是哪个模板(及其路径)以及它当前生成的确切角色文本;如果使用的是默认角色,则会显示相应提示。

## pi-soul 何时不介入(无操作)

- 找不到 `soul.md` 模板,或模板渲染结果为空。
- 已启用完整的自定义提示词(`SYSTEM.md` 或 `--system-prompt`)——pi-soul 不会改动你已经整体替换过的提示词。
- 组装好的提示词中缺少预期的 `Available tools:` 标记。
- 无法读取模板文件——智能体本轮会以 pi 的默认角色继续进行,而不会失败。
