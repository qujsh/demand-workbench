import { useNoteDetailNavigation } from './hooks/useNoteDetailNavigation';
import { useNoteTimeline } from './hooks/useNoteTimeline';
import { usePermissions } from '../account/hooks/usePermissions';
import { NotePublishPreview } from './NotePublishPreview';
import { NoteReviewStatus } from './NoteReviewStatus';
import { NoteRecordContent } from './NoteRecordContent';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert,
  App,
  Button,
  DatePicker,
  Drawer,
  Popover,
  Empty,
  Input,
  Segmented,
  Select,
  Tag,
} from 'antd';
import {
  CalendarDays,
  Check,
  Hash,
  PanelsTopLeft,
  PencilLine,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import dayjs from 'dayjs';
import { type NoteRecord } from './noteModels';
import {
  useArchiveTagKeyword,
  useArchiveTagPath,
  useArchiveTags,
  useNotes,
  useNoteTagCatalog,
  useNoteEditorTags,
} from './hooks/useNotes';
import { useNoteEditingSession } from './hooks/useNoteEditingSession';
import { NoteEditor } from './NoteEditor';
import { NoteTagAdd } from './NoteTagAdd';
import { NoteTagMergeProgress } from './NoteTagMergeProgress';
import { NoteTagMerge } from './NoteTagMerge';
import { NoteTagSorter } from './NoteTagSorter';
import { NoteTagTree } from './NoteTagTree';
import { NoteArchiveTagTree } from './NoteArchiveTagTree';
import { NoteEmptyTrashModal } from './NoteEmptyTrashModal';
import { NotePurgeModal } from './NotePurgeModal';
import { NoteTagDeleteModal } from './NoteTagDeleteModal';
import { NoteFloating } from './NoteFloating';
import { useFloatingRecords } from './hooks/useFloatingRecords';
import './notes.css';

const noteViews = { 全部笔记: '', 草稿: 'drafts', 归档: 'archive', 回收站: 'trash' } as const;
type NoteView = keyof typeof noteViews;
const tagKey = (name: string) => name.normalize('NFC').toLowerCase();

export default function NotePage() {
  const { message, modal } = App.useApp();
  const access = usePermissions();
  const [locateTag, setLocateTag] = useState<{ name: string } | null>(null);
  const [period, setPeriod] = useState('');
  const [anchorDate, setAnchorDate] = useState('');
  const [navigationYear, setNavigationYear] = useState(dayjs().format('YYYY'));
  const [browseDate, setBrowseDate] = useState('');
  const [openFloats, setOpenFloats] = useState<string[]>([]);
  const floating = useFloatingRecords();
  const [keyword, setKeyword] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const filter =
    (Object.keys(noteViews) as NoteView[]).find(
      (view) => noteViews[view] === searchParams.get('view'),
    ) ?? '全部笔记';
  const isArchive = filter === '归档';
  const tag = searchParams.get('tag') ?? '';
  const selectView = useCallback(
    (value: NoteView, path: string) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (noteViews[value]) next.set('view', noteViews[value]);
          else next.delete('view');
          if (path) next.set('tag', path);
          else next.delete('tag');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );
  const setTag = useCallback((path: string) => selectView(filter, path), [filter, selectView]);
  function setFilter(value: NoteView) {
    if (value !== filter) {
      setPeriod('');
      setAnchorDate('');
      selectView(value, value === '归档' || isArchive ? '' : tag);
    }
  }
  const [visibility, setVisibility] = useState('all');
  const [tagManager, setTagManager] = useState(false);
  const [archiveManagerSearch, setArchiveManagerSearch] = useState('');
  const [mobileTags, setMobileTags] = useState(false);
  const [emptyingTrash, setEmptyingTrash] = useState(false);
  const [purgingRecord, setPurgingRecord] = useState<NoteRecord | null>(null);
  const [deletingTag, setDeletingTag] = useState<{ name: string; tagNo: string } | null>(null);
  const [mergingTags, setMergingTags] = useState(false);
  const [mergeSelection, setMergeSelection] = useState<string[]>([]);
  const [addedTag, setAddedTag] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedKeyword(keyword), 250);
    return () => window.clearTimeout(timer);
  }, [keyword]);
  const status = filter === '草稿' ? 'DRAFT' : filter === '回收站' ? 'TRASH' : 'SAVED';
  const data = useNotes({
    status,
    keyword: debouncedKeyword,
    tagNo: '',
    tagPath: tag,
    archiveScope: status === 'SAVED' ? (isArchive ? 'archived' : 'active') : undefined,
    visibility: visibility === 'all' ? '' : visibility.toUpperCase(),
    period,
    anchorDate,
  });
  const records = data.records.data?.pages.flatMap((page) => page.items) ?? [];
  const total = data.records.data?.pages[0]?.matchedCount ?? 0;
  const periods = (data.periods.data?.years ?? []).map(({ year, months }) => ({
    label: `${year} 年`,
    options: [
      { value: year, label: `${year} 年 · 全年` },
      ...months.map((month) => ({ value: month, label: dayjs(month).format('YYYY 年 M 月') })),
    ],
  }));
  const reportError = (error: unknown) => {
    void message.error(error instanceof Error ? error.message : '操作失败，请重试');
  };
  const resetSearch = () => {
    setKeyword('');
    setPeriod('');
    setAnchorDate('');
    setVisibility('all');
  };
  const clearFilters = () => {
    setTag('');
    resetSearch();
  };
  const {
    editor,
    setEditor,
    detail,
    setDetail,
    incomingReferences,
    setIncomingReferences,
    startNewRecord,
    openRecord,
    attachReferences,
    save,
    remove,
  } = useNoteEditingSession(data, access.can, reportError, (record) => {
    selectView(record.draft ? '草稿' : '全部笔记', '');
    resetSearch();
  });
  const catalog = useNoteTagCatalog(tagManager && !isArchive);
  const editorTags = useNoteEditorTags(Boolean(editor));
  const tags = catalog.data?.tags.map((item) => item.name) ?? [];
  const archiveKeyword = useArchiveTagKeyword(archiveManagerSearch);
  const archiveManager = useArchiveTags(
    { keyword: archiveKeyword, registeredOnly: 'true' },
    tagManager && isArchive,
  );
  const archiveManagementTags = archiveManager.data?.pages.flatMap(({ items }) => items) ?? [];
  const archivePath = useArchiveTagPath(isArchive ? tag : '');
  const archiveTrail = archivePath.data?.items ?? [];
  const detailNavigation = useNoteDetailNavigation(
    detail,
    records,
    data.records,
    setDetail,
    reportError,
  );
  const mergeTask = data.mergeTask.data?.task;
  const tagsLocked = Boolean(mergeTask && mergeTask.status !== 'COMPLETED');
  const observedMerge = useRef<string | null>(null);
  useEffect(() => {
    if (mergeTask && mergeTask.status !== 'COMPLETED') observedMerge.current = mergeTask.taskNo;
    if (mergeTask?.status === 'COMPLETED' && observedMerge.current === mergeTask.taskNo) {
      observedMerge.current = null;
      if (tag === mergeTask.sourceName) setTag(mergeTask.targetName);
      message.success(`已将 #${mergeTask.sourceName} 合并到 #${mergeTask.targetName}`);
    }
  }, [mergeTask, tag, message, setTag]);
  const writeTag = async (action: Parameters<typeof data.tagWrite.mutateAsync>[0]) => {
    try {
      await data.tagWrite.mutateAsync(action);
    } catch (error) {
      reportError(error);
      throw error;
    }
  };
  const hasFilters = Boolean(tag || keyword || period || visibility !== 'all');
  const openFloat = (id: string) =>
    setOpenFloats((ids) =>
      ids.includes(id) ? [...ids.filter((value) => value !== id), id] : [...ids, id],
    );
  const addFloating = async (record: NoteRecord) => {
    try {
      await floating.write.mutateAsync({ id: record.id });
      openFloat(record.id);
    } catch (error) {
      reportError(error);
    }
  };
  const { loadDirection, resetScrollAnchor } = useNoteTimeline(
    records,
    data.records,
    setBrowseDate,
    reportError,
  );
  const locate = (date: string) => {
    resetScrollAnchor();
    setPeriod('');
    setAnchorDate(date);
    setBrowseDate(date);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const managementPaths = isArchive ? archiveManagementTags : (data.tags.data?.activePaths ?? []);
  const managementCounts = new Map(
    managementPaths.map(({ name, recordCount }) => [
      name.normalize('NFC').toLowerCase(),
      recordCount,
    ]),
  );
  const managementTags = isArchive
    ? archiveManagementTags.map(({ name }) => name)
    : tags.filter((name) => managementCounts.has(tagKey(name)));
  const counts = (name: string) => managementCounts.get(name.normalize('NFC').toLowerCase()) ?? 0;
  const selectedArchiveRoot = archiveTrail.find(({ key }) => key === tagKey(tag))?.rule;
  const archiveDisabled =
    !access.can('notes.edit') ||
    tagsLocked ||
    data.archiveTag.isPending ||
    data.unarchiveNote.isPending;
  async function updateTagArchive(path: string, archived: boolean) {
    await data.archiveTag.mutateAsync({ tagPath: path, archived });
    if (archived) {
      if (tag.normalize('NFC').toLowerCase() === path.normalize('NFC').toLowerCase()) {
        setTag('');
      }
      void message.success('标签已归档');
      return;
    }
    const remaining = tag ? await data.resolveArchivePath(tag).catch(() => undefined) : undefined;
    selectView('归档', remaining?.items.some(({ key }) => key === tagKey(tag)) ? tag : '');
    resetSearch();
    setMobileTags(false);
    void message.success('已取消归档');
  }
  function confirmTagUnarchive(path: string) {
    modal.confirm({
      title: '恢复整个标签分支？',
      content: `解除「${path}」的归档，恢复不再命中其他归档标签的笔记。`,
      okText: '取消归档',
      cancelText: '返回',
      onOk: async () => {
        try {
          await updateTagArchive(path, false);
        } catch (error) {
          reportError(error);
          throw error;
        }
      },
    });
  }
  function confirmNoteUnarchive(record: NoteRecord) {
    modal.confirm({
      title: '取消这条笔记的归档？',
      content: '这条笔记将带着原标签回到「全部笔记」。',
      okText: '取消归档',
      cancelText: '返回',
      onOk: async () => {
        try {
          await data.unarchiveNote.mutateAsync(record.id);
          void message.success('笔记已取消归档');
        } catch (error) {
          reportError(error);
          throw error;
        }
      },
    });
  }
  function selectTag(path: string) {
    setPeriod('');
    setAnchorDate('');
    setTag(path);
  }
  function selectRecordTag(path: string) {
    if (!isArchive) {
      selectTag(path);
      return;
    }
    void data
      .resolveArchivePath(path)
      .then(({ items }) => {
        setPeriod('');
        setAnchorDate('');
        selectView(items.some(({ key }) => key === tagKey(path)) ? '归档' : '全部笔记', path);
      })
      .catch(reportError);
  }
  const changeTagScope = (archived: boolean) => {
    if (archived !== isArchive) setFilter(archived ? '归档' : '全部笔记');
  };
  const renderTagTree = (onSelect = selectTag) =>
    isArchive ? (
      <NoteArchiveTagTree
        selected={tag}
        trail={archiveTrail}
        onScopeChange={changeTagScope}
        onSelect={onSelect}
      />
    ) : (
      <NoteTagTree
        paths={data.tags.data?.activePaths ?? []}
        selected={tag}
        onScopeChange={changeTagScope}
        onArchive={(path) => {
          void updateTagArchive(path, true).catch(reportError);
        }}
        archiveDisabled={archiveDisabled}
        onSelect={onSelect}
      />
    );
  const filtered = records;
  const emptyDescription = hasFilters
    ? '没有找到符合条件的记录'
    : isArchive
      ? '暂无归档笔记'
      : status === 'DRAFT'
        ? '暂无草稿'
        : status === 'TRASH'
          ? '回收站是空的'
          : '这里还没有记录';
  function confirmVisibility(
    record: NoteRecord,
    action: '公开提审' | '取消提审' | '不再公开',
  ) {
    const visibility = action === '公开提审' ? 'PUBLIC' : 'PRIVATE';
    const confirmation = {
      公开提审: '提交当前已保存的正式版本。审核通过后，读者可以在公开页面查看。',
      取消提审: '取消当前公开审核，笔记保持仅自己可见。',
      不再公开: '笔记将转为仅自己可见，并从公开列表下架。',
    };
    modal.confirm({
      title: `${action}？`,
      content: confirmation[action],
      okText: action,
      cancelText: '返回',
      onOk: async () => {
        try {
          await data.changeVisibility.mutateAsync({ record, visibility });
          void message.success(visibility === 'PUBLIC' ? '已提交公开审核' : '已设为仅自己可见');
        } catch (error) {
          reportError(error);
          throw error;
        }
      },
    });
  }
  const content = (record: NoteRecord, full = false) => (
    <NoteRecordContent
      record={record}
      full={full}
      retrying={data.retryReview.isPending}
      canRetry={access.can('notes.edit')}
      onChangeVisibility={access.can('notes.edit') ? confirmVisibility : undefined}
      visibilityChanging={data.changeVisibility.isPending}
      onOpen={(value) => {
        void openRecord(value);
      }}
      onTag={(name) => {
        selectRecordTag(name);
        setDetail(null);
      }}
      onRetry={(value) => {
        void data.retryReview.mutateAsync(value).catch(reportError);
      }}
    />
  );

  return (
    <main className="notes-page">
      <div className="topbar">
        <span className="crumb">工作空间</span>
        <span className="note-crumb-divider">/</span>
        <span>笔记管理</span>
        <span className="spacer" />
        <span className="note-demo-label">个人记录空间</span>
      </div>
      <div className="note-workspace">
        <header className="note-page-heading">
          <div>
            <h1>笔记管理</h1>
            <p>记录当下的想法，让每一段经历都有迹可循。</p>
          </div>
          <Button
            type="primary"
            disabled={!access.can('notes.create')}
            icon={<Plus size={16} />}
            onClick={() => {
              setIncomingReferences([]);
              startNewRecord();
            }}
          >
            新建笔记
          </Button>
        </header>
        <div className="note-layout">
          <section className="note-main">
            <button
              className="note-quick-entry"
              disabled={!access.can('notes.create')}
              onClick={() => {
                setIncomingReferences([]);
                startNewRecord();
              }}
            >
              <span className="note-write-icon">
                <PencilLine size={22} />
              </span>
              <span>
                <strong>今天，有什么值得记录的？</strong>
                <small>一个想法、一段经历，或是刚刚完成的小事……</small>
              </span>
            </button>
            <div className="note-list-toolbar">
              <Segmented<NoteView>
                styles={{ item: { margin: 0 } }}
                value={filter}
                options={Object.keys(noteViews) as NoteView[]}
                onChange={setFilter}
              />
              <div className="note-toolbar-right">
                <Input
                  aria-label="搜索笔记"
                  placeholder="搜索笔记"
                  prefix={<Search size={15} />}
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  allowClear
                />
                <Select
                  aria-label="筛选可见范围"
                  value={visibility}
                  onChange={setVisibility}
                  options={[
                    { value: 'all', label: '可见范围：全部' },
                    { value: 'private', label: '仅自己可见' },
                    { value: 'public', label: '公开笔记' },
                  ]}
                />
                <Button
                  className="note-mobile-tags"
                  aria-label="我的标签"
                  icon={<SlidersHorizontal size={16} />}
                  onClick={() => setMobileTags(true)}
                />
              </div>
            </div>
            <div className="note-time-navigation">
              <span>
                {status === 'DRAFT' ? '草稿更新时间' : status === 'TRASH' ? '移入时间' : '记录时间'}{' '}
                <small>
                  共 {total} 条{hasFilters ? '相关' : ''}记录
                </small>
              </span>
              <div className="note-time-actions">
                {status === 'TRASH' && (
                  <Button
                    danger
                    icon={<Trash2 size={14} />}
                    disabled={!access.can('notes.delete') || data.emptyTrash.isPending}
                    onClick={() => setEmptyingTrash(true)}
                  >
                    清空回收站
                  </Button>
                )}
                <Popover
                  trigger="click"
                  title="定位时间（可上下连续浏览）"
                  content={
                    <div className="note-locate-panel">
                      <Select
                        aria-label="定位年份"
                        value={navigationYear}
                        onChange={setNavigationYear}
                        options={[
                          ...new Set([
                            navigationYear,
                            ...(data.periods.data?.years ?? []).map((item) => item.year),
                          ]),
                        ]
                          .sort()
                          .reverse()
                          .map((year) => ({ value: year, label: `${year} 年` }))}
                      />
                      <div className="note-locate-months">
                        {Array.from({ length: 12 }, (_, index) => {
                          const month = `${navigationYear}-${String(index + 1).padStart(2, '0')}`;
                          const exists = data.periods.data?.years
                            .find((item) => item.year === navigationYear)
                            ?.months.includes(month);
                          return (
                            <Button
                              key={month}
                              disabled={!exists}
                              onClick={() => locate(`${month}-01`)}
                            >
                              {index + 1}月
                            </Button>
                          );
                        })}
                      </div>
                      <DatePicker
                        aria-label="定位具体日期"
                        placeholder="定位到某一天"
                        value={anchorDate ? dayjs(anchorDate) : null}
                        onChange={(value) => {
                          if (value) locate(value.format('YYYY-MM-DD'));
                          else setAnchorDate('');
                        }}
                      />
                      <Button type="link" onClick={() => locate(dayjs().format('YYYY-MM-DD'))}>
                        回到今天
                      </Button>
                    </div>
                  }
                >
                  <Button>定位时间</Button>
                </Popover>
                <Select
                  aria-label="记录年月"
                  value={period}
                  onChange={(value) => {
                    setAnchorDate('');
                    setPeriod(value);
                  }}
                  options={[{ value: '', label: '限定年月：不限' }, ...periods]}
                />
              </div>
            </div>
            {anchorDate && (
              <div className="note-browse-hint">
                已定位 {anchorDate} · 上滑查看更新记录，下滑查看更早记录
                {browseDate && <span>当前浏览：{browseDate}</span>}
                {(data.records.data?.pageParams[0] as { cursor?: string } | undefined)?.cursor ===
                  '' &&
                  data.records.data?.pages[0]?.exactDate === false && (
                    <small>当天没有记录，已展示附近日期。</small>
                  )}
                <Button
                  size="small"
                  type="link"
                  onClick={() => {
                    setAnchorDate('');
                    window.scrollTo({ top: 0 });
                  }}
                >
                  返回最新
                </Button>
              </div>
            )}
            {hasFilters && (
              <div className="note-filter-summary">
                <div>
                  {tag && (
                    <Tag
                      closable
                      onClose={() => {
                        setTag('');
                        setPeriod('');
                        setAnchorDate('');
                      }}
                    >
                      # {tag}
                    </Tag>
                  )}
                  {keyword && <span>搜索：{keyword}</span>}
                  {period && (
                    <span>
                      {period.length === 4 ? `${period} 年` : dayjs(period).format('YYYY 年 M 月')}
                    </span>
                  )}
                  {visibility !== 'all' && (
                    <span>{visibility === 'private' ? '仅自己可见' : '公开笔记'}</span>
                  )}
                  <span>已筛选 · 共 {total} 条相关记录</span>
                </div>
                <div>
                  {selectedArchiveRoot && (
                    <Button
                      size="small"
                      disabled={archiveDisabled}
                      onClick={() => confirmTagUnarchive(selectedArchiveRoot)}
                    >
                      取消归档
                    </Button>
                  )}
                  <Button type="link" size="small" onClick={clearFilters}>
                    清除筛选
                  </Button>
                </div>
              </div>
            )}
            <div className="note-timeline">
              {data.records.hasPreviousPage && (
                <Button
                  loading={data.records.isFetchingPreviousPage}
                  onClick={() => {
                    void loadDirection('newer');
                  }}
                >
                  加载更新的记录 ↑
                </Button>
              )}
              {data.records.isError && (
                <Alert
                  type="error"
                  showIcon
                  title="记录加载失败"
                  description={data.records.error.message}
                  action={
                    <Button
                      onClick={() => {
                        void data.records.refetch();
                      }}
                    >
                      重试
                    </Button>
                  }
                />
              )}
              {data.records.isLoading && <p role="status">正在加载记录…</p>}
              {!data.records.isLoading && !data.records.isError && filtered.length === 0 && (
                <Empty description={emptyDescription} image={Empty.PRESENTED_IMAGE_SIMPLE}>
                  {isArchive ? null : hasFilters ? (
                    <Button onClick={clearFilters}>清除筛选</Button>
                  ) : status === 'SAVED' && access.can('notes.create') ? (
                    <Button
                      onClick={() => {
                        setIncomingReferences([]);
                        startNewRecord();
                      }}
                    >
                      写下第一条记录
                    </Button>
                  ) : (
                    <span>
                      {status === 'DRAFT'
                        ? '保存为草稿的内容会显示在这里，方便下次继续编辑。'
                        : '移入回收站的记录会显示在这里，可随时恢复。'}
                    </span>
                  )}
                </Empty>
              )}
              {filtered.map((record, index) => {
                const month = dayjs(record.timelineDate ?? record.date).format('YYYY 年 M 月');
                return (
                  <div key={record.id}>
                    {(index === 0 ||
                      dayjs(filtered[index - 1].timelineDate ?? filtered[index - 1].date).format(
                        'YYYY-MM',
                      ) !== dayjs(record.timelineDate ?? record.date).format('YYYY-MM')) && (
                      <div className="note-month">
                        <span>{month}</span>
                        <span className="note-month-rule" />
                      </div>
                    )}
                    <article
                      className="note-record"
                      data-note-record={record.id}
                      data-note-date={dayjs(record.timelineDate ?? record.date).format(
                        'YYYY-MM-DD',
                      )}
                    >
                      <div className="note-date">
                        <strong>{dayjs(record.timelineDate ?? record.date).format('DD')}</strong>
                        <span>{dayjs(record.timelineDate ?? record.date).format('M月 · ddd')}</span>
                        <i />
                      </div>
                      <div
                        className="note-record-content"
                        onClick={(event) => {
                          if (
                            !(event.target instanceof Element) ||
                            event.target.closest('button,a,.ant-image,.note-record-bottom') ||
                            window.getSelection()?.toString()
                          )
                            return;
                          void openRecord(record);
                        }}
                      >
                        <header>
                          <span className="note-record-time">
                            {dayjs(record.timelineDate ?? record.date).format('HH:mm')}
                            {record.draft && ' · 草稿'}
                          </span>
                          <div className="note-record-actions" role="group" aria-label="记录操作">
                            {record.deleted ? (
                              <>
                                <Button
                                  type="text"
                                  size="small"
                                  disabled={!access.can('notes.delete')}
                                  icon={<Check size={14} />}
                                  onClick={() => {
                                    void data.change
                                      .mutateAsync({ record, restore: true })
                                      .catch(reportError);
                                  }}
                                >
                                  恢复记录
                                </Button>
                                <Button
                                  type="text"
                                  size="small"
                                  danger
                                  icon={<Trash2 size={14} />}
                                  disabled={!access.can('notes.delete')}
                                  onClick={() => setPurgingRecord(record)}
                                >
                                  彻底删除
                                </Button>
                              </>
                            ) : (
                              <>
                                {!isArchive && (
                                  <Button
                                    type="text"
                                    size="small"
                                    disabled={!access.can('notes.edit')}
                                    icon={<PencilLine size={14} />}
                                    onClick={() => {
                                      void openRecord(record, true);
                                    }}
                                  >
                                    编辑记录
                                  </Button>
                                )}
                                {!isArchive && !record.draft && (
                                  <Button
                                    type="text"
                                    size="small"
                                    icon={<PanelsTopLeft size={14} />}
                                    onClick={() => {
                                      void addFloating(record);
                                    }}
                                  >
                                    加入浮窗
                                  </Button>
                                )}
                                {isArchive && (
                                  <Button
                                    type="text"
                                    size="small"
                                    disabled={archiveDisabled}
                                    onClick={() => confirmNoteUnarchive(record)}
                                  >
                                    取消归档
                                  </Button>
                                )}
                                <Button
                                  type="text"
                                  size="small"
                                  danger
                                  disabled={!access.can('notes.delete')}
                                  icon={<Trash2 size={14} />}
                                  onClick={() => remove(record)}
                                >
                                  移入回收站
                                </Button>
                              </>
                            )}
                          </div>
                        </header>
                        {record.title && (
                          <button
                            className="note-record-title"
                            onClick={() => {
                              void openRecord(record);
                            }}
                          >
                            {record.title}
                          </button>
                        )}
                        <div>{content(record)}</div>
                      </div>
                    </article>
                  </div>
                );
              })}
            </div>
            {data.records.hasNextPage && (
              <Button
                loading={data.records.isFetchingNextPage}
                onClick={() => {
                  void loadDirection('older');
                }}
              >
                加载更多
              </Button>
            )}
            {filtered.length > 0 && (
              <div className="note-end">
                每一条记录，都是走过的痕迹。<span>共 {total} 条记录</span>
              </div>
            )}
          </section>
          <aside className="note-aside">
            <div className="note-aside-title">
              <h2>我的标签</h2>
              {tagsLocked && (
                <Button
                  type="link"
                  size="small"
                  disabled={!access.can('notes.edit')}
                  onClick={() => setTagManager(true)}
                >
                  {mergeTask?.status === 'FAILED'
                    ? '合并待重试'
                    : mergeTask?.status === 'QUEUED'
                      ? '合并排队中'
                      : `合并中 ${mergeTask?.progress}%`}
                </Button>
              )}
              <Button
                type="text"
                size="small"
                disabled={!access.can('notes.edit')}
                aria-label="打开标签管理"
                onClick={() => setTagManager(true)}
              >
                管理标签
              </Button>
            </div>
            <button
              className={`note-tag-row ${!isArchive && !tag ? 'selected' : ''}`}
              onClick={() => {
                setPeriod('');
                setAnchorDate('');
                selectView(isArchive ? '全部笔记' : filter, '');
              }}
            >
              <Hash size={16} />
              <span>全部笔记</span>
              <small>{data.tags.data?.activeRecordCount ?? data.tags.data?.recordCount ?? 0}</small>
            </button>
            {data.tags.isError && (
              <Alert
                type="error"
                title="标签加载失败"
                action={
                  <Button
                    onClick={() => {
                      void data.tags.refetch();
                    }}
                  >
                    重试
                  </Button>
                }
              />
            )}
            {renderTagTree()}
            <NoteFloating
              floating={floating}
              openIds={openFloats}
              onOpen={openFloat}
              onClose={(id) => setOpenFloats((ids) => ids.filter((value) => value !== id))}
              editing={Boolean(editor)}
              onReference={(refs, target) => {
                void attachReferences(refs, target);
              }}
              onError={reportError}
            />
            <div className="note-personal-note">
              <div className="note-personal-note-heading">
                <CalendarDays size={19} />
                <h3>给时间一点痕迹</h3>
              </div>
              <p>
                不必等到有了成果才记录。
                <br />
                每一个想法、每一次尝试，都值得留下。
              </p>
              <span>慢慢积累，自然生长。</span>
            </div>
          </aside>
        </div>
      </div>
      {editor && (
        <NoteEditor
          tagsLocked={tagsLocked}
          floating={floating}
          openFloatingIds={openFloats}
          key={editor === 'new' ? 'new' : editor.id}
          incomingReferences={incomingReferences}
          onOpenReference={openFloat}
          record={editor === 'new' ? undefined : editor}
          tags={editorTags.data ?? []}
          onClose={() => setEditor(null)}
          onSave={save}
        />
      )}
      {detail && (
        <NotePublishPreview
          record={detail}
          detail
          dedupeFooterTags={detail.tags.length > 0}
          navigation={detailNavigation}
          onClose={() => setDetail(null)}
          onOpenReference={openFloat}
          actions={
            !detail.deleted && (
              <Button
                disabled={!access.can('notes.edit')}
                icon={<PencilLine size={14} />}
                onClick={() => {
                  void openRecord(detail, true);
                  setDetail(null);
                }}
              >
                编辑
              </Button>
            )
          }
          status={
            <div className="note-record-bottom">
              <div className="note-record-tags">
                {detail.tags.map((name) => (
                  <button
                    key={name}
                    onClick={() => {
                      selectRecordTag(name);
                      setDetail(null);
                    }}
                  >
                    # {name}
                  </button>
                ))}
              </div>
              {!detail.draft && !detail.deleted && (
                <NoteReviewStatus
                  record={detail}
                  retrying={data.retryReview.isPending}
                  canRetry={access.can('notes.edit')}
                  onRetry={() => {
                    void data.retryReview.mutateAsync(detail).catch(reportError);
                  }}
                />
              )}
            </div>
          }
        />
      )}
      <Drawer
        title="我的标签"
        open={mobileTags}
        size={400}
        onClose={() => setMobileTags(false)}
        extra={
          <Button
            type="text"
            disabled={!access.can('notes.edit')}
            onClick={() => {
              setMobileTags(false);
              setTagManager(true);
            }}
          >
            管理标签
          </Button>
        }
      >
        {data.tags.isError && (
          <Alert
            type="error"
            title="标签加载失败"
            action={<Button onClick={() => void data.tags.refetch()}>重试</Button>}
          />
        )}
        {renderTagTree((path) => {
          selectTag(path);
          setMobileTags(false);
        })}
      </Drawer>
      <Drawer
        title="管理标签"
        open={tagManager}
        size={400}
        onClose={() => {
          if (!data.tagWrite.isPending) {
            setTagManager(false);
            setMergingTags(false);
            setMergeSelection([]);
            setArchiveManagerSearch('');
          }
        }}
      >
        {data.mergeTask.isPending ? (
          <p>正在检查标签任务…</p>
        ) : data.mergeTask.isError ? (
          <Alert
            type="error"
            title="标签任务状态加载失败"
            action={<Button onClick={() => void data.mergeTask.refetch()}>重试</Button>}
          />
        ) : tagsLocked && mergeTask ? (
          <NoteTagMergeProgress
            task={mergeTask}
            retrying={data.retryMerge.isPending}
            onRetry={() => data.retryMerge.mutate(mergeTask.taskNo, { onError: reportError })}
          />
        ) : (isArchive ? archiveManager : catalog).isError && !managementTags.length ? (
          <Alert
            type="error"
            title="标签加载失败"
            action={
              <Button onClick={() => void (isArchive ? archiveManager : catalog).refetch()}>
                重试
              </Button>
            }
          />
        ) : (
          <>
            <p className="note-tag-intro">
              {mergingTags ? '依次选择两个标签，先选的合并到后选的标签中' : '上下拖动标签调整顺序'}
            </p>
            <div
              aria-busy={data.tagWrite.isPending}
              style={data.tagWrite.isPending ? { pointerEvents: 'none', opacity: 0.6 } : undefined}
            >
              {isArchive && (
                <Input
                  className="note-tag-search"
                  placeholder="搜索归档标签"
                  aria-label="搜索待管理的归档标签"
                  allowClear
                  maxLength={92}
                  value={archiveManagerSearch}
                  onChange={(event) => setArchiveManagerSearch(event.target.value)}
                />
              )}
              {mergingTags ? (
                <NoteTagMerge
                  selection={mergeSelection}
                  pending={data.tagWrite.isPending}
                  onCancel={() => {
                    setMergingTags(false);
                    setMergeSelection([]);
                  }}
                  onMerge={async () => {
                    const [source, target] = mergeSelection;
                    if (!source || !target) return;
                    await writeTag({ kind: 'merge', source, target });
                    message.info('合并任务已提交，可关闭面板等待完成');
                    setMergingTags(false);
                    setMergeSelection([]);
                  }}
                />
              ) : (
                <NoteTagAdd
                  onStartMerge={() => {
                    setMergingTags(true);
                    setMergeSelection([]);
                  }}
                  tags={managementTags}
                  count={counts}
                  onLocate={(name) => setLocateTag({ name })}
                  onAdd={async (name) => {
                    if (data.tagWrite.isPending) return;
                    await writeTag({ kind: 'add', name });
                    setAddedTag(name);
                  }}
                />
              )}
              <NoteTagSorter
                selection={mergingTags ? mergeSelection : undefined}
                onSelect={(name, checked) =>
                  setMergeSelection((current) =>
                    checked
                      ? current.length < 2 && !current.includes(name)
                        ? [...current, name]
                        : current
                      : current.filter((value) => value !== name),
                  )
                }
                locateTag={locateTag}
                addedTag={addedTag}
                tags={managementTags}
                count={counts}
                onOrder={(names) => {
                  if (data.tagWrite.isPending) return;
                  void writeTag({ kind: 'order', names, scoped: true }).catch(() => undefined);
                }}
                onDelete={(name) => {
                  const current = (isArchive ? archiveManagementTags : catalog.data?.tags)?.find(
                    (item) => item.name === name,
                  );
                  if (current?.tagNo) setDeletingTag({ name, tagNo: current.tagNo });
                }}
              />
              {isArchive && archiveManager.hasNextPage && (
                <Button
                  type="link"
                  loading={archiveManager.isFetchingNextPage}
                  onClick={() => void archiveManager.fetchNextPage()}
                >
                  {archiveManager.isFetchNextPageError ? '重试加载' : '展开更多'}
                </Button>
              )}
              {!managementTags.length && (isArchive ? archiveManager : catalog).isPending && (
                <p role="status">正在加载标签…</p>
              )}
              {!managementTags.length && (isArchive ? archiveManager : catalog).isSuccess && (
                <p className="note-tag-empty-hint">{isArchive ? '暂无归档标签' : '暂无标签'}</p>
              )}
            </div>
          </>
        )}
      </Drawer>
      {emptyingTrash && (
        <NoteEmptyTrashModal
          pending={data.emptyTrash.isPending}
          onCancel={() => setEmptyingTrash(false)}
          onConfirm={async (fingerprint) => {
            try {
              const result = await data.emptyTrash.mutateAsync(fingerprint);
              setEmptyingTrash(false);
              void message.success(
                result.imageCleanupQueuedCount
                  ? `已清空 ${result.clearedRecordCount} 条笔记，文件图片正在清理`
                  : `已清空 ${result.clearedRecordCount} 条笔记`,
              );
            } catch (error) {
              reportError(error);
              throw error;
            }
          }}
        />
      )}
      {purgingRecord && (
        <NotePurgeModal
          record={purgingRecord}
          pending={data.purge.isPending}
          onCancel={() => setPurgingRecord(null)}
          onConfirm={async () => {
            try {
              const result = await data.purge.mutateAsync(purgingRecord);
              setOpenFloats((ids) => ids.filter((id) => id !== purgingRecord.id));
              setPurgingRecord(null);
              void message.success(
                result.imageCleanupQueuedCount
                  ? '笔记已彻底删除，文件图片正在清理'
                  : '笔记已彻底删除',
              );
            } catch (error) {
              reportError(error);
            }
          }}
        />
      )}
      {deletingTag && (
        <NoteTagDeleteModal
          tag={deletingTag}
          canDeleteRecords={access.can('notes.delete')}
          onCancel={() => setDeletingTag(null)}
          onDelete={async (impact) => {
            await writeTag({
              kind: 'delete',
              name: deletingTag.name,
              ...(impact
                ? {
                    expectedOrderVersion: impact.orderVersion,
                    expectedRecordCount: impact.affectedRecordCount,
                  }
                : {}),
            });
            if (tag === deletingTag.name || (impact && tag.startsWith(deletingTag.name + '/')))
              setTag('');
            setDeletingTag(null);
            void message.success(
              impact ? '标签已删除，相关笔记已移入回收站' : '标签已删除，笔记已保留',
            );
          }}
        />
      )}
    </main>
  );
}
