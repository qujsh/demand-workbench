import type { NoteLocation } from './api/amapSdk';
import { Avatar, Button } from 'antd';
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import dayjs from 'dayjs';
import { useAuth } from '../auth/authContext';
import { avatarInitials, avatarUrl } from '../auth';
import { useNoteGalleryDrag } from './hooks/useNoteGalleryDrag';
import type { NoteRecord } from './noteModels';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { archiveDisplayBody } from './noteArchiveDisplay';
import { RichTextView } from './noteRichText';
import { omitDuplicateFooterTags, recordDocument } from './noteRichTextModel';
import { publicNoteLocationLabel } from './noteLocationDisplay';

interface Props {
  record: NoteRecord;
  location?: NoteLocation | null;
  images: string[];
  detail?: boolean;
  dedupeFooterTags?: boolean;
  status?: ReactNode;
  onOpenReference?: (id: string) => void;
}
export function NotePreview({
  record,
  location = record.location ?? undefined,
  images,
  detail = false,
  dedupeFooterTags = false,
  status,
  onOpenReference,
}: Props) {
  const { user } = useAuth();
  const locationLabel = publicNoteLocationLabel(location ?? null);
  const { track, active, go, handlers } = useNoteGalleryDrag(images.length);
  const [coverSize, setCoverSize] = useState<{ src: string; ratio: number }>();
  const galleryStyle =
    coverSize && coverSize.src === images[0]
      ? ({ '--note-cover-ratio': coverSize.ratio } as CSSProperties)
      : undefined;
  const body = archiveDisplayBody(record, Boolean(status));
  const document =
    detail && record.document && body && body === record.body
      ? recordDocument(body, record.document)
      : undefined;
  return (
    <article
      className={`note-publish-note${images.length ? ' note-publish-note-media' : ''}`}
      style={galleryStyle}
    >
      {!!images.length && (
        <section className="note-publish-gallery" aria-label="预览图片">
          <div className="note-publish-gallery-stage">
            <div
              className="note-publish-track"
              ref={track}
              {...handlers}
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                  event.preventDefault();
                  go(
                    Math.max(
                      0,
                      Math.min(images.length - 1, active + (event.key === 'ArrowLeft' ? -1 : 1)),
                    ),
                  );
                }
              }}
            >
              {images.map((src, index) => (
                <img
                  key={`${src}-${index}`}
                  src={src}
                  alt={`笔记配图 ${index + 1}`}
                  draggable={false}
                  onLoad={
                    index === 0
                      ? ({ currentTarget: { naturalWidth, naturalHeight } }) => {
                          if (naturalWidth && naturalHeight)
                            setCoverSize({ src, ratio: naturalWidth / naturalHeight });
                        }
                      : undefined
                  }
                />
              ))}
            </div>
            {images.length > 1 && (
              <>
                <Button
                  className="note-publish-previous"
                  aria-label="上一张图片"
                  disabled={active === 0}
                  type="text"
                  styles={{
                    root: {
                      color: 'white',
                      background: 'transparent',
                      width: 52,
                      minWidth: 52,
                      height: 52,
                      borderRadius: 0,
                      padding: 12,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    },
                    icon: { display: 'flex', alignItems: 'center', justifyContent: 'center' },
                  }}
                  icon={
                    <span className="note-publish-arrow-disc">
                      <ChevronLeft size={18} strokeWidth={2} />
                    </span>
                  }
                  onClick={() => go(active - 1)}
                />
                <Button
                  className="note-publish-next"
                  aria-label="下一张图片"
                  disabled={active === images.length - 1}
                  type="text"
                  styles={{
                    root: {
                      color: 'white',
                      background: 'transparent',
                      width: 52,
                      minWidth: 52,
                      height: 52,
                      borderRadius: 0,
                      padding: 12,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    },
                    icon: { display: 'flex', alignItems: 'center', justifyContent: 'center' },
                  }}
                  icon={
                    <span className="note-publish-arrow-disc">
                      <ChevronRight size={18} strokeWidth={2} />
                    </span>
                  }
                  onClick={() => go(active + 1)}
                />
                <span className="note-publish-counter" aria-live="polite">
                  {active + 1} / {images.length}
                </span>
              </>
            )}
          </div>
          {images.length > 1 && (
            <div className="note-publish-dots" role="group" aria-label="选择图片">
              {images.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`查看第 ${index + 1} 张图片`}
                  aria-current={active === index ? 'true' : undefined}
                  onClick={() => go(index)}
                >
                  <span />
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      <div className="note-publish-reading">
        <header className="note-publish-author">
          <Avatar
            size={38}
            src={avatarUrl(user.avatarMediaNo)}
            style={{ background: '#f7e8dc', color: '#8a4b2d' }}
          >
            {avatarInitials(user.nickname)}
          </Avatar>
          <div>
            <strong>{user.nickname}</strong>
            <span>
              {dayjs(record.date).format('YYYY年M月D日 HH:mm')} ·{' '}
              {detail ? (record.visibility === 'public' ? '公开笔记' : '仅自己可见') : '公开笔记'}
            </span>
          </div>
        </header>
        {record.title.trim() && <h1>{record.title}</h1>}
        <div className="note-publish-body">
          {document ? (
            <RichTextView
              document={
                dedupeFooterTags ? omitDuplicateFooterTags(document, record.tags) : document
              }
            />
          ) : (
            body || '暂无正文'
          )}
        </div>
        {!!record.references?.length && (
          <section className="note-publish-references">
            <h3>关联笔记</h3>
            {record.references.map((reference) => (
              <p key={reference.recordNo}>
                {onOpenReference ? (
                  <Button
                    type="link"
                    disabled={reference.unavailable}
                    onClick={() => onOpenReference(reference.recordNo)}
                  >
                    {reference.unavailable ? '关联笔记暂不可用' : reference.title || '查看关联笔记'}
                  </Button>
                ) : reference.unavailable ? (
                  '关联笔记暂不可用'
                ) : (
                  reference.title || '查看关联笔记'
                )}
              </p>
            ))}
          </section>
        )}
        {locationLabel && (
          <p className="note-preview-location">
            <MapPin size={15} aria-hidden="true" />
            <span>{locationLabel}</span>
          </p>
        )}
        {status}
      </div>
    </article>
  );
}
