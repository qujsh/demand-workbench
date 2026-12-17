import { useCallback, useState } from 'react';
import { Button, Input, Tooltip } from 'antd';
import { ChevronDown, Hash, Search } from 'lucide-react';
import type { ArchiveTag } from './api/noteApi';
import { useArchiveTagKeyword, useArchiveTags } from './hooks/useNotes';

interface Props {
  selected: string;
  trail: ArchiveTag[];
  onSelect: (path: string) => void;
  onScopeChange: (archived: boolean) => void;
}

const pathKey = (path: string) => path.normalize('NFC').toLowerCase();

export function NoteArchiveTagTree({ selected, trail, onSelect, onScopeChange }: Props) {
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const searching = Boolean(search.trim().replace(/^#+/, ''));
  const keyword = useArchiveTagKeyword(search);
  const results = useArchiveTags({ keyword }, searching && Boolean(keyword));
  const matches = results.data?.pages.flatMap((page) => page.items) ?? [];
  const selectedKey = pathKey(selected);
  const selectedTrail = trail.some(({ key }) => key === selectedKey) ? trail : [];
  function selectResult(name: string) {
    setExpanded({});
    setSearch('');
    onSelect(name);
  }

  return (
    <section aria-label="笔记标签树">
      <div className="note-tag-tree-heading">
        <div className="note-tag-scope" role="group" aria-label="标签范围">
          <Button
            type="text"
            size="small"
            aria-pressed={false}
            onClick={() => onScopeChange(false)}
          >
            全部标签
          </Button>
          <Button type="text" size="small" aria-pressed>
            归档标签
          </Button>
        </div>
      </div>
      <Input
        className="note-tag-search"
        size="small"
        prefix={<Search size={14} aria-hidden="true" />}
        placeholder="搜索归档标签"
        aria-label="搜索归档标签"
        maxLength={92}
        allowClear
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {searching ? (
        !keyword || results.isPending ? (
          <p role="status">正在搜索归档标签…</p>
        ) : results.isError && !matches.length ? (
          <Button type="link" onClick={() => void results.refetch()}>
            搜索失败，重试
          </Button>
        ) : matches.length ? (
          <>
            <ul className="note-tag-branches" aria-label="归档标签搜索结果">
              {matches.map((node) => {
                const slash = node.name.lastIndexOf('/');
                return (
                  <li key={node.key} className="note-tag-branch-row">
                    <button
                      className="note-tag-search-result"
                      onClick={() => selectResult(node.name)}
                    >
                      <span>{node.name.slice(slash + 1)}</span>
                      {slash >= 0 && <small>{node.name.slice(0, slash)}</small>}
                    </button>
                    <span className="note-tag-branch-count">{node.recordCount}</span>
                  </li>
                );
              })}
            </ul>
            {results.hasNextPage && (
              <Button
                type="link"
                loading={results.isFetchingNextPage}
                onClick={() => void results.fetchNextPage()}
              >
                {results.isFetchNextPageError ? '重试加载更多结果' : '展开更多结果'}
              </Button>
            )}
          </>
        ) : (
          <p className="note-tag-empty-hint" role="status">
            未找到匹配的归档标签
          </p>
        )
      ) : (
        <ArchiveBranch
          parent=""
          trail={selectedTrail}
          selected={selectedKey}
          expanded={expanded}
          onSelect={onSelect}
          onToggle={(key, isOpen) => setExpanded((current) => ({ ...current, [key]: !isOpen }))}
        />
      )}
    </section>
  );
}

interface BranchProps {
  parent: string;
  trail: ArchiveTag[];
  selected: string;
  expanded: Record<string, boolean>;
  onSelect: (path: string) => void;
  onToggle: (key: string, isOpen: boolean) => void;
}

function ArchiveBranch({ parent, trail, selected, expanded, onSelect, onToggle }: BranchProps) {
  const page = useArchiveTags({ parent });
  const locateSelected = useCallback((button: HTMLButtonElement | null) => {
    if (button?.offsetParent) button.scrollIntoView?.({ block: 'nearest' });
  }, []);
  const items = page.data?.pages.flatMap(({ items }) => items) ?? [];
  const [located, ...ancestorsBelow] = trail;
  const visible =
    located && !items.some(({ key }) => key === located.key) ? [located, ...items] : items;
  if (!visible.length) {
    if (page.isPending) return <p role="status">正在加载归档标签…</p>;
    if (page.isError)
      return (
        <Button type="link" onClick={() => void page.refetch()}>
          加载归档标签失败，重试
        </Button>
      );
    return <p className="note-tag-empty-hint">暂无归档标签</p>;
  }
  return (
    <>
      <ul className="note-tag-branches">
        {visible.map((node) => {
          const selectedBranch = located?.key === node.key;
          const isOpen = expanded[node.key] ?? (selectedBranch && ancestorsBelow.length > 0);
          const isSelected = selected === node.key;
          return (
            <li key={node.key}>
              <div className={`note-tag-branch-row${isSelected ? ' is-selected' : ''}`}>
                <Tooltip title={`#${node.name}`} mouseEnterDelay={0.6}>
                  <button
                    className="note-tag-branch-label"
                    aria-pressed={isSelected}
                    onClick={() => onSelect(node.name)}
                    ref={isSelected ? locateSelected : undefined}
                  >
                    <Hash size={14} strokeWidth={1.8} />
                    <span>{node.name.split('/').at(-1)}</span>
                  </button>
                </Tooltip>
                <span
                  className="note-tag-branch-count"
                  aria-label={`${node.name}：${node.recordCount} 条笔记`}
                >
                  {node.recordCount}
                </span>
                {node.hasChildren ? (
                  <Button
                    type="text"
                    size="small"
                    aria-label={`${isOpen ? '收起' : '展开'}${node.name}`}
                    aria-expanded={isOpen}
                    onClick={() => onToggle(node.key, isOpen)}
                    icon={<ChevronDown size={16} className={isOpen ? '' : 'is-collapsed'} />}
                  />
                ) : (
                  <span className="note-tag-chevron-space" />
                )}
              </div>
              {node.hasChildren && isOpen && (
                <div className="note-tag-children">
                  <ArchiveBranch
                    parent={node.name}
                    trail={selectedBranch ? ancestorsBelow : []}
                    selected={selected}
                    expanded={expanded}
                    onSelect={onSelect}
                    onToggle={onToggle}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {page.hasNextPage && (
        <Button
          type="link"
          size="small"
          loading={page.isFetchingNextPage}
          onClick={() => void page.fetchNextPage()}
        >
          {page.isFetchNextPageError ? '重试加载' : '展开更多'}
        </Button>
      )}
    </>
  );
}
