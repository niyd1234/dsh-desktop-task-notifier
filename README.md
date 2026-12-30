# 任务完成提醒 · dsh-desktop-task-notifier

一个 Windows 上的 DSH 插件：当你在别的窗口里工作、而 DSH 里的任务刚好结束、失败，或者停下来等待你确认/回答时，在屏幕右下角弹出一张精致的桌面提示卡。提示音默认打开，也可以在配置里关掉。

![提示卡预览](assets/preview.png)

![等待确认的提示卡](assets/preview-attention.png)

## 功能

- **自绘提示卡**：右下角浮出一张深色玻璃质感的卡片，带状态徽标、会话标题、操作提示和自动关闭的倒计时条；完成为蓝青渐变，失败为橙红渐变，等待确认/回答为琥珀橙渐变。
- **待确认提醒**：任务停下来请求工具批准、向你提问或等待计划审查时，也会弹出提示卡；同一项等待只提醒一次，等待被处理后再出现的新请求会重新提醒。
- **只提醒你发起的主任务完成**：DSH 内部的子代理完成时不会单独弹窗，避免主任务还没结束就提前提醒。但子代理停下来向你请求确认时也会提醒，不会漏掉需要你处理的事。
- **更可靠的点击跳转**：点击提示卡会把 DSH 切回前台并打开对应会话；即使卡片刚出现、链接还没准备好就立刻点击，也会通过点击结果查询兜底完成跳转并自动去重。
- **不打扰**：DSH 窗口在前台时不会弹出；启用插件时已经结束的历史任务不会补发；完成/失败提示卡约 9 秒后自动收起，确认/回答提示卡约 12 秒后收起。
- **声音提示**：默认打开，任务完成、失败或需要你确认/回答时，提示卡出现即播放 Windows 系统提示音；关闭后提示卡仍会弹出，但保持静音。
- **自动回退**：如果本机的桌面提示卡无法启动，会自动回退到 Windows 系统通知，不会漏掉提醒。

## 提示卡类型

| 触发情况 | 提示卡样式 |
| --- | --- |
| 任务完成 | 蓝青色渐变、勾号，标题为「会话标题」任务已完成 |
| 任务失败 | 橙红色渐变、叉号，标题为「会话标题」任务失败 |
| 等待工具批准 | 琥珀色渐变、感叹号，标题为「会话标题」等待你的确认 |
| 任务向你提问 / 等待计划审查 | 琥珀色渐变、感叹号，标题为「会话标题」需要你的回复 |
| 其他需要你操作的状态 | 琥珀色渐变、感叹号，标题为「会话标题」需要你处理 |

确认类提醒针对「新的等待请求」触发，不要求任务已经结束。你正看着 DSH 时不会弹；之后切到别的窗口时，尚未处理的等待请求才会弹出一次确认提示。点击任意提示卡都会打开对应会话。

## 安装

在 DSH 的 **插件市场** 中搜索「任务完成提醒」或 `dsh-desktop-task-notifier` 安装，然后在 **插件** 页面启用即可生效，不需要打开额外页面。

也可以从本仓库的 GitHub Release 下载最新的 `.tgz` 包，再通过 DSH 插件管理器添加。

安装后：

- 停用或移除本插件即可关闭提醒；重新启用会重新生效。
- 在 **插件 → 任务完成提醒 → 配置** 里切换「声音提示」开关。默认打开，修改立即保存，下次任务结束时生效。
- 声音偏好保存在当前 DSH 界面的本地存储里，重启 DSH 后仍保留；清除应用数据后会恢复为默认打开。

## 边界

- 需要 DSH **0.4.0-rc.2 或更新版本**（`engines.dsh: ^0.4.0-rc.2`）。仍在使用旧版 DSH 0.3.x 的话，请继续用插件的 v1.3.0。
- 需要 Windows 桌面端和系统自带的 Windows PowerShell；其他平台不支持自绘提示卡。
- DSH 需要保持运行。窗口最小化到托盘时提示卡仍会出现在桌面上；完全退出 DSH 后收不到。
- 自绘提示卡出现在主屏幕右下角；独占全屏的游戏或应用可能盖住它。
- 提示音使用系统提示音，受系统音量、输出设备以及静音状态影响。
- 回退用的 Windows 系统通知可能被专注助手、勿扰模式或全局通知设置拦截；自绘提示卡不受 Windows 通知开关影响。

## 看不到提示卡时

1. 先确认 DSH 插件页里的「任务完成提醒」处于启用状态，并且任务是从“运行中”变为“已结束”。启用插件之前已经结束的任务不会补发。
2. 如果只看到普通的 Windows 通知横幅，说明自绘提示卡暂时无法启动，插件已自动回退。可以重启 DSH 后再试；若系统开着请勿打扰，回退通知可能被收进通知中心而不显示横幅。
3. 没有声音时，在 **插件 → 任务完成提醒 → 配置** 里确认「声音提示」是打开的，并检查系统音量、输出设备和静音状态。
4. 提示卡约 9 秒（确认/回答类约 12 秒）后自动关闭；点击卡片右侧的箭头或卡片正文即可回到对应会话。
5. 如果确认类提醒没有出现，请确认 DSH 当前不在前台，并确认出现的是新的等待请求；同一个等待请求不会重复提醒。点击提示卡后窗口应该很快恢复并切到对应会话。

## 实现

- `client.js`：监听 DSH 的会话状态，在运行中的主任务结束（含失败）时发起完成提醒，并监听 `pendingInteraction` 为新的确认/回答请求发起确认提醒；处理点击后打开会话、声音偏好与原生通知回退。
- `index.js`：向 DSH 注册本机桥接接口，把提示请求交给 PowerShell/WPF 提示卡进程，通过 SSE 推送卡片点击事件，同时提供按提示卡 ID 查询点击结果的兜底接口。同一提示卡只处理一次点击。
- `overlay.ps1`：绘制并显示 Windows 右下角的提示卡，区分完成、失败和等待确认三种视觉状态；点击后使用窗口枚举和前台切换 API（失败时才回退到 WScript.AppActivate）恢复并激活 DSH，同时播报 `TNT_CLICK` 给桥接层。

没有运行时 npm 依赖，也无需构建步骤；安装包已经是可分发的成品。

## English

**dsh-desktop-task-notifier** shows a custom always-on-top card in the bottom-right corner of the primary Windows display when a DSH task finishes, fails, or pauses for your confirmation/answer while the DSH window is not focused. It shows the session title, distinguishes success, failure and attention states, plays the Windows system sound by default (configurable), opens the matching session reliably when clicked (including a click immediately after the card appears), and falls back to a native Windows notification if the card helper cannot start. Requires the Windows desktop app with Windows PowerShell. No runtime npm dependencies and no build step.
