import type { NoteLocation } from './api/amapSdk';
import { useRef, useState, type ReactNode } from 'react';
import { NotePreview } from './NotePreview';
import { NoteMobilePreview } from './NoteMobilePreview';
import { Button, Modal } from 'antd';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { documentImages } from './noteRichTextModel';
import type { NoteRecord } from './noteModels';

interface Props {
  navigation?: {
    previous: boolean;
    next: boolean;
    loading: boolean;
    disabled: boolean;
    move: (direction: 'previous' | 'next') => Promise<void>;
  };
  record: NoteRecord;
  location?: Pick<NoteLocation, 'name' | 'address'> | null;
  onClose: () => void;
  detail?: boolean;
  dedupeFooterTags?: boolean;
  actions?: ReactNode;
  status?: ReactNode;
  onOpenReference?: (id: string) => void;
}

/** 记录详情展示富文本，发布预览采用 C 端 NoteReader 的正文格式。 */
export function NotePublishPreview({
  record,
  location,
  onClose,
  detail = false,
  dedupeFooterTags = false,
  actions,
  status,
  onOpenReference,
  navigation,
}: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const [showPhone, setShowPhone] = useState(false);
  const images = [...new Set([...record.images, ...documentImages(record.document)])];

  return (
    <Modal
      open
      closable={false}
      panelRef={panel}
      afterOpenChange={(open) => {
        if (open) {
          panel.current?.closest<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true });
        }
      }}
      title={null}
      aria-label={detail ? '记录详情' : 'C 端展示预览'}
      footer={null}
      width={navigation ? 'min(1540px, calc(100vw - 128px))' : 1540}
      styles={{
        mask: navigation ? { backgroundColor: 'rgba(0, 0, 0, 0.72)' } : undefined,
        container: {
          padding: 0,
          overflow: 'hidden',
          borderRadius: 16,
        },
        header: { padding: '16px 24px', marginBottom: 0 },
      }}
      zIndex={1600}
      onCancel={onClose}
      className="note-publish-preview note-publish-preview-comparison"
      style={{ top: 24, outline: 'none' }}
    >
      <header className="note-preview-original-heading note-publish-detail-heading">
        {detail && navigation && (
          <nav
            aria-label="切换笔记"
            aria-busy={navigation.loading}
            className="note-detail-navigation"
          >
            {navigation.previous && (
              <Button
                type="text"
                aria-label="上一条笔记"
                title="上一条笔记"
                className="note-detail-arrow note-detail-arrow-previous"
                disabled={navigation.disabled}
                icon={<ChevronLeft size={56} strokeWidth={1.8} />}
                onClick={() => void navigation.move('previous')}
              />
            )}
            {navigation.next && (
              <Button
                type="text"
                aria-label="下一条笔记"
                title="下一条笔记"
                className="note-detail-arrow note-detail-arrow-next"
                disabled={navigation.disabled}
                icon={<ChevronRight size={56} strokeWidth={1.8} />}
                onClick={() => void navigation.move('next')}
              />
            )}
          </nav>
        )}
        <span>{detail ? '记录详情' : 'C 端展示预览'}</span>
        <div className="note-preview-heading-actions">
          <Button
            className="note-preview-phone-toggle"
            type="text"
            onClick={() => setShowPhone((shown) => !shown)}
          >
            {showPhone ? '返回详情' : '手机预览'}
          </Button>
          {detail && actions}
        </div>
      </header>
      <div
        key={record.id}
        data-phone-preview={showPhone || undefined}
        className={`note-preview-workspace${detail && navigation ? ' note-detail-content' : ''}`}
      >
        <div className="note-preview-desktop">
          <NotePreview
            location={location}
            record={record}
            images={images}
            detail={detail}
            dedupeFooterTags={dedupeFooterTags}
            status={status}
            onOpenReference={onOpenReference}
          />
        </div>
        <NoteMobilePreview record={record} images={images} location={location} detail={detail} />
      </div>
    </Modal>
  );
}
