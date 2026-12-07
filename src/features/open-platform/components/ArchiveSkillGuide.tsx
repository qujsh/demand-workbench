import { Typography } from 'antd';
import { ExternalLink } from 'lucide-react';

const repository = 'https://github.com/qujsh/demand-workbench-skills';

export function ArchiveSkillGuide() {
  return (
    <section className="api-key-skill" aria-labelledby="archive-skill-title">
      <h4 id="archive-skill-title">归档 Skill</h4>
      <Typography.Link href={repository} target="_blank" rel="noopener noreferrer">
        github.com/qujsh/demand-workbench-skills
        <ExternalLink size={14} aria-hidden="true" />
      </Typography.Link>
    </section>
  );
}
