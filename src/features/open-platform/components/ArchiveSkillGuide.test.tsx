import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ArchiveSkillGuide } from './ArchiveSkillGuide';

it('直接展示归档 Skill 的 GitHub 仓库链接', () => {
  render(<ArchiveSkillGuide />);
  const link = screen.getByRole('link', { name: /github.com/ });
  expect(link.getAttribute('href')).toBe('https://github.com/qujsh/demand-workbench-skills');
  expect(link.getAttribute('target')).toBe('_blank');
});
