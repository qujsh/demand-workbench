import { Button, Image } from 'antd';
import { Globe2, LockKeyhole, Send, X } from 'lucide-react';
import type { NoteRecord } from './noteModels';
import { recordDocument, documentImages } from './noteRichTextModel';
import { RichTextView } from './noteRichText';
import { NoteReviewStatus } from './NoteReviewStatus';
import { archiveDisplayBody } from './noteArchiveDisplay';

const MAX_CARD_IMAGES = 5;

type Props = {
  record: NoteRecord;
  full?: boolean;
  retrying: boolean;
  canRetry: boolean;
  onOpen: (record: NoteRecord) => void;
  onTag: (name: string) => void;
  onRetry: (record: NoteRecord) => void;
  onChangeVisibility?: (record: NoteRecord, action: '公开提审' | '取消提审' | '不再公开') => void;
  visibilityChanging?: boolean;
};
export function NoteRecordContent({
  record,
  full = false,
  retrying,
  canRetry,
  onOpen,
  onTag,
  onRetry,
  onChangeVisibility,
  visibilityChanging = false,
}: Props) {
  const images = [...new Set([...record.images, ...documentImages(record.document)])];
  const visibleImages = full ? images : images.slice(0, MAX_CARD_IMAGES);
  const remainingImages = Math.max(record.imageCount ?? 0, images.length) - visibleImages.length;
  const reviewStatus = record.review?.status;
  const visibilityAction =
    record.visibility === 'public'
      ? '不再公开'
      : reviewStatus === 'queued' || reviewStatus === 'running'
        ? '取消提审'
        : reviewStatus === 'failed' ||
            reviewStatus === 'rejected' ||
            reviewStatus === 'review_required'
          ? null
          : '公开提审';
  const body = archiveDisplayBody(record, true);
  return (
    <>
      <div className={full ? 'note-record-body full' : 'note-record-body'}>
        {record.document && body === record.body ? (
          <RichTextView document={recordDocument(record.body, record.document)} />
        ) : (
          body
        )}
      </div>
      {images.length > 0 && (
        <div className={full ? 'note-record-images' : 'note-record-images note-record-images-card'}>
          <Image.PreviewGroup items={images}>
            {visibleImages.map((src, i) => (
              <div className="note-record-thumbnail" key={src}>
                <Image
                  src={src}
                  alt={`${record.title} 图片 ${i + 1}`}
                  height={full ? 240 : '100%'}
                  styles={full ? undefined : { cover: { display: 'none' } }}
                  loading={full ? undefined : 'lazy'}
                />
                {!full && i === visibleImages.length - 1 && remainingImages > 0 && (
                  <button
                    type="button"
                    className="note-image-more"
                    aria-label={`查看剩余 ${remainingImages} 张图片`}
                    onClick={() => {
                      onOpen(record);
                    }}
                  >
                    +{remainingImages}
                  </button>
                )}
              </div>
            ))}
          </Image.PreviewGroup>
        </div>
      )}
      <div className="note-record-bottom">
        <div className="note-record-tags">
          {record.tags.map((name) => (
            <button
              key={name}
              onClick={() => {
                onTag(name);
              }}
            >
              # {name}
            </button>
          ))}
        </div>
        <div className="note-record-review">
          {!record.draft && !record.deleted && (
            <NoteReviewStatus
              record={record}
              retrying={retrying}
              canRetry={canRetry}
              onRetry={() => {
                onRetry(record);
              }}
            />
          )}
          {onChangeVisibility &&
            record.version &&
            !record.draft &&
            !record.deleted &&
            visibilityAction && (
              <Button
                type="text"
                size="small"
                className="note-visibility-action"
                icon={
                  visibilityAction === '公开提审' ? (
                    <Send size={14} />
                  ) : visibilityAction === '取消提审' ? (
                    <X size={14} />
                  ) : (
                    <LockKeyhole size={14} />
                  )
                }
                disabled={visibilityChanging}
                onClick={() => onChangeVisibility(record, visibilityAction)}
              >
                {visibilityAction}
              </Button>
            )}
          <span className="note-visibility">
            {record.visibility === 'private' ? <LockKeyhole size={12} /> : <Globe2 size={12} />}
            {record.visibility === 'private' ? '仅自己可见' : '公开笔记'}
          </span>
        </div>
      </div>
    </>
  );
}
