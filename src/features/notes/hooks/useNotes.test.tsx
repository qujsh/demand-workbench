import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';
import { expect, it, vi } from 'vitest';
import * as api from '../api/noteApi';
import { useNotes } from './useNotes';

vi.mock(import('../api/noteApi'), async (importOriginal) => ({
  ...(await importOriginal()),
  getTagMergeTask: vi.fn(async () => ({ task: null })),
  getNoteReviews: vi.fn(async () => []),
  getTags: vi.fn(async () => ({
    tags: [],
    paths: [],
    archivedPaths: [],
    archiveRoots: [],
    orderVersion: 0,
    recordCount: 0,
  })),
  listNotes: vi.fn(async () => ({ items: [], matchedCount: 0, hasMore: false, nextCursor: null })),
  getPeriods: vi.fn(async () => ({ years: [] })),
  setTagArchived: vi.fn(async () => ({ archived: true })),
  unarchiveNote: vi.fn(async () => ({ recordNo: 'record-1' })),
}));

it('归档写入完成后即结束等待，只在后台刷新受影响的查询', async () => {
  const client = new QueryClient();
  let finishRefresh!: () => void;
  const pendingRefresh = new Promise<void>((resolve) => {
    finishRefresh = resolve;
  });
  const invalidate = vi.spyOn(client, 'invalidateQueries').mockReturnValue(pendingRefresh);
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result, unmount } = renderHook(
    () =>
      useNotes({
        status: 'SAVED',
        tagNo: '',
        archiveScope: 'active',
        keyword: '',
        visibility: '',
        period: '',
      }),
    { wrapper },
  );
  const archive = { tagPath: '项目/笔记', archived: true };
  try {
    await act(async () => {
      await expect(result.current.archiveTag.mutateAsync(archive)).resolves.toEqual({
        archived: true,
      });
    });
    expect(api.setTagArchived).toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalledTimes(2);
    expect(invalidate.mock.calls[0]?.[0]).toEqual({ queryKey: ['notes', 'tags'] });
    const predicate = invalidate.mock.calls[1]?.[0]?.predicate;
    const refreshed = client
      .getQueryCache()
      .getAll()
      .filter((query) => predicate?.(query))
      .map(({ queryKey }) => queryKey[1]);
    expect(refreshed).toEqual(['records', 'periods']);
  } finally {
    finishRefresh();
    unmount();
    client.clear();
  }
});
