import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { McpConnectionGuide } from './McpConnectionGuide';
afterEach(() => vi.unstubAllGlobals());
it('服务端诊断立即清除输入且不回显密钥', async () => {
  const token = 'dw_sk_transient';
  const fetch = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        success: true,
        msg: {
          keyNo: 'KEY-test',
          scopes: ['notes:create'],
          tools: ['create_note'],
          requestNo: 'CALL-test',
        },
      }),
    ),
  );
  vi.stubGlobal('fetch', fetch);
  render(<McpConnectionGuide />);
  expect(screen.getByText(/^curl .*待输入DEMAND_WORKBENCH_API_KEY/)).toBeTruthy();
  const input = screen.getByLabelText('待诊断密钥') as HTMLInputElement;
  fireEvent.change(input, { target: { value: token } });
  fireEvent.click(screen.getByRole('button', { name: '验证密钥' }));
  expect(input.value).toBe('');
  await waitFor(() => expect(screen.getByText(/服务端验证通过/)).toBeTruthy());
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ secret: token });
  expect(document.body.textContent).not.toContain(token);
});
