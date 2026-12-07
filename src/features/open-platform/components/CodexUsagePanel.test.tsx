import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CodexUsagePanel } from './CodexUsagePanel';
afterEach(cleanup);
it('频率与内容独立组合，只生成指令，不自动调用保存接口', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  try {
    render(<CodexUsagePanel />);
    expect(screen.getByRole('link', { name: '查看 Codex 笔记' }).getAttribute('href')).toBe(
      '/notes?tag=Codex',
    );
    fireEvent.click(screen.getByText('每轮保存'));
    fireEvent.click(screen.getByText('日志原文'));
    fireEvent.click(screen.getByRole('button', { name: '复制保存指令' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText.mock.calls[0][0]).toContain('当前会话');
    expect(writeText.mock.calls[0][0]).not.toContain('各项目');
    fireEvent.click(screen.getByText('按需保存'));
    expect(screen.getByText(/在这里填写日志正文/)).toBeTruthy();
    fireEvent.click(screen.getByText('完整问答'));
    expect(screen.getByText(/保存本轮问题、完整回复/)).toBeTruthy();
  } finally {
    if (original) Object.defineProperty(navigator, 'clipboard', original);
    else Reflect.deleteProperty(navigator, 'clipboard');
  }
});
