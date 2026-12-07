import { NoteLocationPicker } from './NoteLocationPicker';
import type { NoteLocation } from './api/amapSdk';
import { publicNotePlaceName, withInferredNotePlaceName } from './noteLocationDisplay';
import { useNoteEditorLayout } from './hooks/useNoteEditorLayout';
import { useRef, useState, useEffect } from 'react';
import { App, Alert, Button, DatePicker, Image, Input, Modal, Switch, Spin } from 'antd';
import { CalendarDays, Plus, X, Hash, ExternalLink, Check, Move, MapPin } from 'lucide-react';
import dayjs from 'dayjs';
import { NoteRichEditor, type NoteRichEditorHandle } from './NoteRichEditor';
import { recordDocument, documentImages } from './noteRichTextModel';
import { uploadNoteImage } from './api/noteApi';
import type { useFloatingRecords } from './hooks/useFloatingRecords';
import { extractTags } from './noteTags';
import type { NoteRecord, NoteReference } from './noteModels';

interface Props {
  floating: ReturnType<typeof useFloatingRecords>;
  openFloatingIds: string[];
  incomingReferences?: NoteReference[];
  onOpenReference?: (id: string) => void;
  record?: NoteRecord;
  tags: string[];
  tagsLocked?: boolean;
  onClose: () => void;
  onSave: (record: NoteRecord) => Promise<void>;
}
export function NoteEditor({
  tagsLocked = false,
  floating,
  openFloatingIds,
  record,
  tags,
  onClose,
  onSave,
  incomingReferences = [],
  onOpenReference,
}: Props) {
  const { message, modal } = App.useApp();
  const [references, setReferences] = useState<NoteReference[]>(() =>
    (record?.referenceNos ?? []).map(
      (no) =>
        record?.references?.find((ref) => ref.recordNo === no) ?? {
          recordNo: no,
          title: '关联记录',
          occurredAt: null,
          unavailable: false,
        },
    ),
  );
  const consumedReferences = useRef(new Set<string>());
  useEffect(() => {
    const fresh = incomingReferences.filter(
      (ref) => ref.recordNo !== record?.id && !consumedReferences.current.has(ref.recordNo),
    );
    fresh.forEach((ref) => consumedReferences.current.add(ref.recordNo));
    if (fresh.length)
      setReferences((values) => [
        ...values,
        ...fresh.filter((ref) => !values.some((value) => value.recordNo === ref.recordNo)),
      ]);
  }, [incomingReferences, record?.id]);
  const [location, setLocation] = useState<NoteLocation | null>(() => {
    const saved = record?.location;
    if (!saved) return null;
    const resolved = withInferredNotePlaceName(saved);
    const canDefaultToName = !saved.showDistrict && record.visibility !== 'public';
    const showPlaceName =
      resolved !== saved && canDefaultToName ? true : (saved.showPlaceName ?? canDefaultToName);
    return {
      ...resolved,
      showDistrict: undefined,
      showPlaceName: showPlaceName && !!publicNotePlaceName(resolved),
    };
  });
  const [locationOpen, setLocationOpen] = useState(false);
  const publicCity = location?.city.trim() ?? '';
  const publicPlace = publicNotePlaceName(location);
  const showPlaceName = !!(location?.showPlaceName && publicPlace);
  const publicLabel =
    showPlaceName && publicPlace !== publicCity
      ? `${publicCity} · ${publicPlace}`
      : /^[\p{Script=Han}]{1,20}$/u.test(publicCity)
        ? publicCity
        : '';
  const [saving, setSaving] = useState(false);
  const creatingId = useRef(crypto.randomUUID());
  const imageNumbers = useRef(
    new Map((record?.images ?? []).map((src, index) => [src, record?.mediaNos?.[index] ?? ''])),
  );
  const {
    setDetached,
    expanded,
    setExpanded,
    detached,
    setLayoutNode,
    closeHidden,
    editorPosition,
    setEditorPosition,
    detachedWidth,
    editorDragRef,
    toggleDetached,
  } = useNoteEditorLayout();
  const [floatingSearch, setFloatingSearch] = useState('');
  const floatingItems = floating.query.data ?? [];
  const filteredFloating = floatingItems.filter((item) =>
    (item.title || '一条记录')
      .toLocaleLowerCase()
      .includes(floatingSearch.trim().toLocaleLowerCase()),
  );
  const fileInput = useRef<HTMLInputElement>(null);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [readingImages, setReadingImages] = useState(false);
  const uploadingImages = useRef(false);
  const [pendingImages, setPendingImages] = useState<File[]>([]);
  const [failedImages, setFailedImages] = useState<File[]>([]);
  const [title, setTitle] = useState(record?.title ?? '');
  const [initialDocument] = useState(() => {
    const doc = recordDocument(record?.body ?? '', record?.document);
    const existing = extractTags(record?.body ?? '').map((tag) => tag.toLocaleLowerCase());
    const missing = (record?.tags ?? []).filter(
      (tag) => !existing.includes(tag.toLocaleLowerCase()),
    );
    return missing.length
      ? {
          ...doc,
          content: [
            ...(doc.content ?? []),
            {
              type: 'paragraph',
              content: [{ type: 'text', text: missing.map((tag) => `#${tag}`).join(' ') }],
            },
          ],
        }
      : doc;
  });
  const richEditor = useRef<NoteRichEditorHandle>(null);
  const [initialDate] = useState(() => record?.date ?? dayjs().format('YYYY-MM-DDTHH:mm'));

  const [date, setDate] = useState(initialDate);
  const [visibility, setVisibility] = useState<'private' | 'public'>(
    record?.visibility ?? 'private',
  );
  const [initialImages] = useState(() => [
    ...new Set([...(record?.images ?? []), ...documentImages(record?.document)]),
  ]);
  const [images, setImages] = useState(initialImages);
  const [draggedImage, setDraggedImage] = useState<string | null>(null);
  const [imageDropTarget, setImageDropTarget] = useState<string | null>(null);
  const moveImage = (src: string, targetIndex: number) => {
    if (readingImages || saving) return;
    setImages((current) => {
      const from = current.indexOf(src);
      if (from < 0 || targetIndex < 0 || targetIndex >= current.length || from === targetIndex)
        return current;
      const next = [...current];
      next.splice(from, 1);
      next.splice(targetIndex, 0, src);
      return next;
    });
  };
  const changed =
    JSON.stringify(location) !== JSON.stringify(record?.location ?? null) ||
    references.map((ref) => ref.recordNo).join() !== (record?.referenceNos ?? []).join() ||
    images.join() !== initialImages.join() ||
    title !== (record?.title ?? '') ||
    date !== initialDate ||
    visibility !== (record?.visibility ?? 'private');
  const close = () => {
    if (saving || readingImages) return;
    const snapshot = richEditor.current?.getSnapshot();
    const serialize = (value: unknown) =>
      JSON.stringify(value, (_, item: unknown) =>
        Array.isArray(item) && item.length === 0 ? undefined : item,
      );
    const contentChanged = snapshot && serialize(snapshot.document) !== serialize(initialDocument);
    if (changed || contentChanged) {
      const confirm = modal.confirm({
        title: '离开前如何处理修改？',
        focusable: { trap: true, autoFocusButton: 'ok' },
        content: '当前内容尚未保存。你可以保存为草稿，或放弃本次修改后离开。',
        okText: '保存草稿',
        cancelText: '放弃修改',
        cancelButtonProps: { danger: true },
        maskClosable: true,
        okButtonProps: { disabled: readingImages },
        onOk: async () => {
          const result = await save(true);
          if (!result) throw new Error('草稿未保存');
        },
        footer: (_, { OkBtn }) => (
          <div
            style={{ display: 'inline-flex', gap: 8 }}
            onKeyDownCapture={(event) => {
              if (event.key !== 'Tab') return;
              const buttons = Array.from(
                event.currentTarget.querySelectorAll<HTMLButtonElement>(
                  'button:not(:disabled):not([aria-disabled="true"])',
                ),
              );
              if (!buttons.length) return;
              event.preventDefault();
              event.stopPropagation();
              const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
              const next = event.shiftKey
                ? index <= 0
                  ? buttons.length - 1
                  : index - 1
                : (index + 1) % buttons.length;
              buttons[next].focus();
            }}
          >
            <Button
              danger
              onClick={() => {
                confirm.destroy();
                onClose();
              }}
            >
              放弃修改
            </Button>
            <OkBtn />
          </div>
        ),
      });
    } else onClose();
  };
  const save = async (draft: boolean) => {
    if (saving || readingImages) return false;
    const snapshot = richEditor.current?.getSnapshot();
    if (!snapshot) return false;
    const { document, text: body } = snapshot;
    if (extractTags(body).length > 10) {
      void message.warning('每条记录最多添加 10 个标签');
      return false;
    }
    if (body.length > 20000) {
      void message.warning('正文不能超过 20,000 个字符');
      return false;
    }
    if (!draft && !body.trim() && !images.length && !references.length) {
      void message.warning('写下一点内容、添加图片，或引用已有记录');
      return false;
    }
    const commit = async () => {
      setSaving(true);
      try {
        await onSave({
          ...record,
          id: record?.id ?? creatingId.current,
          title: title.trim(),
          body,
          document,
          tags: extractTags(body),
          date,
          location,
          visibility,
          images,
          referenceNos: references.map((ref) => ref.recordNo),
          references,
          mediaNos: images.map((src) => imageNumbers.current.get(src) ?? ''),
          draft,
        });
        return true;
      } catch {
        return false;
      } finally {
        setSaving(false);
      }
    };
    if (!draft && visibility === 'public') {
      modal.confirm({
        title: '提交公开审核？',
        content: (
          <>
            <p>审核通过后自动公开。</p>
            {publicLabel && <p>公开地点为「{publicLabel}」。</p>}
          </>
        ),
        okText: '提交审核',
        cancelText: '取消',
        onOk: async () => {
          if (!(await commit())) throw new Error('保存失败');
        },
      });
      return false;
    }
    return commit();
  };
  const addImages = async (files: File[]) => {
    if (saving || uploadingImages.current) {
      void message.info('请等待当前上传或保存完成后再添加图片');
      return;
    }
    const remaining = 9 - images.length;
    if (remaining <= 0) {
      void message.warning('最多添加 9 张图片，请先移除部分图片');
      return;
    }
    const valid = files.filter(
      (file) =>
        ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) &&
        file.size > 0 &&
        file.size <= 10 * 1024 * 1024,
    );
    if (valid.length !== files.length) void message.warning('已跳过不支持或超过 10MB 的图片');
    if (valid.length > remaining)
      void message.warning(`最多添加 9 张图片，本次仅添加前 ${remaining} 张`);
    const selected = valid.slice(0, remaining);
    if (!selected.length) return;
    uploadingImages.current = true;
    setPendingImages(selected);
    setFailedImages((current) => current.filter((file) => !selected.includes(file)));
    setReadingImages(true);
    try {
      const results = await Promise.allSettled(selected.map((file) => uploadNoteImage(file)));
      const added = results.flatMap((result) => {
        if (result.status !== 'fulfilled') return [];
        imageNumbers.current.set(result.value.src, result.value.mediaNo);
        return [result.value.src];
      });
      setFailedImages((current) => [
        ...current,
        ...selected.filter((_, index) => results[index].status === 'rejected'),
      ]);
      const failed = results.find((result) => result.status === 'rejected');
      if (failed?.status === 'rejected')
        void message.error(
          failed.reason instanceof Error ? failed.reason.message : '部分图片上传失败，请重试',
        );
      setImages((current) => [...current, ...added].slice(0, 9));
    } finally {
      uploadingImages.current = false;
      setPendingImages([]);
      setReadingImages(false);
    }
  };
  const footer = (
    <footer className="note-editor-footer">
      <div className="note-editor-footer-settings" role="group" aria-label="可见范围设置">
        <Switch
          aria-label="公开笔记"
          checked={visibility === 'public'}
          disabled={saving}
          onChange={(checked) => setVisibility(checked ? 'public' : 'private')}
        />
        <span>{visibility === 'public' ? '公开笔记' : '仅自己可见'}</span>
      </div>
      <div className="note-editor-save-actions">
        {
          <Button disabled={readingImages || saving} onClick={() => save(true)}>
            保存草稿
          </Button>
        }
        <Button
          loading={saving}
          type="primary"
          disabled={readingImages || saving}
          onClick={() => save(false)}
        >
          {visibility === 'public' ? '提交审核' : '保存笔记'}
        </Button>
      </div>
    </footer>
  );
  return (
    <>
      {locationOpen && (
        <NoteLocationPicker
          value={location}
          onClose={() => setLocationOpen(false)}
          onSelect={(value) => {
            const resolved = withInferredNotePlaceName(value);
            setLocation({
              ...resolved,
              showDistrict: undefined,
              showPlaceName: value.showPlaceName ?? Boolean(publicNotePlaceName(resolved)),
            });
            setLocationOpen(false);
          }}
        />
      )}
      <Modal
        open
        width={detached ? detachedWidth : expanded ? 'calc(100vw - 24px)' : 760}
        zIndex={detached ? 1400 : undefined}
        style={
          detached
            ? {
                position: 'fixed',
                left: editorPosition.x,
                top: editorPosition.y,
                margin: 0,
                paddingBottom: 0,
              }
            : { top: expanded ? 12 : 24 }
        }
        scrollLock={!detached}
        focusable={{ trap: !detached }}
        styles={
          detached
            ? { container: { maxHeight: `calc(100dvh - ${editorPosition.y + 12}px)` } }
            : undefined
        }
        mask={!detached}
        maskClosable={!detached}
        keyboard={!detached}
        wrapClassName={detached ? 'note-editor-detached-wrap' : undefined}
        title={
          detached ? (
            <div
              className="note-editor-drag-bar"
              role="button"
              tabIndex={0}
              aria-label="移动悬浮编辑器"
              onKeyDown={(event) => {
                const offsets: Record<string, [number, number]> = {
                  ArrowLeft: [-20, 0],
                  ArrowRight: [20, 0],
                  ArrowUp: [0, -20],
                  ArrowDown: [0, 20],
                };
                const offset = offsets[event.key];
                if (!offset) return;
                event.preventDefault();
                setEditorPosition((point) => ({
                  x: Math.max(
                    0,
                    Math.min(
                      window.innerWidth - Math.min(detachedWidth, window.innerWidth - 24),
                      point.x + offset[0],
                    ),
                  ),
                  y: Math.max(0, Math.min(window.innerHeight - 64, point.y + offset[1])),
                }));
              }}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                editorDragRef.current = {
                  x: event.clientX,
                  y: event.clientY,
                  left: editorPosition.x,
                  top: editorPosition.y,
                };
              }}
              onPointerMove={(event) => {
                const drag = editorDragRef.current;
                if (!drag) return;
                setEditorPosition({
                  x: Math.max(
                    0,
                    Math.min(
                      window.innerWidth - Math.min(detachedWidth, window.innerWidth - 24),
                      drag.left + event.clientX - drag.x,
                    ),
                  ),
                  y: Math.max(
                    0,
                    Math.min(window.innerHeight - 64, drag.top + event.clientY - drag.y),
                  ),
                });
              }}
              onPointerUp={() => {
                editorDragRef.current = null;
              }}
              onPointerCancel={() => {
                editorDragRef.current = null;
              }}
            >
              <Move size={15} />
              <span>悬浮编辑</span>
              <small>拖动标题栏移动</small>
            </div>
          ) : undefined
        }
        footer={footer}
        onCancel={close}
        aria-label="编辑记录"
        className={`note-editor-modal${closeHidden ? ' note-editor-close-hidden' : ''}${expanded ? ' note-editor-modal-expanded' : ''}${detached ? ' note-editor-modal-detached' : ''}`}
        classNames={{
          container: 'note-modal-container',
          body: 'note-modal-body',
          footer: 'note-modal-footer',
        }}
        destroyOnHidden
      >
        <div
          ref={setLayoutNode}
          inert={saving}
          className={`note-editor-layout note-editor-floating-layout${tags.length > 16 ? ' note-editor-two-column-tags' : ''}`}
        >
          <div className="note-editor-main">
            <div className="note-title-area">
              <Input.TextArea
                aria-label="记录标题"
                variant="borderless"
                className="note-title-input"
                placeholder="给这篇笔记起个标题（选填）"
                autoSize={{ minRows: 1, maxRows: 3 }}
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value.replace(/[\r\n]+/g, ' '))}
                onKeyDown={(event) => {
                  if (
                    event.key === 'Enter' &&
                    !event.nativeEvent.isComposing &&
                    event.keyCode !== 229
                  ) {
                    event.preventDefault();
                    richEditor.current?.focus();
                  }
                }}
              />
              {title.length >= 60 && <span className="note-title-count">{title.length} / 80</span>}
            </div>
            {tagsLocked && (
              <Alert
                type="info"
                title="标签正在合并，暂不可新增或修改标签；正文仍可编辑"
                style={{ marginBottom: 8 }}
              />
            )}
            <NoteRichEditor
              ref={richEditor}
              initial={initialDocument}
              tags={tags}
              expanded={expanded}
              tagsLocked={tagsLocked}
              onPasteImages={(files) => void addImages(files)}
              detached={detached}
              onToggleDetached={toggleDetached}
              onToggleExpanded={() => {
                setDetached(false);
                setExpanded((current) => !current);
              }}
            />
            <Image.PreviewGroup
              items={images}
              preview={{
                open: previewOpen,
                current: previewIndex,
                onOpenChange: setPreviewOpen,
                onChange: setPreviewIndex,
              }}
            />
            <section className="note-picture-area" aria-label="记录图片">
              <header className="note-picture-heading">
                <span>图片</span>
                <span>{images.length} / 9</span>
                <small>可拖动排序 · 首图为封面 · 支持粘贴截图（⌘V / Ctrl+V）</small>
              </header>
              <div className="note-picture-grid">
                {images.length < 9 && (
                  <Button
                    className="note-picture-add"
                    type="text"
                    aria-label="批量添加图片"
                    disabled={readingImages || saving}
                    onClick={() => fileInput.current?.click()}
                  >
                    <Plus size={24} />
                    <span>{readingImages ? '上传中…' : '添加图片'}</span>
                  </Button>
                )}
                {pendingImages.map((file, index) => (
                  <div className="note-picture-upload" role="status" key={`pending-${index}`}>
                    <Spin size="small" />
                    <span>上传中…</span>
                    <small title={file.name}>{file.name}</small>
                  </div>
                ))}
                {failedImages.map((file, index) => (
                  <div className="note-picture-upload" role="status" key={`failed-${index}`}>
                    <span>上传失败</span>
                    <small title={file.name}>{file.name}</small>
                    <Button
                      size="small"
                      disabled={readingImages || saving}
                      onClick={() => void addImages([file])}
                    >
                      重试
                    </Button>
                    <Button
                      type="text"
                      size="small"
                      disabled={readingImages || saving}
                      onClick={() =>
                        setFailedImages((current) => current.filter((item) => item !== file))
                      }
                    >
                      移除
                    </Button>
                  </div>
                ))}
                {images.map((src, i) => (
                  <div
                    className={`note-picture-tile${draggedImage === src ? ' note-picture-dragging' : ''}${imageDropTarget === src && draggedImage !== src ? ' note-picture-drop-target' : ''}`}
                    key={src}
                    draggable={!readingImages && !saving && images.length > 1}
                    onDragStart={(event) => {
                      if (readingImages || saving) {
                        event.preventDefault();
                        return;
                      }
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('text/plain', src);
                      setDraggedImage(src);
                    }}
                    onDragOver={(event) => {
                      if (!draggedImage || readingImages || saving) return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'move';
                      setImageDropTarget(src);
                    }}
                    onDrop={(event) => {
                      if (!draggedImage) return;
                      event.preventDefault();
                      moveImage(draggedImage, i);
                      setDraggedImage(null);
                      setImageDropTarget(null);
                    }}
                    onDragEnd={() => {
                      setDraggedImage(null);
                      setImageDropTarget(null);
                    }}
                  >
                    <button
                      type="button"
                      className="note-picture-preview"
                      aria-label={`放大图片 ${i + 1}`}
                      title="拖动调整顺序；也可按 Alt + 左右方向键移动"
                      onKeyDown={(event) => {
                        if (
                          event.altKey &&
                          (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
                        ) {
                          event.preventDefault();
                          moveImage(src, i + (event.key === 'ArrowLeft' ? -1 : 1));
                        }
                      }}
                      onClick={() => {
                        setPreviewIndex(i);
                        setPreviewOpen(true);
                      }}
                    >
                      <img src={src} alt={`记录图片 ${i + 1}`} draggable={false} />
                    </button>
                    <span className="note-picture-number">{i + 1}</span>
                    <Button
                      className="note-picture-remove"
                      type="text"
                      size="small"
                      aria-label={`移除图片 ${i + 1}`}
                      icon={<X size={16} />}
                      disabled={readingImages || saving}
                      onClick={() =>
                        setImages((current) => current.filter((_, index) => index !== i))
                      }
                    />
                  </div>
                ))}
              </div>
              <input
                ref={fileInput}
                type="file"
                aria-label="选择记录图片"
                multiple
                accept="image/jpeg,image/png,image/webp"
                hidden
                disabled={readingImages || saving}
                onChange={(event) => {
                  void addImages(Array.from(event.target.files ?? []));
                  event.target.value = '';
                }}
              />
            </section>
            {references.length > 0 && (
              <section className="note-reference-list" aria-label="编辑器关联记录">
                <strong>关联记录 · {references.length}</strong>
                {references.map((ref) => (
                  <div className="note-editor-reference-row" key={ref.recordNo}>
                    <Button
                      type="text"
                      className="note-editor-reference-link"
                      disabled={ref.unavailable}
                      onClick={() => onOpenReference?.(ref.recordNo)}
                    >
                      <span className="note-editor-reference-title" title={ref.title || '一条记录'}>
                        {ref.title || '一条记录'}
                      </span>
                      {ref.occurredAt && (
                        <time className="note-editor-reference-date">
                          {dayjs(ref.occurredAt).format('YYYY-MM-DD')}
                        </time>
                      )}
                      <ExternalLink size={14} aria-hidden="true" />
                    </Button>
                    <Button
                      type="text"
                      size="small"
                      aria-label={`移除引用 ${ref.title || '记录'}`}
                      onClick={() =>
                        setReferences((values) =>
                          values.filter((value) => value.recordNo !== ref.recordNo),
                        )
                      }
                    >
                      移除
                    </Button>
                  </div>
                ))}
              </section>
            )}
            <div className="note-editor-settings" hidden={expanded}>
              <div>
                <CalendarDays size={16} />
                <span>记录时间</span>
                <DatePicker
                  aria-label="记录时间"
                  showTime
                  format="YYYY-MM-DD HH:mm"
                  value={dayjs(date)}
                  allowClear={false}
                  disabledDate={(value) => value.isAfter(dayjs(), 'day')}
                  onChange={(value) => {
                    if (value) setDate(value.format('YYYY-MM-DDTHH:mm'));
                  }}
                />
              </div>
              <div className="note-editor-location-row">
                <MapPin size={16} aria-hidden="true" />
                <span>笔记地点</span>
                <div className="note-editor-location-content">
                  <div className="note-editor-location-controls">
                    <Button
                      icon={!location ? <Plus size={14} aria-hidden="true" /> : undefined}
                      disabled={saving}
                      onClick={() => setLocationOpen(true)}
                      className="note-editor-location-button"
                      title={location?.address || undefined}
                    >
                      {location ? publicPlace || location.city.trim() || '已选地点' : '添加地点'}
                    </Button>
                    {location && (
                      <>
                        <Button
                          type="text"
                          size="small"
                          disabled={saving}
                          aria-label="移除地点"
                          icon={<X size={14} />}
                          onClick={() => setLocation(null)}
                        />
                        <div className="note-editor-location-display">
                          <Switch
                            aria-label="显示地点名"
                            checked={showPlaceName}
                            disabled={saving || !publicPlace}
                            onChange={(checked) =>
                              setLocation({ ...location, showPlaceName: checked })
                            }
                          />
                          <span>
                            {showPlaceName
                              ? '显示地点名'
                              : publicLabel
                                ? '仅显示城市'
                                : '不显示地点'}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                  {location?.address && (
                    <div className="note-editor-location-address" title={location.address}>
                      {location.address}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
          {expanded && (
            <aside className="note-editor-tag-panel" aria-label="编辑辅助面板">
              <section className="note-editor-tags-section" aria-label="我的标签">
                <header>
                  <strong>我的标签</strong>
                  <span>{tags.length}</span>
                </header>
                <p>点击标签，插入正文光标处</p>
                <div
                  className="note-editor-tag-list"
                  style={
                    tags.length > 16
                      ? { gridTemplateRows: `repeat(${Math.ceil(tags.length / 2)}, auto)` }
                      : undefined
                  }
                >
                  {tags.length ? (
                    tags.map((tag) => (
                      <button
                        type="button"
                        key={tag}
                        disabled={tagsLocked}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => richEditor.current?.insertTag(tag)}
                      >
                        <Hash size={15} />
                        <span>{tag}</span>
                      </button>
                    ))
                  ) : (
                    <p>暂无标签，可在正文输入 # 创建</p>
                  )}
                </div>
              </section>
              <section className="note-editor-floating-panel" aria-label="浮窗记录">
                <header>
                  <strong>浮窗记录</strong>
                  <span>{floatingItems.length}</span>
                </header>
                <p>打开记录对照阅读，或引用到当前内容</p>
                <Input.Search
                  aria-label="搜索浮窗记录"
                  placeholder="搜索浮窗记录"
                  allowClear
                  value={floatingSearch}
                  onChange={(event) => setFloatingSearch(event.target.value)}
                />
                <div className="note-editor-floating-list" aria-label="编辑器浮窗记录列表">
                  {floating.query.isPending ? (
                    <Spin size="small" />
                  ) : floating.query.isError ? (
                    <Alert
                      type="error"
                      title="列表加载失败"
                      action={
                        <Button
                          size="small"
                          onClick={() => {
                            void floating.query.refetch();
                          }}
                        >
                          重试
                        </Button>
                      }
                    />
                  ) : filteredFloating.length ? (
                    filteredFloating.map((item) => {
                      const current = item.recordNo === record?.id;
                      const linked = references.some((ref) => ref.recordNo === item.recordNo);
                      const opened = openFloatingIds.includes(item.recordNo);
                      return (
                        <div className="note-editor-floating-item" key={item.recordNo}>
                          <button
                            type="button"
                            className="note-editor-floating-open"
                            disabled={item.unavailable || current}
                            onClick={() => onOpenReference?.(item.recordNo)}
                          >
                            <strong>{item.title || '一条记录'}</strong>
                            <span>
                              {item.occurredAt
                                ? dayjs(item.occurredAt).format('YYYY-MM-DD')
                                : '日期未知'}
                              {current
                                ? ' · 当前记录'
                                : item.unavailable
                                  ? ' · 不可用'
                                  : opened
                                    ? ' · 已打开'
                                    : ''}
                            </span>
                          </button>
                          <Button
                            size="small"
                            type="text"
                            icon={linked ? <Check size={13} /> : <Plus size={13} />}
                            disabled={current || item.unavailable || linked}
                            aria-label={`${linked ? '已引用' : '引用'} ${item.title || '一条记录'}`}
                            onClick={() =>
                              setReferences((values) =>
                                values.some((ref) => ref.recordNo === item.recordNo)
                                  ? values
                                  : [...values, item],
                              )
                            }
                          >
                            {linked ? '已引用' : '引用'}
                          </Button>
                        </div>
                      );
                    })
                  ) : (
                    <p className="note-editor-floating-empty">
                      {floatingSearch
                        ? '没有匹配的浮窗记录'
                        : '暂无浮窗记录，可在时间线上选择“加入浮窗”'}
                    </p>
                  )}
                </div>
              </section>
            </aside>
          )}
        </div>
      </Modal>
    </>
  );
}
