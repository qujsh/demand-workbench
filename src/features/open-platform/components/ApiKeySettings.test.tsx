import { ConfigProvider } from 'antd';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ApiKeySettings } from './ApiKeySettings';

// 这些用例验证交互和明文生命周期，省去 JSDOM 中的 Ant Design 样式注入。
const testTheme = { zeroRuntime: true, token: { motion: false } };

const key = {
  keyNo: 'KEY-test',
  name: 'Codex',
  prefix: 'dw_sk_example',
  scopes: ['notes:read'],
  createdAt: '2026-11-06T00:00:00Z',
  expiresAt: '2027-01-01T00:00:00Z',
  revokedAt: null,
  lastUsedAt: null,
};
beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it('创建后仅在弹窗展示明文，关闭后移除，Query缓存不含完整密钥', async () => {
  const token = 'dw_sk_one_time_secret';
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((url: string) =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            msg: url.endsWith('/create') ? { key, secret: token } : [],
            errorCode: '',
            errorMsg: '',
          }),
          { status: 200 },
        ),
      ),
    ),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <ConfigProvider theme={testTheme}>
      <QueryClientProvider client={client}>
        <ApiKeySettings />
      </QueryClientProvider>
    </ConfigProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: '创建 API 密钥' }));
  const nameInput = await screen.findByLabelText('名称');
  const dialog = nameInput.closest('[role=dialog]') as HTMLElement;
  expect(within(dialog).getAllByRole('checkbox')).toHaveLength(4);
  for (const checkbox of within(dialog).getAllByRole('checkbox')) {
    expect((checkbox as HTMLInputElement).checked).toBe(true);
  }
  fireEvent.click(within(dialog).getByRole('checkbox', { name: '更新笔记' }));
  expect(
    (within(dialog).getByRole('checkbox', { name: '更新笔记' }) as HTMLInputElement).checked,
  ).toBe(false);
  fireEvent.change(within(dialog).getByLabelText('名称'), { target: { value: 'My Codex' } });
  fireEvent.click(within(dialog).getByRole('button', { name: '创建密钥' }));
  await screen.findByText(token);
  expect(
    JSON.stringify(
      client
        .getQueryCache()
        .getAll()
        .map((q) => q.state.data),
    ),
  ).not.toContain(token);
  fireEvent.click(screen.getByRole('button', { name: '我已保存，关闭' }));
  await waitFor(() => expect(screen.queryByText(token)).toBeNull());
});

it('永久密钥在列表简洁展示，编号和完整时间放入详情弹窗', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true, msg: [{ ...key, expiresAt: null }] })),
      ),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <ConfigProvider theme={testTheme}>
      <QueryClientProvider client={client}>
        <ApiKeySettings />
      </QueryClientProvider>
    </ConfigProvider>,
  );
  const keyTable = screen.getByRole('region', { name: '密钥管理' });
  expect(await within(keyTable).findByRole('button', { name: '详情' })).toBeTruthy();
  expect(screen.queryByText(key.keyNo)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '详情' }));
  const keyNumber = await screen.findByText(key.keyNo);
  const dialog = keyNumber.closest('[role=dialog]') as HTMLElement;
  expect(within(dialog).getByText(key.keyNo)).toBeTruthy();
  expect(within(dialog).getByText('永久有效')).toBeTruthy();
  expect(within(dialog).getByText('最近使用')).toBeTruthy();
});

it('没有附件上传权限时不能选择图片范围，具备上传和写入权限时可选择', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify({ success: true, msg: [] }))),
      ),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <ConfigProvider theme={testTheme}>
      <QueryClientProvider client={client}>
        <ApiKeySettings permissions={['notes.use', 'notes.create']} />
      </QueryClientProvider>
    </ConfigProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: '创建 API 密钥' }));
  const upload = await screen.findByRole('checkbox', { name: '上传笔记图片' });
  expect((upload as HTMLInputElement).disabled).toBe(true);
  expect((upload as HTMLInputElement).checked).toBe(false);
  expect((screen.getByRole('checkbox', { name: '创建笔记' }) as HTMLInputElement).checked).toBe(
    true,
  );
  expect((screen.getByRole('checkbox', { name: '更新笔记' }) as HTMLInputElement).checked).toBe(
    false,
  );
  view.rerender(
    <ConfigProvider theme={testTheme}>
      <QueryClientProvider client={client}>
        <ApiKeySettings permissions={['notes.use', 'notes.create', 'files.upload']} />
      </QueryClientProvider>
    </ConfigProvider>,
  );
  expect((upload as HTMLInputElement).disabled).toBe(false);
});
