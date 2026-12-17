import { useCallback, useEffect, useRef } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from '../api/noteApi';
import type { NoteRecord } from '../noteModels';

/** 服务端数据只保留在Query缓存；编辑器维护独立本地草稿。 */
export function useNotes(filters: api.NoteFilters) {
  const client = useQueryClient();
  const invalidate = useCallback(() => client.invalidateQueries({ queryKey: ['notes'] }), [client]);
  const mergeTask = useQuery({
    queryKey: ['notes', 'tag-merge-task'],
    queryFn: ({ signal }) => api.getTagMergeTask(signal),
    refetchInterval: (query) => {
      const status = query.state.data?.task?.status;
      return status && !['COMPLETED', 'FAILED'].includes(status) ? 1000 : false;
    },
    refetchIntervalInBackground: false,
  });
  const previousMerge = useRef<string | undefined>(undefined);
  useEffect(() => {
    const task = mergeTask.data?.task;
    if (previousMerge.current && task?.status === 'COMPLETED') void invalidate();
    previousMerge.current =
      task && !['COMPLETED', 'FAILED'].includes(task.status) ? task.taskNo : undefined;
  }, [mergeTask.data?.task, invalidate]);
  const retryMerge = useMutation({
    mutationFn: api.retryTagMergeTask,
    onSuccess: (task) => client.setQueryData(['notes', 'tag-merge-task'], { task }),
    onSettled: invalidate,
  });
  const reviews = useQuery({
    queryKey: ['notes', 'reviews'],
    refetchOnWindowFocus: true,
    queryFn: ({ signal }) => api.getNoteReviews(signal),
    refetchInterval: (query) =>
      query.state.data?.some((item) => ['queued', 'running'].includes(item.status)) ? 1500 : false,
    refetchIntervalInBackground: false,
  });
  const reviewFingerprint = reviews.data
    ?.map((item) => `${item.taskNo}:${item.status}:${item.completedCount}`)
    .join('|');
  const previousReview = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (previousReview.current !== undefined && previousReview.current !== reviewFingerprint) {
      void client.invalidateQueries({ queryKey: ['notes', 'records'] });
    }
    previousReview.current = reviewFingerprint;
  }, [client, reviewFingerprint]);
  const retryReview = useMutation({
    mutationFn: api.retryNoteReview,
    onSuccess: invalidate,
  });
  const tags = useQuery({
    queryKey: ['notes', 'tags'],
    queryFn: ({ signal }) => api.getTags(signal),
  });
  const selectedTag =
    filters.archiveScope !== 'archived'
      ? tags.data?.tags.find((tag) => tag.name === filters.tagPath)
      : undefined;
  const resolvedFilters = {
    ...filters,
    tagNo: selectedTag?.tagNo ?? filters.tagNo,
    tagPath: selectedTag ? '' : filters.tagPath,
  };
  const records = useInfiniteQuery({
    queryKey: ['notes', 'records', resolvedFilters],
    enabled: filters.archiveScope === 'archived' || !filters.tagPath || tags.isSuccess,
    maxPages: 5,
    initialPageParam: { cursor: '', direction: 'older' },
    queryFn: ({ pageParam, signal }) =>
      api.listNotes(resolvedFilters, pageParam.cursor, signal, pageParam.direction),
    getNextPageParam: (last) =>
      last.nextCursor ? { cursor: last.nextCursor, direction: 'older' } : undefined,
    getPreviousPageParam: (first) =>
      first.previousCursor ? { cursor: first.previousCursor, direction: 'newer' } : undefined,
  });
  const periodFilters = {
    status: filters.status,
    archiveScope: filters.archiveScope,
    tagPath: filters.archiveScope ? filters.tagPath : undefined,
  };
  const periods = useQuery({
    queryKey: ['notes', 'periods', periodFilters],
    queryFn: ({ signal }) => api.getPeriods(periodFilters, signal),
  });
  const refreshArchive = () => {
    void client.invalidateQueries({ queryKey: ['notes', 'tags'] });
    void client.invalidateQueries({
      predicate: ({ queryKey: [feature, resource, filters] }) =>
        feature === 'notes' &&
        (resource === 'records' || resource === 'periods') &&
        typeof filters === 'object' &&
        filters !== null &&
        'archiveScope' in filters &&
        Boolean(filters.archiveScope),
    });
  };
  const archiveTag = useMutation({ mutationFn: api.setTagArchived, onSettled: refreshArchive });
  const unarchiveNote = useMutation({ mutationFn: api.unarchiveNote, onSettled: refreshArchive });
  const save = useMutation({
    mutationFn: api.saveNote,
    onSuccess: invalidate,
    onError: invalidate,
  });
  const emptyTrash = useMutation({ mutationFn: api.emptyTrash, onSettled: invalidate });
  const purge = useMutation({ mutationFn: api.purgeNote, onSettled: invalidate });
  const change = useMutation({
    mutationFn: ({ record, restore }: { record: NoteRecord; restore: boolean }) =>
      api.changeRecord(record, restore),
    onSettled: invalidate,
  });
  const tagWrite = useMutation({
    mutationFn: async (
      action:
        | { kind: 'add'; name: string }
        | {
            kind: 'delete';
            name: string;
            expectedRecordCount?: number;
            expectedOrderVersion?: number;
          }
        | { kind: 'merge'; source: string; target: string }
        | { kind: 'order'; names: string[] },
    ) => {
      const current = client.getQueryData<api.NoteTagsResult>(['notes', 'tags']);
      if (!current) throw new Error('标签尚未加载，请稍后重试');
      const no = (name: string) => {
        const tag = current.tags.find((item) => item.name === name);
        if (!tag) throw new Error('标签已变化，请刷新后再试');
        return tag.tagNo;
      };
      if (action.kind === 'merge') {
        const task = await api.mergeTags(
          no(action.source),
          no(action.target),
          current.orderVersion,
        );
        client.setQueryData(['notes', 'tag-merge-task'], { task });
        return task;
      }
      if (action.kind === 'add') return api.addTag(action.name, current.orderVersion);
      if (action.kind === 'delete')
        return api.deleteTag(
          no(action.name),
          action.expectedOrderVersion ?? current.orderVersion,
          action.expectedRecordCount,
        );
      return api.reorderTags(action.names.map(no), current.orderVersion);
    },
    onMutate: async (action) => {
      await client.cancelQueries({ queryKey: ['notes', 'tags'] });
      const previous = client.getQueryData<api.NoteTagsResult>(['notes', 'tags']);
      if (action.kind === 'order' && previous)
        client.setQueryData(['notes', 'tags'], {
          ...previous,
          tags: action.names.flatMap((name) => previous.tags.filter((tag) => tag.name === name)),
        });
      return { previous };
    },
    onError: (_error, _action, context) => {
      if (context?.previous) client.setQueryData(['notes', 'tags'], context.previous);
    },
    onSettled: invalidate,
  });
  return {
    records,
    tags,
    periods,
    save,
    change,
    purge,
    emptyTrash,
    tagWrite,
    archiveTag,
    unarchiveNote,
    mergeTask,
    retryMerge,
    reviews,
    retryReview,
  };
}
