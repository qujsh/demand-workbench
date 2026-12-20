import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { NoteRecordContent } from './NoteRecordContent';
import type { NoteRecord } from './noteModels';

afterEach(cleanup);
it.each([
  ['private', undefined, '仅自己可见', '公开提审'],
  ['private', 'queued', '仅自己可见', '取消提审'],
  ['public', 'approved', '公开笔记', '不再公开'],
] as const)(
  'shows a separate visibility action for %s / %s',
  (visibility, reviewStatus, label, action) => {
    const record: NoteRecord = {
      id: 'record',
      title: '标题',
      body: '正文',
      date: '2026-11-08T10:00',
      images: [],
      tags: [],
      version: 1,
      visibility,
      review: reviewStatus && {
        taskNo: 'review',
        status: reviewStatus,
        completedCount: 0,
        totalCount: 1,
        message: '',
        policyVersion: 'v1',
      },
    };
    const onChangeVisibility = vi.fn();
    render(
      <NoteRecordContent
        record={record}
        retrying={false}
        canRetry
        onTag={vi.fn()}
        onRetry={vi.fn()}
        onOpen={vi.fn()}
        onChangeVisibility={onChangeVisibility}
      />,
    );
    expect(screen.getByText(label)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: action }));
    expect(onChangeVisibility).toHaveBeenCalledWith(record, action);
  },
);
it('preserves body, tag selection and review retry actions', () => {
  const onTag = vi.fn();
  const onRetry = vi.fn();
  const record: NoteRecord = {
    id: 'record',
    title: '标题',
    body: '原有正文',
    date: '2026-11-08T10:00',
    images: [],
    tags: ['思考'],
    visibility: 'private',
    review: {
      taskNo: 'review',
      status: 'failed',
      completedCount: 0,
      totalCount: 1,
      message: '失败',
      policyVersion: 'v1',
    },
  };
  render(
    <NoteRecordContent
      record={record}
      retrying={false}
      canRetry
      onTag={onTag}
      onRetry={onRetry}
      onOpen={vi.fn()}
    />,
  );
  expect(screen.getByText('原有正文')).toBeTruthy();
  fireEvent.click(screen.getByText('# 思考'));
  expect(onTag).toHaveBeenCalledWith('思考');
  fireEvent.click(screen.getByRole('button', { name: /重试/ }));
  expect(onRetry).toHaveBeenCalledWith(record);
});
