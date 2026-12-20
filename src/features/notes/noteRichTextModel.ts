import type { JSONContent } from '@tiptap/react';
import { tagMatches } from './noteTags';

export function omitDuplicateFooterTags(document: JSONContent, tags: string[]): JSONContent {
  const blocks = document.content ?? [];
  const isBlankParagraph = (block: JSONContent) =>
    block.type === 'paragraph' &&
    !block.content?.some((inline) =>
      inline.type === 'text' ? Boolean(inline.text?.trim()) : inline.type !== 'hardBreak',
    );
  let index = blocks.length - 1;
  while (index >= 0 && isBlankParagraph(blocks[index])) index -= 1;
  const paragraph = blocks[index];
  if (paragraph?.type !== 'paragraph' || !paragraph.content?.length || !tags.length)
    return document;
  if (
    paragraph.content.some(
      (inline) =>
        (inline.type !== 'text' && inline.type !== 'hardBreak') ||
        inline.marks?.some((mark) => mark.type === 'link'),
    )
  )
    return document;

  const normalize = (name: string) => name.normalize('NFC').toLowerCase();
  const displayed = new Set(tags.map(normalize));
  const text = paragraph.content
    .map((inline) => (inline.type === 'hardBreak' ? '\n' : (inline.text ?? '')))
    .join('')
    .trim();
  const tokens = text.split(/\s+/u);
  const matches = tagMatches(text);
  if (
    matches.length !== tokens.length ||
    matches.some(({ name }) => !displayed.has(normalize(name)))
  )
    return document;
  return { ...document, content: blocks.slice(0, index) };
}

export function recordDocument(body: string, document?: JSONContent): JSONContent {
  const stripImages = (node: JSONContent): JSONContent => ({
    ...node,
    ...(node.content
      ? { content: node.content.filter((child) => child.type !== 'image').map(stripImages) }
      : {}),
  });
  return document
    ? stripImages(document)
    : {
        type: 'doc',
        content: body
          .split('\n')
          .map((text) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] })),
      };
}
export function documentImages(document?: JSONContent): string[] {
  if (!document) return [];
  return document.type === 'image'
    ? [safeImage(document.attrs?.src)].filter((src): src is string => Boolean(src))
    : (document.content ?? []).flatMap(documentImages);
}
export function safeImage(src: unknown): string | undefined {
  return typeof src === 'string' && /^(https?:\/\/|data:image\/(png|jpeg|webp);base64,)/i.test(src)
    ? src
    : undefined;
}
