import { useCallback, useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from '../api/noteApi';
import type { NoteRecord } from '../noteModels';

const catalogKey = ['notes', 'tags', 'catalog'];
const catalogOptions = {
  queryKey: catalogKey,
  queryFn: ({ signal }: { signal: AbortSignal }) => api.getTags(signal, 'catalog'),
};

export function useNoteTagCatalog(enabled: boolean) {
  return useQuery({ ...catalogOptions, enabled });
}

export function useNoteEditorTags(enabled: boolean) {
  return useQuery({
    queryKey: ['notes', 'tags', 'editor'],
    queryFn: ({ signal }) => api.getTags(signal),
    enabled,
    select: ({ tags, archiveRoots }) => {
      const roots = new Set(archiveRoots.map((name) => name.normalize('NFC').toLowerCase()));
      return tags
        .map(({ name }) => name)
        .filter((name) => {
          const parts = name.normalize('NFC').toLowerCase().split('/');
          return !parts.some((_, index) => roots.has(parts.slice(0, index + 1).join('/')));
        });
    },
  });
}

function archivePathOptions(tagPath: string) {
  return {
    queryKey: ['notes', 'tags', 'archive-path', tagPath],
    queryFn: ({ signal }: { signal: AbortSignal }) => api.getArchiveTags({ tagPath }, '', signal),
    staleTime: 30_000,
  };
}

export function useArchiveTagPath(tagPath: string) {
  return useQuery({ ...archivePathOptions(tagPath), enabled: Boolean(tagPath) });
}

export function useArchiveTagKeyword(value: string) {
  const [keyword, setKeyword] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setKeyword(value.trim().replace(/^#+/, '')), 250);
    return () => window.clearTimeout(timer);
  }, [value]);
  return value.trim().replace(/^#+/, '') ? keyword : '';
}

export function useArchiveTags(filters: api.ArchiveTagFilter, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['notes', 'tags', 'archive-page', filters],
    enabled,
    initialPageParam: '',
    queryFn: ({ pageParam, signal }) => api.getArchiveTags(filters, pageParam, signal),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}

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
  const changeVisibility = useMutation({
    mutationFn: api.changeNoteVisibility,
    onSettled: invalidate,
  });
  const tags = useQuery({
    queryKey: ['notes', 'tags'],
    queryFn: ({ signal }) => api.getTags(signal, 'active'),
  });
  const resolveArchivePath = (tagPath: string) => client.fetchQuery(archivePathOptions(tagPath));
  const records = useInfiniteQuery({
    queryKey: ['notes', 'records', filters],
    maxPages: 5,
    initialPageParam: { cursor: '', direction: 'older' },
    queryFn: ({ pageParam, signal }) =>
      api.listNotes(filters, pageParam.cursor, signal, pageParam.direction),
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
        | { kind: 'order'; names: string[]; scoped?: boolean },
    ) => {
      const current =
        action.kind === 'delete' && action.expectedOrderVersion === undefined
          ? await client.fetchQuery(catalogOptions)
          : await client.ensureQueryData(catalogOptions);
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
      const reordered = action.names.values();
      const visible = new Set(action.names);
      const order = action.scoped
        ? current.tags.map(({ name }) =>
            visible.has(name) ? (reordered.next().value ?? name) : name,
          )
        : action.names;
      return api.reorderTags(order.map(no), current.orderVersion);
    },
    onMutate: async (action) => {
      await client.cancelQueries({ queryKey: catalogKey });
      const previous = client.getQueryData<api.NoteTagsResult>(catalogKey);
      if (action.kind === 'order' && !action.scoped && previous)
        client.setQueryData(catalogKey, {
          ...previous,
          tags: action.names.flatMap((name) => previous.tags.filter((tag) => tag.name === name)),
        });
      return { previous };
    },
    onError: (_error, _action, context) => {
      if (context?.previous) client.setQueryData(catalogKey, context.previous);
    },
    onSettled: invalidate,
  });
  return {
    records,
    tags,
    resolveArchivePath,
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
    changeVisibility,
  };
}
