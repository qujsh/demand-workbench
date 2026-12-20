import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/authContext';
import { NotePublishPreview } from './NotePublishPreview';
import type { NoteRecord } from './noteModels';

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});
afterEach(cleanup);
const record: NoteRecord = {
  id: 'preview',
  title: '未保存标题',
  body: '<b>按 C 端纯文本展示</b>',
  date: '2026-11-12T10:00',
  tags: [],
  visibility: 'private',
  images: [],
};
const desktop = () => within(document.querySelector('.note-preview-desktop') as HTMLElement);
const mobile = () => within(screen.getByRole('complementary', { name: '手机端预览' }));
function show(
  images: string[],
  detail = false,
  richDocument?: NoteRecord['document'],
  tags: string[] = [],
  location?: NoteRecord['location'],
) {
  const onClose = vi.fn();
  render(
    <AuthContext.Provider
      value={{ user: { userNo: 'qa', nickname: '作者', status: 'active' }, logout: async () => {} }}
    >
      <NotePublishPreview
        record={{ ...record, images, document: richDocument, tags, location }}
        onClose={onClose}
        detail={detail}
        dedupeFooterTags={tags.length > 0}
        actions={<button>编辑</button>}
        status={
          <>
            <span>审核状态</span>
            {tags.map((tag) => (
              <button key={tag}># {tag}</button>
            ))}
          </>
        }
      />
    </AuthContext.Provider>,
  );
  return onClose;
}
it.each([true, false])('桌面和手机按同一地点粒度显示（%s）', (showPlaceName) => {
  const address = '浙江省杭州市上城区普德路53号远洋心里';
  const label = showPlaceName ? '杭州 · 远洋心里' : '杭州';
  show([], true, undefined, [], {
    name: address,
    address,
    city: '杭州市',
    placeName: '远洋心里',
    showPlaceName,
    poiId: '',
    longitude: 120,
    latitude: 30,
  });
  expect(desktop().getByText(label)).toBeTruthy();
  expect(mobile().getByText(label)).toBeTruthy();
  expect(screen.queryByText(address)).toBeNull();
  expect(screen.queryByTitle(address)).toBeNull();
});
it('纯文字预览保留原文并允许返回编辑', () => {
  const onClose = show([]);
  expect(desktop().getByText(record.body)).toBeTruthy();
  expect(desktop().queryByLabelText('预览图片')).toBeNull();
  fireEvent.keyDown(document.querySelector('.ant-modal-wrap')!, { key: 'Escape', keyCode: 27 });
  expect(onClose).toHaveBeenCalledOnce();
});
it('多图初始页码及轮播边界正确', () => {
  show(['/one.png', '/two.png']);
  expect(mobile().getByText('1 / 2')).toBeTruthy();
  expect(mobile().getByRole('button', { name: '上一张图片' }).hasAttribute('disabled')).toBe(true);
  const track = mobile().getByAltText('笔记配图 1').parentElement!;
  Object.defineProperty(track, 'clientWidth', { value: 400 });
  Object.defineProperty(track, 'scrollLeft', { value: 400 });
  fireEvent.scroll(track);
  expect(mobile().getByText('2 / 2')).toBeTruthy();
  expect(mobile().getByRole('button', { name: '下一张图片' }).hasAttribute('disabled')).toBe(true);
});
it('在封面和笔记之间切换，使用第一张配图且保留未保存内容', () => {
  show(['/first.png', '/second.png']);
  fireEvent.click(mobile().getByText('封面预览'));
  expect(mobile().getByAltText('笔记封面').getAttribute('src')).toBe('/first.png');
  expect(mobile().getByText('未保存标题')).toBeTruthy();
  expect(mobile().queryByLabelText('预览图片')).toBeNull();
  expect(desktop().getByText(record.body)).toBeTruthy();
  expect(screen.getAllByText('封面预览')).toHaveLength(1);
  fireEvent.click(mobile().getByText('笔记预览'));
  expect(mobile().getByText(record.body)).toBeTruthy();
  expect(mobile().getByText('1 / 2')).toBeTruthy();
});
it('无图时封面模式展示文字卡片', () => {
  show([]);
  fireEvent.click(mobile().getByText('封面预览'));
  expect(mobile().queryByAltText('笔记封面')).toBeNull();
  expect(mobile().getByLabelText('C 端笔记卡片').textContent).toContain(record.body);
});

it('记录详情复用手机预览布局并保留编辑入口与状态', () => {
  show([], true);
  expect(screen.getByText('记录详情')).toBeTruthy();
  expect(screen.getByRole('button', { name: '编辑' })).toBeTruthy();
  expect(desktop().getByText('审核状态')).toBeTruthy();
  expect(desktop().getByText('仅自己可见', { exact: false })).toBeTruthy();
  fireEvent.click(mobile().getByText('封面预览'));
  expect(mobile().getByLabelText('C 端笔记卡片')).toBeTruthy();
  expect(desktop().getByText(record.body)).toBeTruthy();
});

it('记录详情和手机预览都保留嵌套编号与链接', () => {
  const linkedParagraph = {
    type: 'paragraph',
    content: [
      {
        type: 'text',
        text: '视频地址',
        marks: [{ type: 'link', attrs: { href: 'https://example.com/video' } }],
      },
    ],
  };
  show([], true, {
    type: 'doc',
    content: [
      {
        type: 'orderedList',
        attrs: { start: 1 },
        content: [
          {
            type: 'listItem',
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: '发布视频' }] },
              {
                type: 'orderedList',
                attrs: { start: 3 },
                content: [{ type: 'listItem', content: [linkedParagraph] }],
              },
            ],
          },
        ],
      },
    ],
  });
  for (const preview of [desktop(), mobile()]) {
    const [outer, inner] = preview.getAllByRole('list');
    expect(outer.contains(inner)).toBe(true);
    expect(inner.getAttribute('start')).toBe('3');
    const link = within(inner).getByRole('link', { name: '视频地址' });
    expect(link.getAttribute('href')).toBe('https://example.com/video');
  }
});

it.each([
  { footer: '#AI #vlog', hide: true },
  { footer: '#AI #未知', hide: false },
  { footer: '最后聊聊 #AI', hide: false },
])('仅在底部栏包含全部标签时省略纯标签尾段 $footer', ({ footer, hide }) => {
  const paragraph = (text: string) => ({
    type: 'paragraph',
    content: [{ type: 'text', text }],
  });
  show(
    [],
    true,
    {
      type: 'doc',
      content: [
        paragraph('#AI'),
        paragraph('今天聊聊 #AI 的应用'),
        paragraph(footer),
        { type: 'paragraph' },
      ],
    },
    ['AI', 'vlog'],
  );
  const body = document.querySelector('.note-preview-desktop .note-publish-body')!;
  const paragraphs = Array.from(body.querySelectorAll('p'), (node) => node.textContent);
  expect(paragraphs.slice(0, 2)).toEqual(['#AI', '今天聊聊 #AI 的应用']);
  expect(paragraphs.includes(footer)).toBe(!hide);
  expect(desktop().getByRole('button', { name: '# AI' })).toBeTruthy();
  expect(document.querySelector('.note-mobile-phone .note-publish-body')?.textContent).toContain(
    footer,
  );
});

it('整条笔记箭头独立命名，边界隐藏且加载期间不能继续切换', () => {
  const move = vi.fn();
  const props = {
    record,
    detail: true,
    onClose: vi.fn(),
    navigation: {
      previous: false,
      next: true,
      loading: false,
      disabled: false,
      move,
    },
  };
  const view = render(<NotePublishPreview {...props} />, {
    wrapper: ({ children }) => (
      <AuthContext.Provider
        value={{
          user: { userNo: 'qa', nickname: '作者', status: 'active' },
          logout: async () => {},
        }}
      >
        {children}
      </AuthContext.Provider>
    ),
  });
  expect(screen.queryByRole('button', { name: '上一条笔记' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '下一条笔记' }));
  expect(move).toHaveBeenCalledExactlyOnceWith('next');
  view.rerender(
    <NotePublishPreview
      {...props}
      navigation={{ ...props.navigation, loading: true, disabled: true }}
    />,
  );
  expect(screen.getByRole('button', { name: '下一条笔记' }).hasAttribute('disabled')).toBe(true);
  expect(
    screen.getByRole('button', { name: '下一条笔记' }).querySelector('.lucide-chevron-right'),
  ).toBeTruthy();
  expect(
    screen.getByRole('button', { name: '下一条笔记' }).querySelector('.anticon-loading'),
  ).toBeNull();
  expect(screen.getByRole('navigation', { name: '切换笔记' }).getAttribute('aria-busy')).toBe(
    'true',
  );
});
