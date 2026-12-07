import { useState } from 'react';
import { Button, Segmented, Space, message } from 'antd';

export function CodexUsagePanel() {
  const [frequency, setFrequency] = useState('once');
  const [content, setContent] = useState('qa');
  const [messageApi, context] = message.useMessage();
  const prompt =
    content === 'qa'
      ? frequency === 'once'
        ? '使用 $demand-workbench-archive 保存本轮问题、完整回复和明确图片，Markdown 原样，私密保存。'
        : '我授权在各项目默认保存每轮问题、完整最终回复和明确图片。请使用 $demand-workbench-archive，保留现有全局指令并添加归档规则，新开聊天生效。'
      : frequency === 'once'
        ? '使用 $demand-workbench-archive 将本条消息作为日志保存，只保存我的原文和配图，不保存你的确认回复：\n[在这里填写日志正文]'
        : '接下来在当前会话中，我直接输入日志文案，请使用 $demand-workbench-archive 每次保存我的原文和配图，不保存你的确认回复。功能讨论和操作请求仍正常处理。';
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      void messageApi.success('已复制，请发给 Codex 执行');
    } catch {
      void messageApi.error('复制失败，请手动复制');
    }
  }
  return (
    <section className="codex-usage-panel" aria-label="保存指令">
      {context}
      <h3>开始记录</h3>
      <div className="codex-save-options">
        <div>
          <span>保存频率</span>
          <Segmented
            aria-label="保存频率"
            value={frequency}
            onChange={setFrequency}
            options={[
              { label: '按需保存', value: 'once' },
              { label: '每轮保存', value: 'always' },
            ]}
          />
        </div>
        <div>
          <span>记录内容</span>
          <Segmented
            aria-label="记录内容"
            value={content}
            onChange={setContent}
            options={[
              { label: '完整问答', value: 'qa' },
              { label: '日志原文', value: 'journal' },
            ]}
          />
        </div>
      </div>
      <div className="codex-prompt" aria-live="polite">
        <p>{prompt}</p>
      </div>
      <Space wrap>
        <Button type="primary" onClick={() => void copy()}>
          复制保存指令
        </Button>
        <Button href="/notes?tag=Codex">查看 Codex 笔记</Button>
      </Space>
      <p className="mcp-caption">
        此处只生成指令，发给 Codex 执行后生效，不会直接修改本机设置。日志的持续记录仅限当前会话。
      </p>
    </section>
  );
}
